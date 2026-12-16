import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
export function Scene({ arm = false, values }: { arm?: boolean; values: number[] }) {
  const ref = useRef<HTMLDivElement>(null),
    draw = useRef<(v: number[]) => void>(() => {})
  const [error, fail] = useState(false)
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
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.toneMapping = T.ACESFilmicToneMapping
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(34, 1, 0.1, 80)
    const controls = new OrbitControls(cam, renderer.domElement)
    controls.target.set(0, arm ? 1.6 : 1.05, 0)
    controls.maxPolarAngle = Math.PI * 0.48
    controls.enablePan = false
    controls.minDistance = 4
    controls.maxDistance = 23
    const sky = new T.HemisphereLight(0xfff8ea, 0x94aac2, 2.2),
      sun = new T.DirectionalLight(0xffefce, 3.5)
    sun.position.set(4, 7, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 })
    sun.shadow.bias = -0.0004
    scene.add(sky, sun)
    function shape(
      parent: T.Object3D,
      geo: T.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
    ) {
      const o = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.61 }))
      o.castShadow = o.receiveShadow = true
      o.position.set(x, y, z)
      parent.add(o)
      return o
    }
    function box(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: number,
      r = 0.035,
      parent: T.Object3D = scene,
    ) {
      return shape(parent, new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z)
    }
    function cyl(
      x: number,
      y: number,
      z: number,
      r: number,
      h: number,
      c: number,
      parent: T.Object3D = scene,
    ) {
      return shape(parent, new T.CylinderGeometry(r, r, h, 48), c, x, y, z)
    }
    const ink = 0x233244,
      ivory = 0xeee8dc,
      wood = 0x936445
    let apply: (v: number[]) => void
    {
      cyl(0, -0.12, 0, 2.7, 0.22, 0x526983)
      for (let i = 1; i < 6; i++) {
        const ring = shape(scene, new T.TorusGeometry(0.45 * i, 0.009, 6, 100), 0xa7bfd4, 0, 0, 0)
        ring.rotation.x = Math.PI / 2
      }
      cyl(0, 0.14, 0, 0.67, 0.28, ink)
      let parent: T.Object3D = scene
      const joints = [0.35, 1.22, 1.04, 0.43, 0.34, 0.24].map((length, i) => {
        const group = new T.Group()
        parent.add(group)
        group.position.y = i === 0 ? 0.28 : parent.userData.len
        group.userData.len = length
        parent = group
        const r = 0.32 - 0.036 * i
        const axis = cyl(0, 0, 0, r, r * 2.2, ink, group)
        if ([1, 2, 4].includes(i)) axis.rotation.x = Math.PI / 2
        for (const k of [-1, 1]) {
          const hub = cyl(0, 0, k * r * 1.1, r * 0.68, 0.04, 0x9cb0bf, group)
          hub.rotation.x = Math.PI / 2
        }
        box(0, length / 2, 0, r * 1.6, length, r * 1.65, i === 5 ? ink : 0xff831c, 0.08, group)
        box(0, length / 2, r * 0.83, r * 0.55, length * 0.5, 0.03, 0x394859, 0.01, group)
        return group
      })
      box(0.08, 0.38, 0, 0.25, 0.08, 0.08, ink, 0.02, parent)
      cyl(0.2, 0.47, 0, 0.038, 0.25, wood, parent)
      apply = (v) =>
        joints.forEach((g, i) => (g.rotation[[1, 2, 4].includes(i) ? 'z' : 'y'] = T.MathUtils.degToRad(v[i])))
    }
    const render = () => renderer.render(scene, cam)
    let frame = 0
    let previous: number[] = []
    draw.current = (v) => {
      cancelAnimationFrame(frame)
      if (arm || !previous.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
    controls.addEventListener('change', render)
    const observer = new ResizeObserver(() => {
      const w = host.clientWidth,
        h = host.clientHeight
      if (!w || !h) return
      cam.aspect = w / h
      cam.updateProjectionMatrix()
      cam.position.set(4, arm ? 4 : 6, arm ? 7 : 9).multiplyScalar(Math.max(1, 1.14 / cam.aspect))
      renderer.setSize(w, h, false)
      controls.update()
      render()
    })
    observer.observe(host)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [arm])
  useEffect(() => draw.current(values), [values])
  return (
    <div className="scene" ref={ref}>
      <span>{error ? '当前浏览器无法启用 WebGL' : '拖动旋转 · 滚轮缩放'}</span>
    </div>
  )
}
