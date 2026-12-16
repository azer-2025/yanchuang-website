import {createRequire} from 'node:module'
import {readFileSync, lstatSync, mkdirSync, copyFileSync, writeFileSync} from 'node:fs'
import {dirname, resolve} from 'node:path'

// New public/ files are local-only until deliberately added here. Includes dynamic
// URLs from oceanMedia, StageShowcase, ObolFinale, ProjectLibrary and guide ids.
const under = (dir, names) => names.trim().split(/\s+/).map(name => dir + '/' + name)
export const releaseAssets = [
  // @techstark/opencv-js 4.11.0-release.1 (Apache-2.0), loaded only on demand
  ...under('media/park-vision','opencv.js LICENSE.txt'),
  'demo/residence.glb',
  'media/swift-route/shanghai.json',
  ...under('media/sound-wave','2.webp 6.webp 4.webp 10.webp 17.webp 21.webp 8.webp 15.webp 23.webp 5.webp 19.webp 22.webp credits.txt'),
  ...under('demo','jobs-1600.webp jobs-420.webp arm-1600.webp arm-420.webp home-1600.webp home-420.webp show-1600.webp show-420.webp'),
  ...under('demo','jobs.webp route.webp park.webp show.webp home.webp arm.webp plc.webp'),
  'favicon.svg', 'demo/project-screen.svg', 'demo/project-demo.webm',
  ...under('fonts', 'site-typography.css Inter-Variable.woff2 Inter-OFL.txt Nunito-Variable.woff2 Nunito-OFL.txt'),
  'licenses/ascii-sharks.txt', 'media/ascii-folder/LICENSE.txt', 'media/ascii-folder/box.png',
  'media/case-samples.webp', 'media/footer/signal-scene.mp4', 'media/shipcraft/editor.png',
  'media/krung/3.webp', 'ocean/coast-v05.webp',
  ...under('media/about', 'glass-orb.webm glass-orb.webp'),
  ...under('media/guides', 'embedded.jpg mechanical.jpg software.jpg management.jpg'),
  ...under('media/mechanical-tear', 'blueprint.webp drive-assembly.webp caliper.webp'),
  ...under('media/stages', 'crystal.webp cube.webp gyro.webp knot.webp'),
  ...under('media/obol', `
    bronze-poster.webp bronze-turn.webp scene-embedded.webp scene-software.webp scene-management.webp
    scene-mid.webp scene-hero-solder.webp studio-machinist.webp studio-machinist-cutout.webp
    studio-letter.webp studio-journey.webp service-brief.webp service-build.webp service-draft.webp
    service-review.webp workbench.webp direction-chip.webp direction-embedded.webp
    finale-fresco.webp finale-hand-left.webp finale-hand-right.webp`),
  ...under('media/ocean', `
    dm-sans-OFL.txt dm-sans-latin.woff2 wave-surface.webp wave-underwater.webp
    surface-poster.webp underwater-poster.webp douyin-ocean-plate-surface-clarity.webp
    douyin-ocean-plate-underwater-clarity.webp douyin-reference-clarity.mp4
    douyin-reference-surface-clarity.webp`),
  ...under('media/ocean/web', `
    wide-dive.mp4 wide-surface.mp4 wide-underwater.mp4
    portrait-dive.mp4 portrait-surface.mp4 portrait-underwater.mp4`),
]

export const isBundle = path => /^assets\/[\w.-]+-[\w-]{8}\.(js|css|svg|webp)$/.test(path)
export const noticesFile = 'licenses/third-party.txt'
export function notices() {
  const require = createRequire(import.meta.url)
  const read = file => readFileSync(file, 'utf8')
  const dir = id => id === 'scheduler'
    ? dirname(require.resolve('scheduler/package.json', {paths: [require.resolve('react-dom')]}))
    : resolve('node_modules', id)
  return ['react', 'react-dom', 'scheduler', 'three', 'lucide-react', 'qrcode-generator'].map(id => {
    const {version} = JSON.parse(read(resolve(dir(id), 'package.json')))
    let body
    if (id === 'qrcode-generator') {
      // 1.4.4 has the copyright and MIT link in its JS header but no LICENSE.
      const header = read(resolve(dir(id), 'qrcode.js')).split('var qrcode =')[0]
      const mit = read(resolve(dir('react'), 'LICENSE'))
      if (!header.includes('Kazuhiko Arase') || !header.includes('MIT license') || !mit.includes('Permission is hereby granted'))
        throw new Error('Review qrcode-generator license')
      body = header + mit.slice(mit.indexOf('Permission is hereby granted'))
    } else body = read(resolve(dir(id), 'LICENSE'))
    return id + ' ' + version + '\n' + body
  }).join('\n\n')
}

export function copyReleaseAssets(dir) {
  for (const path of releaseAssets) {
    const src = resolve('public', path)
    const dest = resolve(dir, path)
    if (!lstatSync(src).isFile()) throw new Error('Missing release asset: ' + path)
    mkdirSync(dirname(dest), {recursive:true})
    copyFileSync(src, dest)
  }
  writeFileSync(resolve(dir, noticesFile), notices())
}
