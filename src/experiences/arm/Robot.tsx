import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { axes, lengths, pose, rad, tip } from './motion'

function build(el: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  el.append(renderer.domElement)
  const world = new T.Scene(),
    cam = new T.OrthographicCamera(-4, 4, 3, -3, 0.01, 80),
    orbit = new OrbitControls(cam, renderer.domElement)
  orbit.enablePan = false
  orbit.minZoom = 0.45
  orbit.maxZoom = 3
  orbit.maxPolarAngle = Math.PI * 0.49
  world.add(new T.HemisphereLight(0xf5faff, 0xa8b1c6, 1.65))
  const key = new T.DirectionalLight(0xfff3dd, 2.45)
  key.position.set(3, 7, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0004
  world.add(key)
  const rim = new T.DirectionalLight(0xb5daff, 2.4)
  rim.position.set(-4, 5, -4)
  world.add(rim)
  const paint = (color: number, metalness = 0.15) =>
    new T.MeshStandardMaterial({ color, metalness, roughness: 0.38 })
  const orange = paint(0xff6a08),
    steel = paint(0xaebdcd, 0.5),
    black = paint(0x252b34),
    dark = paint(0x10151d),
    floor = paint(0x293443)
  const cyan = new T.MeshBasicMaterial({ color: 0x51ebdc })
  function add(p: T.Object3D, g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const o = new T.Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    p.add(o)
    return o
  }
  function disk(p: T.Object3D, r: number, h: number, m: T.Material, y: number, x = 0, z = 0) {
    return add(p, new T.CylinderGeometry(r, r, h, 48), m, x, y, z)
  }
  function box(
    p: T.Object3D,
    w: number,
    h: number,
    d: number,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r = 0.035,
  ) {
    return add(p, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
  }
  const pad = disk(world, 2.32, 0.12, floor, -0.07)
  pad.castShadow = false
  disk(world, 2.31, 0.06, dark, -0.16)
  for (let i = 1; i <= 5; i++)
    add(world, new T.TorusGeometry(i * 0.44, 0.004, 5, 120), i === 5 ? steel : black, 0, 0, 0).rotation.x =
      Math.PI / 2
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36
    box(
      world,
      0.012,
      0.006,
      i % 6 ? 0.06 : 0.14,
      i % 6 ? steel : orange,
      2.12 * Math.sin(a),
      0,
      2.12 * Math.cos(a),
      0,
    ).rotation.y = a
  }
  box(world, 1.12, 0.13, 1.12, black, 0, 0.06, 0, 0.06)
  disk(world, 0.48, 0.14, steel, 0.16)
  for (const x of [-0.46, 0.46]) for (const z of [-0.46, 0.46]) disk(world, 0.044, 0.06, steel, 0.15, x, z)
  let parent: T.Object3D = world
  const joints = lengths.map((l, i) => {
    const joint = new T.Group()
    parent.add(joint)
    joint.position.y = i ? lengths[i - 1] : 0.22
    parent = joint
    const r = [0.39, 0.285, 0.25, 0.155, 0.145, 0.098][i]
    if (axes[i] === 'z') {
      disk(joint, r, r * 2.12, orange, 0).rotation.x = Math.PI / 2
      for (const sign of [-1, 1]) {
        disk(joint, r * 0.78, 0.055, black, 0, 0, sign * r * 1.1).rotation.x = Math.PI / 2
        disk(joint, r * 0.52, 0.062, steel, 0, 0, sign * r * 1.12).rotation.x = Math.PI / 2
        disk(joint, r * 0.39, 0.069, dark, 0, 0, sign * r * 1.14).rotation.x = Math.PI / 2
        for (let k = 0; k < 8; k++)
          disk(
            joint,
            r * 0.046,
            0.018,
            steel,
            r * 0.66 * Math.cos((k * Math.PI) / 4),
            r * 0.66 * Math.sin((k * Math.PI) / 4),
            sign * (r * 1.1 + 0.03),
          ).rotation.x = Math.PI / 2
      }
    } else {
      disk(joint, r, 0.1, black, 0.055)
      disk(joint, r * 0.98, 0.04, steel, 0.12)
    }
    if (i === 0) {
      disk(joint, 0.37, 0.23, orange, 0.24)
      box(joint, 0.55, 0.23, 0.52, orange, 0, 0.35, 0)
    }
    if (i === 1 || i === 2) {
      box(joint, r * 1.55, l, r * 1.56, orange, 0, l / 2, 0, 0.1)
      for (const sign of [-1, 1]) {
        box(joint, r * 0.88, l * 0.55, 0.024, black, 0, l * 0.49, r * 0.78 * sign, 0.012)
        for (let j = 0; j < 5; j++)
          box(joint, r * 0.6, 0.024, 0.03, steel, 0, l * (0.36 + j * 0.054), r * 0.78 * sign)
      }
      const cable = new T.CatmullRomCurve3([
        new T.Vector3(-r * 0.8, 0.04, 0),
        new T.Vector3(-r * 1.46, l * 0.26, 0),
        new T.Vector3(-r * 1.42, l * 0.76, 0),
        new T.Vector3(-r * 0.77, l - 0.03, 0),
      ])
      add(joint, new T.TubeGeometry(cable, 18, 0.033, 8, false), dark, 0, 0, 0)
    }
    if (i === 3 || i === 4) {
      disk(joint, r * 0.87, l * 0.74, orange, l * 0.56)
      disk(joint, r * 0.92, 0.046, black, l * 0.74)
    }
    if (i === 5) {
      disk(joint, 0.065, 0.22, steel, 0.21)
      box(joint, 0.155, 0.06, 0.06, black, 0.06, 0.31, 0)
      disk(joint, 0.035, 0.1, orange, 0.36, 0.12)
      add(joint, new T.SphereGeometry(0.035), cyan, 0.12, l, 0)
    }
    return joint
  })
  const line = new T.Line(
    new T.BufferGeometry(),
    new T.LineDashedMaterial({ color: 0x54efdf, dashSize: 0.056, gapSize: 0.032 }),
  )
  world.add(line)
  const dots = new T.InstancedMesh(new T.SphereGeometry(0.044), cyan, 24)
  dots.frustumCulled = false
  world.add(dots)
  let baseWidth = 1,
    baseHeight = 1
  const render = () => {
    cam.updateMatrixWorld()
    world.updateMatrixWorld()
    let factor = 1
    const ends = [
      ...joints.map((j) => j.getWorldPosition(new T.Vector3())),
      joints[5].localToWorld(new T.Vector3(0.12, 0.41, 0)),
    ]
    for (const point of ends) {
      point.applyMatrix4(cam.matrixWorldInverse)
      factor = Math.max(
        factor,
        (Math.abs(point.x) + 0.38) / baseWidth,
        (Math.abs(point.y) + 0.62) / baseHeight,
      )
    }
    cam.left = -baseWidth * factor
    cam.right = -cam.left
    cam.top = baseHeight * factor
    cam.bottom = -cam.top
    cam.updateProjectionMatrix()
    renderer.render(world, cam)
  }
  orbit.addEventListener('change', render)
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = el
    if (!w || !h) return
    const s = Math.max(5.6 / w, 4.65 / h)
    baseWidth = (w * s) / 2
    baseHeight = (h * s) / 2
    renderer.setSize(w, h, false)
    render()
  })
  resize.observe(el)
  return {
    update(v: number[]) {
      joints.forEach((j, i) => (j.rotation[axes[i]] = v[i] * rad))
      render()
    },
    view(n: number) {
      const [x, y, z] = [
        [3, 4.4, 10],
        [0, 1.8, 10],
        [0, 12, 0.01],
      ][n]
      orbit.target.set(0.26, 1.12, 0)
      cam.position.set(x, y, z)
      cam.zoom = 1
      orbit.update()
      render()
    },
    draw(points: number[][], show: boolean) {
      line.visible = dots.visible = show && points.length > 1
      if (line.visible) {
        line.geometry.dispose()
        const n = (points.length - 1) * 48
        line.geometry = new T.BufferGeometry().setFromPoints(
          Array.from({ length: n + 1 }, (_, i) => tip(pose(points, i / 48))),
        )
        line.computeLineDistances()
        dots.count = points.length
        points.forEach((q, i) => dots.setMatrixAt(i, new T.Matrix4().makeTranslation(tip(q))))
        dots.instanceMatrix.needsUpdate = true
      }
      render()
    },
    dispose() {
      resize.disconnect()
      orbit.dispose()
      world.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      dots.dispose()
      key.shadow.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
export function Robot({
  angles,
  points,
  show,
  view,
}: {
  angles: number[]
  points: number[][]
  show: boolean
  view: { id: number }
}) {
  const host = useRef<HTMLDivElement>(null),
    api = useRef<ReturnType<typeof build> | null>(null),
    [error, fail] = useState(false)
  useEffect(() => {
    try {
      api.current = build(host.current!)
    } catch {
      fail(true)
    }
    return () => api.current?.dispose()
  }, [])
  useEffect(() => api.current?.view(view.id), [view])
  useEffect(() => api.current?.draw(points, show), [points, show])
  useEffect(() => api.current?.update(angles), [angles])
  return (
    <div ref={host} className="ax-canvas">
      {error && '请启用 WebGL 查看机械手'}
    </div>
  )
}
