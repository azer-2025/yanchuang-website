import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { SceneSkeleton } from '../../prototype/systems/Skeleton'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
// A local landscape for the TV, with no network video or playback loop.
function screenArtwork(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 288
  const ctx = canvas.getContext('2d')!
  const dusk = ctx.createLinearGradient(0, 0, 0, 240)
  dusk.addColorStop(0, '#405e9b')
  dusk.addColorStop(0.59, '#d99387')
  dusk.addColorStop(0.84, '#ffc680')
  ctx.fillStyle = dusk
  ctx.fillRect(0, 0, 512, 288)
  ctx.fillStyle = '#fff6cb'
  ctx.beginPath()
  ctx.arc(344, 125, 35, 0, Math.PI * 2)
  ctx.fill()
  ;['#796e96', '#565f8a', '#2e446a', '#182a49'].forEach((color, i) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, 288)
    for (let x = 0; x <= 512; x++) {
      const y =
        136 +
        i * 36 +
        25 * Math.sin(0.014 * x + i * 2) +
        9 * Math.cos(x * 0.032 + i) +
        4 * Math.sin(x * 0.086)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(512, 288)
    ctx.fill()
  })
  const pos = mesh.geometry.getAttribute('position')
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2)
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / 2.1, 0.5 + pos.getY(i) / 1.18)
  mesh.geometry.setAttribute('uv', uv)
  const art = new T.CanvasTexture(canvas)
  art.colorSpace = T.SRGBColorSpace
  mesh.material.emissiveMap = art
}
export default function Residence({
  values,
  camera,
  area,
}: {
  values: number[]
  camera: { step: number }
  area: number
}) {
  const navigate = useRef((area: number, step: number) => {})
  const ref = useRef<HTMLDivElement>(null),
    draw = useRef<(v: number[]) => void>(() => {})
  const [error, fail] = useState(false)
  const [ready, setReady] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const host = ref.current!
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      fail(true)
      return
    }
    host.appendChild(renderer.domElement)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.toneMapping = T.ACESFilmicToneMapping
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-7, 7, 5, -5, 0.1, 80)
    const controls = new OrbitControls(cam, renderer.domElement)
    controls.target.set(0, 1.05, 0)
    controls.maxPolarAngle = Math.PI * 0.48
    controls.enablePan = false
    controls.minZoom = 0.55
    controls.maxZoom = 4
    controls.maxDistance = 23
    const sky = new T.HemisphereLight(0xfff8ea, 0x94aac2, 2.2),
      sun = new T.DirectionalLight(0xfff1df, 3.5)
    sun.position.set(-5, 8, 3)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 })
    sun.shadow.radius = 3.2
    sun.shadow.bias = -0.00018
    sun.shadow.normalBias = 0.012
    scene.add(sky, sun)
    const living = new T.PointLight(0xffbd75, 0, 6)
    living.position.set(1.81, 2.14, 0.18)
    const bedroom = new T.PointLight(0xffaa54, 0, 5)
    bedroom.position.set(4.36, 2.44, -2.73)
    const screenLight = new T.PointLight(0x579cff, 0, 4)
    screenLight.position.set(0.68, 1.6, -2.5)
    const kitchen = new T.PointLight(0xffc17a, 0, 3.4)
    kitchen.position.set(-4.28, 1.78, -2.96)
    const cove = new T.PointLight(0xffb763, 0, 2.7)
    cove.position.set(0.78, 0.17, -2.76)
    scene.add(living, bedroom, screenLight, kitchen, cove)
    let apply: (v: number[]) => void = () => {}
    let disposed = false
    function release(root: T.Object3D) {
      root.traverse((node) => {
        if (node instanceof T.Mesh) {
          node.geometry.dispose()
          node.material.emissiveMap?.dispose()
          node.material.map?.dispose()
          node.material.dispose()
        }
      })
    }
    const request = new AbortController()
    fetch('/demo/residence.glb', { signal: request.signal })
      .then((res) => {
        if (!res.ok) throw Error('model unavailable')
        return res.arrayBuffer()
      })
      .then((data) => new GLTFLoader().parseAsync(data, ''))
      .then(({ scene: model }) => {
        if (disposed) {
          release(model)
          return
        }
        scene.add(model)
        model.traverse((node) => {
          if (node instanceof T.Mesh) {
            node.castShadow = node.receiveShadow = true
            if (node.name === 'Balustrade') {
              node.material.transparent = true
              node.material.opacity = 0.19
              node.material.depthWrite = false
              node.castShadow = false
            }
          }
        })
        const part = (name: string) =>
          model.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
        const drapes = [part('DrapeL'), part('DrapeR')]
        const shade = part('WarmLamp'),
          bedside = part('BedLamp')
        bedside.material = bedside.material.clone()
        const pane = part('Glass'),
          tv = part('Television'),
          ac = part('Vent')
        screenArtwork(tv)
        apply = ([light, curtain, day, cooling, screen, , , , , bed]) => {
          living.intensity = light * 0.092
          kitchen.intensity = Math.sqrt(light) * 0.52
          cove.intensity = Math.sqrt(light) * 0.26
          bedroom.intensity = bed * 0.102
          screenLight.intensity = screen * 1.8
          sky.intensity = 0.52 + day * 0.014 + day * curtain * 0.000074
          sky.color.setHex(0x7c9cdd).lerp(dayColor, day / 100)
          sun.intensity = 0.3 + day * 0.015 + day * curtain * 0.00023
          drapes.forEach((g) => (g.scale.x = 1 - curtain * 0.0086))
          shade.material.emissive.setHex(0xffad51).multiplyScalar(light * 0.05)
          bedside.material.emissive.setHex(0xffae59).multiplyScalar(bed * 0.06)
          pane.material.emissive.setHex(0xb6e4ff).multiplyScalar(day * 0.009)
          tv.material.emissive.setHex(0xffffff).multiplyScalar(screen * 1.35)
          ac.material.emissive.setHex(0x54e3ff).multiplyScalar(cooling * 2)
        }
        apply(previous)
        render()
        setReady(true)
      })
      .catch(() => {
        if (!disposed) fail(true)
      })
    const dayColor = new T.Color(0xfff9f4)
    const render = () => renderer.render(scene, cam)
    let frame = 0
    let previous: number[] = []
    draw.current = (v) => {
      cancelAnimationFrame(frame)
      if (!previous.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        previous = v
        apply(v)
        render()
        return
      }
      const from = previous,
        start = performance.now()
      function fade(now: number) {
        const t = Math.min(1, Math.max(0, (now - start) / 600))
        previous = from.map((x, i) => x + (v[i] - x) * t * t * (3 - 2 * t))
        apply(previous)
        render()
        if (t < 1) frame = requestAnimationFrame(fade)
      }
      frame = requestAnimationFrame(fade)
    }
    let flight = 0,
      initialized = false
    const stopFlight = () => cancelAnimationFrame(flight)
    controls.addEventListener('start', stopFlight)
    navigate.current = (area, step) => {
      stopFlight()
      if (step) cam.zoom = T.MathUtils.clamp(cam.zoom * 1.25 ** step, 0.55, 4)
      else {
        const [x, z, zoom] = [
          [0, 0, 1],
          [0, -1.03, 1.53],
          [4.24, -1.32, 1.9],
          [-4.45, -1.52, 1.93],
          [-4.8, 1.56, 2.32],
          [-0.15, 3.03, 2.12],
          [4.56, 1.75, 2.26],
        ][area]
        const from = controls.target.clone(),
          to = new T.Vector3(x, 0.99, z)
        const start = performance.now(),
          oldZoom = cam.zoom
        const initial = cam.position.clone(),
          end = new T.Vector3(x - 5, 18, z + 18)
        const animate = initialized && !matchMedia('(prefers-reduced-motion: reduce)').matches
        initialized = true
        const tick = (now: number) => {
          const u = animate ? T.MathUtils.smoothstep(now - start, 0, 720) : 1
          controls.target.lerpVectors(from, to, u)
          cam.position.lerpVectors(initial, end, u)
          cam.zoom = T.MathUtils.lerp(oldZoom, zoom, u)
          cam.updateProjectionMatrix()
          controls.update()
          if (u === 1) render()
          if (u < 1) flight = requestAnimationFrame(tick)
        }
        tick(start)
        return
      }
      cam.updateProjectionMatrix()
      controls.update()
      render()
    }
    controls.addEventListener('change', render)
    const observer = new ResizeObserver(() => {
      const w = host.clientWidth,
        h = host.clientHeight
      if (!w || !h) return
      const unit = Math.max(15.1 / w, 10.65 / h)
      cam.left = (-w * unit) / 2
      cam.right = -cam.left
      cam.top = (h * unit) / 2
      cam.bottom = -cam.top
      cam.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      controls.update()
      render()
    })
    observer.observe(host)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.removeEventListener('change', render)
      controls.dispose()
      sun.shadow.dispose()
      disposed = true
      request.abort()
      stopFlight()
      controls.removeEventListener('start', stopFlight)
      release(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [attempt])
  useEffect(() => navigate.current(area, camera.step), [area, camera, attempt])
  useEffect(() => draw.current(values), [values, attempt])
  return (
    <div className="scene" ref={ref}>
      {!ready && !error && <SceneSkeleton />}
      {error && (
        <button
          className="hh-retry"
          onClick={() => {
            fail(false)
            retry((n) => n + 1)
          }}
        >
          三维住宅加载失败，点击重试
        </button>
      )}
    </div>
  )
}
