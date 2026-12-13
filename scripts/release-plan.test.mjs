import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, basename, join} from 'node:path'
import {preflight, releasePlan, stageRelease, manifestSha256, reviewFingerprint} from './release-plan.mjs'

const emitted = ['server/main.js','server/config.cjs','server/migrationStatus.js','src/publicHead.js']
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'yc-release-test-'))
  t.after(()=>{
    assert(dirname(root)===tmpdir() && /^yc-release-test-[\w-]{6}$/.test(basename(root)))
    rmSync(root,{recursive:true,force:true})
  })
  const put = (name,body='example')=>{
    const path = join(root,name)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,body)
  }
  for (const name of ['server/package.json','server/production.cjs','server/config.cjs','server/backup.cjs',
    'scripts/monitor.cjs','dist/index.html','dist/assets/App-12345678.js',
    'server/.env.production','server/uploads/demo.jpg','server/backups/demo.json','public/media/private.mp4',
    'scripts/commercial-rights.json','server/node_modules/demo/index.js',...emitted.map(p=>'server/dist/'+p)]) put(name)
  put('server/package-lock.json',JSON.stringify({packages:{}}))
  return {root,put}
}

test('only runtime allowlist is staged; identical releases are reused, never overwritten',t=>{
  const {root,put} = fixture(t)
  const manifest = releasePlan(root,emitted)
  assert.equal(Object.keys(manifest).length,12)
  assert.equal(existsSync(join(root,'release')),false)
  const first = stageRelease(root,manifest)
  assert.equal(stageRelease(root,releasePlan(root,emitted)),first)
  assert(!Object.keys(manifest).some(name=>/uploads|backups|node_modules|\.env|commercial-rights|private/.test(name)))
  put('release/'+basename(first)+'/dist/index.html','modified')
  assert.throws(()=>stageRelease(root,manifest),/Changed release file/)
})

test('review and staging share canonical bytes; compilation still needs an explicit emitted list',t=>{
  const {root} = fixture(t)
  assert.throws(()=>releasePlan(root,null),/compiler output/)
  const plan = releasePlan(root,emitted)
  assert(Object.isFrozen(plan))
  const reversed = Object.fromEntries(Object.entries(plan).reverse())
  const target = stageRelease(root,reversed)
  assert.equal(manifestSha256(plan),basename(target))
  assert.equal(reviewFingerprint(root),basename(target))
  assert.deepEqual(readFileSync(join(target,'sha256.json')),Buffer.from(JSON.stringify(plan,null,2)+'\n'))
})

test('unexpected web files, stale server code and credentialed registry URLs block the build',t=>{
  const {root,put} = fixture(t)
  put('server/package-lock.json',JSON.stringify({packages:{one:{resolved:'https://user@example.com/package.tgz'}}}))
  assert.throws(()=>releasePlan(root,emitted),/HTTPS dependency/)
  put('server/dist/server/stale.js')
  assert.throws(()=>releasePlan(root,emitted),/Stale or missing/)
  put('dist/data.sql')
  assert.throws(()=>preflight(root),/Unexpected build output/)
  assert.equal(existsSync(join(root,'release')),false)
})

test('linked output directories are rejected before writing',t=>{
  const {root} = fixture(t)
  symlinkSync(join(root,'public'),join(root,'dist','media'),process.platform==='win32'?'junction':'dir')
  assert.throws(()=>preflight(root),/Unexpected link|Not a regular directory/)
})
