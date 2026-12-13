import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {releaseAssets, noticesFile, isBundle} from './release-assets.mjs'

// Only these runtime entry points and manifests are copied from the working tree.
const runtime = ['server/package.json', 'server/package-lock.json', 'server/config.cjs',
  'server/production.cjs', 'server/backup.cjs', 'scripts/monitor.cjs']
const web = new Set(['index.html', noticesFile, ...releaseAssets])
const digest = input => createHash('sha256').update(input).digest('hex')

function files(dir) {
  assert(lstatSync(dir).isDirectory(), 'Not a regular directory: ' + dir)
  return readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    if (entry.isDirectory()) return files(join(dir, entry.name)).map(name => entry.name + '/' + name)
    assert(entry.isFile(), 'Unexpected link or device: ' + entry.name)
    return [entry.name]
  })
}

// Check before Vite empties dist or tsc opens existing output paths for writing.
export function preflight(root) {
  for (const dir of ['server','scripts']) assert(lstatSync(join(root, dir)).isDirectory(), 'Unsafe directory: ' + dir)
  for (const dir of ['dist','server/dist']) {
    const path = join(root, dir)
    if (!lstatSync(path,{throwIfNoEntry:false})) continue
    for (const name of files(path)) {
      const known = dir === 'dist' ? web.has(name) || isBundle(name) : compiled(name)
      assert(known, 'Unexpected build output; move it aside before rebuilding: ' + dir + '/' + name)
    }
  }
}

function compiled(name) {
  return name === 'server/config.cjs' || /^(server|src)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(name)
}

function candidatePlan(root, emitted, inspect) {
  preflight(root)
  const client = files(join(root,'dist'))
  const server = files(join(root,'server/dist'))
  assert(client.includes('index.html'), 'Missing web entry')
  for (const required of ['server/main.js','server/config.cjs','server/migrationStatus.js'])
    assert(server.includes(required), 'Missing server output: ' + required)
  if (emitted !== null)
    assert.deepEqual(server.sort(), [...emitted].sort(), 'Stale or missing server output; use a clean checkout')
  const paths = [...runtime, ...client.map(p=>'dist/'+p), ...server.map(p=>'server/dist/'+p)].sort()
  return Object.freeze(Object.fromEntries(paths.map(name => {
    const path = join(root,name)
    assert(lstatSync(path).isFile(), 'Unexpected runtime link: ' + name)
    const raw = readFileSync(path)
    if (name === 'server/package-lock.json') validateLock(raw)
    const hash = digest(raw)
    inspect?.(name,raw)
    return [name,hash]
  })))
}

function validateLock(raw) {
  const lock = JSON.parse(raw.toString('utf8'))
  for (const {resolved} of Object.values(lock.packages)) {
    if (!resolved) continue
    const url = new URL(resolved)
    assert(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
      'Only plain HTTPS dependency URLs without credentials or query strings are permitted')
  }
}

// Only a fresh compilation can supply this list. Never infer it from disk when building.
export function releasePlan(root, emitted) {
  assert(Array.isArray(emitted), 'Expected compiler output list')
  return candidatePlan(root, emitted)
}

// Review the on-disk candidate without building, staging or claiming compiler provenance.
export function reviewFingerprint(root, inspect) {
  return manifestSha256(candidatePlan(root,null,inspect))
}

// The exact UTF-8 bytes of sha256.json are the approval and directory identity.
function manifestBytes(plan) {
  const sorted = Object.fromEntries(Object.keys(plan).sort().map(name=>[name,plan[name]]))
  return Buffer.from(JSON.stringify(sorted,null,2)+'\n','utf8')
}

export function manifestSha256(plan) {
  return digest(manifestBytes(plan))
}

// Only called after commercial rights and private launch evidence are approved.
export function stageRelease(root, plan) {
  const manifest = manifestBytes(plan)
  const dir = join(root,'release')
  mkdirSync(dir,{recursive:true})
  assert(lstatSync(dir).isDirectory(),'Unsafe release directory')
  const target = join(dir,digest(manifest))
  function verify(path) {
    assert.deepEqual(files(path).sort(), [...Object.keys(plan),'sha256.json'].sort(), 'Unexpected release payload')
    assert.deepEqual(readFileSync(join(path,'sha256.json')), manifest)
    for (const [file, hash] of Object.entries(plan))
      assert.equal(digest(readFileSync(join(path,file))), hash, 'Changed release file: ' + file)
  }
  if (lstatSync(target,{throwIfNoEntry:false})) {
    verify(target)
    return target
  }
  const temp = mkdtempSync(join(dir,'.building-'))
  for (const file of Object.keys(plan)) {
    const dest = join(temp,file)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(join(root,file),dest)
  }
  writeFileSync(join(temp,'sha256.json'),manifest)
  verify(temp)
  renameSync(temp,target)
  return target
}
