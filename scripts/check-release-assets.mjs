import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, statSync} from 'node:fs'
import {resolve} from 'node:path'
import {releaseAssets, noticesFile, notices} from './release-assets.mjs'

const args = process.argv.slice(2)
const dirs = args.filter(arg => !arg.startsWith('--'))
assert(dirs.length <= 1 && args.every(arg => !arg.startsWith('--') || ['--inventory','--commercial'].includes(arg)),
  'Usage: node scripts/check-release-assets.mjs [dist] [--inventory] [--commercial]')
const print = args.includes('--inventory')
const commercial = args.includes('--commercial')
const dist = resolve(dirs[0] ?? 'dist')
const list = dir => readdirSync(dir, {recursive:true, withFileTypes:true})
  .filter(ent => !ent.isDirectory())
  .map(ent => {
    assert(ent.isFile(), 'Unexpected link: ' + ent.name)
    return resolve(ent.parentPath, ent.name).slice(resolve(dir).length + 1).replaceAll('\\', '/')
  }).sort()
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const paths = list(dist)
const expected = new Set([...releaseAssets, noticesFile, 'index.html'])
const bundle = /^assets\/[\w.-]+-[\w-]{8}\.(js|css|svg|webp)$/
for (const path of paths) {
  assert(expected.has(path) || bundle.test(path), 'Unexpected release file: ' + path)
  assert(!/\.(md|html?)$/i.test(path) || path === 'index.html', path)
}
for (const path of expected) assert(paths.includes(path), 'Missing: ' + path)
for (const path of releaseAssets) {
  assert.equal(sha(resolve(dist, path)), sha(resolve('public', path)), 'Changed: ' + path)
}
assert.equal(readFileSync(resolve(dist, noticesFile), 'utf8'), notices())
assert.equal(sha('public/licenses/ascii-sharks.txt'), sha('src/vendor/ascii-sharks/LICENSE'))
for (const path of paths.filter(name => /\.(html|js|css)$/.test(name))) {
  const text = readFileSync(resolve(dist, path), 'utf8')
  for (const [url] of text.matchAll(/\/(?:media|fonts|demo|ocean)\/[\w./-]+\.(?:jpe?g|webp|png|svg|mp4|webm|woff2|css)\b/g)) {
    assert(expected.has(url.slice(1)), path + ' references missing ' + url)
  }
}
const media = paths.filter(name => /\.(?:jpe?g|webp|png|svg|mp4|webm)$/i.test(name))
const inventory = Object.fromEntries(media.map(path => [path, sha(resolve(dist, path))]))
if (print) console.log(JSON.stringify(inventory, null, 2))
else {
  const omitted = list('public').filter(path => !expected.has(path))
  const bytes = files => files.reduce((n, path) => n + statSync(resolve('public', path)).size, 0)
  console.log('PASS: %d public assets (%d bytes), %d withheld (%d bytes), notices intact.',
    releaseAssets.length, bytes(releaseAssets), omitted.length, bytes(omitted))
}
if (commercial) {
  const records = JSON.parse(readFileSync('scripts/commercial-rights.json', 'utf8'))
  const pending = media.filter(path => {
    const record = records[path]
    return record?.sha256 !== inventory[path] || record?.commercialWeb !== true ||
      !['holder','evidence','reviewer','scope'].every(key => typeof record[key] === 'string' && record[key].trim())
  })
  if (pending.length) {
    console.error('BLOCKED: missing commercial rights records or changed assets (' + pending.length + '):\n' + pending.join('\n'))
    process.exitCode = 1
  } else console.log('Commercial rights records present. Confirm scope and validity with the rights owner.')
} else if (!print) console.log('Packaging only. Commercial clearance NOT checked; rerun with --commercial.')
