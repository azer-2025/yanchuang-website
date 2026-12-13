import {execFileSync, spawnSync} from 'node:child_process'
import {dirname, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {preflight, releasePlan, manifestSha256, stageRelease} from './release-plan.mjs'

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'))

function build() {
  const mode = process.argv[2]
  const manager = process.env.npm_execpath
  if (!manager || process.argv.length !== 3 || !['--release','--verify'].includes(mode))
    throw Error('Use pnpm build:verify or pnpm build:release')
  const env = {...process.env}
  for (const key of Object.keys(env)) if (/^(VITE_|YC_|NODE_ENV$)/i.test(key)) delete env[key]
  const run = (...args) => execFileSync(process.execPath, args, {env,stdio:'inherit',windowsHide:true})
  const script = name => run(manager,'run',name)

  preflight('.')
  script('test')
  run('--test','scripts/release-plan.test.mjs')
  // tsc does not remove stale modules. Only trust outputs emitted by this compilation.
  const output = execFileSync(process.execPath, ['server/node_modules/typescript/bin/tsc','-p','server','--listEmittedFiles'],
    {env,encoding:'utf8',windowsHide:true})
  const emitted = output.split(/\r?\n/).filter(line=>line.startsWith('TSFILE: '))
    .map(line=>relative('server/dist',line.slice(8)).split(sep).join('/'))
  script('build')
  const plan = releasePlan('.',emitted)
  script('test:build')
  run('--test','scripts/check-launch-evidence.test.cjs')
  if (mode === '--verify') {
    console.log('PASS: verified client + server ('+Object.keys(plan).length+' files). No commercial clearance or release package.')
    return
  }
  const gate = (args, vars=env) => spawnSync(process.execPath,args,{
    env:vars,stdio:'inherit',windowsHide:true
  }).status === 0
  const rights = gate(['scripts/check-release-assets.mjs','--commercial'])
  // The gate re-reads disk. It must approve this exact, frozen plan, not a later candidate.
  const readiness = gate(['scripts/check-launch-evidence.cjs','--expect-manifest='+manifestSha256(plan)],{
    ...env,YC_LAUNCH_EVIDENCE:process.env.YC_LAUNCH_EVIDENCE
  })
  if (!rights || !readiness) throw Error('Release gates incomplete. No package created.')
  console.log('Release directory:', stageRelease('.',plan))
}

try { build() } catch (error) {
  if (error.stdout) process.stderr.write(error.stdout)
  console.error('Build blocked:',error.message)
  process.exitCode = 1
}
