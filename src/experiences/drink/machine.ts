import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { colors, capacity, blend, read, type Plan } from './process'

export type Frame = {
  plan: Plan
  s: ReturnType<typeof read>
  stock: number[]
  running: boolean
  locked: boolean
}
export const devices = [
  '鲜橙罐',
  '葡萄罐',
  '青柠罐',
  '搅拌罐',
  '灌装头',
  '封盖机',
  '输送线',
  '控制柜',
  '鲜橙阀',
  '葡萄阀',
  '青柠阀',
]
const clamp = (v: number) => Math.min(1, Math.max(0, v))
export function machine(host: HTMLDivElement, select: (n: number) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 3, -3, 0.1, 90)
  const env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(renderer),
    map = pm.fromScene(env, 0.04)
  world.environment = map.texture
  world.environmentIntensity = 0.68
  env.dispose()
  pm.dispose()
  const sun = new T.DirectionalLight(0xfff6ec, 1.45)
  sun.position.set(-4, 10, 6)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.015
  world.add(sun, new T.HemisphereLight(0xffffff, 0xc6d4da, 0.48))
  const floor = new T.Mesh(new T.PlaneGeometry(36, 36), new T.ShadowMaterial({ opacity: 0.14 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  world.add(floor)
  const material = (color: string, metalness = 0, roughness = 0.36) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const metal = material('#c4cdd3', 0.88, 0.24),
    chrome = material('#e9edf0', 0.95, 0.13),
    white = material('#eef0ec', 0.25),
    ink = material('#213234', 0.48),
    green = material('#17705b', 0.26),
    red = material('#ed4931'),
    gold = material('#ffab24')
  const glass = new T.MeshPhysicalMaterial({
    color: '#86b9c6',
    transparent: true,
    opacity: 0.31,
    roughness: 0.13,
    metalness: 0.18,
    clearcoat: 1,
    depthWrite: false,
  })
  const rim = material('#7b969a', 0.48, 0.16)
  rim.transparent = true
  rim.opacity = 0.8
  const juice = material('#fea336', 0, 0.2),
    cap = material('#0d7356'),
    lights = [red, gold, green].map((m) => m.clone())
  const group = (id: number, x = 0, y = 0, z = 0, parent: T.Object3D = world) => {
    const g = new T.Group()
    g.position.set(x, y, z)
    g.userData.id = id
    parent.add(g)
    return g
  }
  function add(p: T.Object3D, g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const mesh = new T.Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = m !== glass
    p.add(mesh)
    return mesh
  }
  const box = (
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material,
    r = 0.02,
  ) => add(p, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z)
  const cyl = (p: T.Object3D, x: number, y: number, z: number, r: number, h: number, m: T.Material, rt = r) =>
    add(p, new T.CylinderGeometry(rt, r, h, 40), m, x, y, z)
  const pipe = (p: T.Object3D, coords: number[][], r: number, m: T.Material) => {
    const pts = coords.map((q) => new T.Vector3(...q)),
      curve = new T.CurvePath<T.Vector3>()
    let a = pts[0]
    for (let i = 1; i < pts.length - 1; i++) {
      const b = pts[i],
        c = pts[i + 1],
        start = b.clone().lerp(a, Math.min(0.45, 0.13 / b.distanceTo(a))),
        end = b.clone().lerp(c, Math.min(0.45, 0.13 / b.distanceTo(c)))
      curve.add(new T.LineCurve3(a, start))
      curve.add(new T.QuadraticBezierCurve3(start, b, end))
      a = end
    }
    curve.add(new T.LineCurve3(a, pts.at(-1)!))
    add(p, new T.TubeGeometry(curve, 64, r, 12, false), m, 0, 0, 0)
    return curve
  }
  const belt = group(6, 0, 0, 1.18)
  for (const z of [-0.42, 0.42]) {
    box(belt, 0, 0.64, z, 10.1, 0.27, 0.12, metal)
    box(belt, 0, 0.64, z + 0.062, 9.92, 0.05, 0.01, ink)
    for (const x of [-4.55, -1.6, 1.6, 4.55]) {
      box(belt, x, 0.32, z, 0.14, 0.58, 0.14, metal)
      cyl(belt, x, 0.05, z, 0.14, 0.1, ink)
      box(belt, x, 0.89, z, 0.06, 0.38, 0.06, chrome)
    }
    box(belt, 0, 1, z, 9.96, 0.035, 0.04, chrome)
  }
  box(belt, 0, 0.735, 0, 10, 0.11, 0.81, ink)
  const rollers = Array.from({ length: 38 }, (_, i) => {
    const drum = cyl(belt, -4.87 + i * 0.263, 0.72, 0, 0.125, 0.81, metal)
    drum.rotation.x = Math.PI / 2
    box(drum, 0, 0, 0.124, 0.016, 0.78, 0.006, ink)
    cyl(belt, drum.position.x, 0.65, 0.49, 0.037, 0.028, chrome).rotation.x = Math.PI / 2
    return drum
  })
  cyl(belt, -4.77, 0.62, 0.64, 0.21, 0.33, green).rotation.x = Math.PI / 2
  for (let i = 0; i < 4; i++)
    cyl(belt, -4.77, 0.62, 0.55 + i * 0.057, 0.224, 0.017, ink).rotation.x = Math.PI / 2
  const tanks = [-3.94, -2.27, -0.6, 1.46].map((x, i) => {
    const mix = i === 3,
      r = mix ? 0.9 : 0.678,
      g = group(i, x, 0, -0.63)
    const fluid = mix ? juice : material(colors[i], 0, 0.19)
    for (const k of [-1, 1])
      for (const j of [-1, 1]) {
        const a = k * r * 0.66,
          b = j * r * 0.66
        cyl(g, a, 0.82, b, 0.055, 1.55, metal)
        cyl(g, a, 0.05, b, 0.107, 0.09, ink)
      }
    cyl(g, 0, 1.4, 0, 0.23, 0.36, metal, r)
    cyl(g, 0, 2.48, 0, r, 1.84, glass)
    const level = cyl(g, 0, 2.47, 0, r - 0.042, 1, fluid)
    for (const h of [1.57, 3.4]) {
      cyl(g, 0, h, 0, r + 0.036, 0.115, metal)
      cyl(g, 0, h + 0.069, 0, r + 0.011, 0.03, ink)
      for (let k = 0; k < 10; k++)
        cyl(
          g,
          Math.cos(k * 0.628) * r * 0.96,
          h + 0.085,
          Math.sin(k * 0.628) * r * 0.96,
          0.026,
          0.045,
          chrome,
        )
    }
    cyl(g, 0, 3.54, 0, r, 0.15, white, r * 0.65)
    for (let k = 0; k < 11; k++)
      box(
        g,
        -r * 0.49,
        1.76 + k * 0.14,
        r * 0.88,
        k % 5 ? 0.073 : 0.16,
        0.018,
        0.025,
        white,
        0.005,
      ).rotation.y = -0.52
    for (const sign of [-1, 1]) cyl(g, r * 0.84 * sign, 2.48, r * 0.56, 0.025, 1.8, chrome)
    if (mix) return { g, level }
    cyl(g, 0, 3.66, 0, 0.16, 0.12, ink)
    cyl(g, 0, 3.74, 0, 0.175, 0.065, fluid)
    const valve = group(i + 8, 0, 1, 0, g)
    cyl(valve, 0, 0.02, 0, 0.098, 0.44, chrome)
    box(valve, 0, 0, 0.1, 0.34, 0.27, 0.36, ink)
    cyl(valve, 0, 0, 0.32, 0.123, 0.13, fluid).rotation.x = Math.PI / 2
    const handle = box(valve, 0, 0, 0.4, 0.17, 0.039, 0.026, white)
    const y = 0.54 + i * 0.135,
      z = 0.28 + i * 0.13
    const curve = pipe(
      g,
      [
        [0, 0.85, 0],
        [0, y, 0],
        [0, y, z],
        [1.46 - x, y, z],
        [1.46 - x, 1.26, z],
        [1.46 - x, 1.26, 0],
      ],
      0.052,
      metal,
    )
    const beads = Array.from({ length: 12 }, () => add(g, new T.SphereGeometry(0.067, 10, 8), fluid, 0, 0, 0))
    return { g, level, handle, curve, beads }
  })
  const mixer = tanks[3].g
  cyl(mixer, 0, 3.85, 0, 0.27, 0.5, green)
  for (let i = 0; i < 5; i++) cyl(mixer, 0, 3.68 + 0.079 * i, 0, 0.3, 0.035, ink)
  cyl(mixer, 0, 4.13, 0, 0.23, 0.08, metal)
  const rotor = group(3, 0, 0, 0, mixer)
  cyl(rotor, 0, 2.61, 0, 0.052, 1.94, chrome)
  for (const y of [1.84, 2.26]) box(rotor, 0, y, 0, 1.22, 0.135, 0.21, metal).rotation.z = 0.13
  const nozzle = group(4, 1.46, 0, 1.18),
    sealer = group(5, 3.12, 0, 1.18)
  pipe(
    nozzle,
    [
      [0, 2.95, -1.04],
      [0, 2.95, 0],
      [0, 2.6, 0],
    ],
    0.077,
    chrome,
  )
  cyl(nozzle, 0, 2.56, 0, 0.18, 0.33, green)
  const head = group(4, 0, 0, 0, nozzle)
  cyl(head, 0, 2.38, 0, 0.095, 0.44, metal)
  cyl(head, 0, 2.12, 0, 0.055, 0.16, chrome)
  const stream = cyl(nozzle, 0, 1.6, 0, 0.03, 1, juice)
  box(sealer, 0, 1.45, -0.73, 0.28, 2.9, 0.26, metal)
  box(sealer, 0, 2.83, -0.35, 0.54, 0.23, 1.15, white)
  cyl(sealer, 0, 3.12, 0, 0.205, 0.39, green)
  const press = group(5, 0, 0, 0, sealer)
  cyl(press, 0, 2.61, 0, 0.085, 0.83, chrome)
  cyl(press, 0, 2.19, 0, 0.19, 0.25, ink)
  const lid = cyl(press, 0, 2.035, 0, 0.112, 0.1, cap)
  const panel = group(7, 4.16, 0, -0.58)
  box(panel, 0, 1.23, 0, 1.33, 2.38, 0.88, white, 0.08)
  box(panel, 0, 0.11, 0, 1.29, 0.19, 0.83, ink)
  box(panel, 0, 1.84, 0.45, 1.05, 0.71, 0.075, ink)
  box(panel, 0, 1.84, 0.495, 0.91, 0.57, 0.02, green)
  for (let i = 0; i < 4; i++) box(panel, -0.31 + i * 0.2, 1.8, 0.51, 0.1, 0.14 + i * 0.067, 0.015, white)
  for (let i = 0; i < 5; i++) box(panel, 0, 0.49 + 0.083 * i, 0.45, 0.81, 0.034, 0.021, ink)
  cyl(panel, 0.27, 1.22, 0.47, 0.16, 0.08, gold).rotation.x = Math.PI / 2
  cyl(panel, 0.27, 1.22, 0.56, 0.109, 0.16, red).rotation.x = Math.PI / 2
  for (const x of [-0.36, -0.12])
    cyl(panel, x, 1.22, 0.48, 0.085, 0.075, x < -0.2 ? green : ink).rotation.x = Math.PI / 2
  cyl(panel, 0, 2.61, 0, 0.045, 0.48, metal)
  lights.forEach((m, i) => {
    cyl(panel, 0, 3.16 - i * 0.18, 0, 0.12, 0.16, m)
    cyl(panel, 0, 3.25 - i * 0.18, 0, 0.126, 0.025, ink)
  })
  const bottles = Array.from({ length: 7 }, () => {
    const g = group(6, 0, 0.85, 0, belt)
    cyl(g, 0, 0.365, 0, 0.218, 0.73, glass)
    cyl(g, 0, 0.825, 0, 0.218, 0.19, glass, 0.095)
    cyl(g, 0, 0.995, 0, 0.095, 0.15, glass)
    for (const y of [0.03, 0.68, 1.059]) cyl(g, 0, y, 0, y > 1 ? 0.112 : 0.222, 0.035, rim)
    const liquid = cyl(g, 0, 0.37, 0, 0.209, 1, juice)
    cyl(g, 0, 0.36, 0, 0.224, 0.29, white)
    add(g, new T.CylinderGeometry(0.225, 0.225, 0.014, 40, 1, true), green, 0, 0.215, 0)
    add(g, new T.CylinderGeometry(0.225, 0.225, 0.014, 40, 1, true), green, 0, 0.505, 0)
    for (const sign of [-1, 1])
      pipe(
        g,
        [
          [sign * 0.199, 0.7, 0],
          [sign * 0.214, 0.74, 0],
          [sign * 0.09, 0.92, 0],
          [sign * 0.09, 1.04, 0],
        ],
        0.009,
        rim,
      )
    cyl(g, 0, 0.36, 0.219, 0.095, 0.017, juice).rotation.x = Math.PI / 2
    box(g, 0.049, 0.455, 0.23, 0.081, 0.042, 0.015, green).rotation.z = 0.58
    const top = cyl(g, 0, 1.1, 0, 0.112, 0.1, cap)
    return { g, liquid, top }
  })
  host.append(renderer.domElement)
  const orbit = new OrbitControls(camera, renderer.domElement)
  orbit.enablePan = false
  orbit.minZoom = 0.55
  orbit.maxZoom = 3.6
  orbit.maxPolarAngle = Math.PI * 0.49
  const labels = Array.from(host.parentElement!.querySelectorAll<HTMLElement>('.fs-tank-label'))
  function render() {
    renderer.render(world, camera)
    const visible =
      camera.zoom < 1.12 &&
      host.clientWidth > 530 &&
      camera.position.y < 13 &&
      camera.position.z > 16 &&
      Math.abs(camera.position.x) < 10
    labels.forEach((el, i) => {
      el.hidden = !visible
      if (!visible) return
      const point = tanks[i].g.localToWorld(new T.Vector3(0, 2.5, 0.72)).project(camera)
      el.style.left = (point.x + 1) * 50 + '%'
      el.style.top = (1 - point.y) * 50 + '%'
    })
  }
  orbit.addEventListener('change', render)
  function view(i: number) {
    const [x, y, z, dx, dy, dz, k] = [
      [0, 1.94, 0, 5, 7, 19, 1],
      [0, 1.95, 0, 0, 0.7, 19, 1],
      [0, 0, 0.3, 0, 20, 0.01, 1],
      [1.98, 1.84, 0.68, 4, 3, 16, 2.05],
    ][i]
    orbit.target.set(x, y, z)
    camera.position.set(x + dx, y + dy, z + dz)
    camera.zoom = k
    orbit.update()
    render()
  }
  // Supersample thin rails and glass edges, with a pixel budget for large fullscreen displays.
  function fit() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const scale = Math.max(11.7 / w, 6.3 / h)
    camera.left = (-scale * w) / 2
    camera.right = -camera.left
    camera.top = (scale * h) / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    const ratio = Math.min(Math.max(2, window.devicePixelRatio), 3, Math.sqrt(6_000_000 / (w * h)))
    renderer.setDrawingBufferSize(w, h, ratio)
    render()
  }
  const resize = new ResizeObserver(fit)
  resize.observe(host)
  let resolution: MediaQueryList
  function watchDensity() {
    resolution = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    resolution.addEventListener('change', watchDensity, { once: true })
    fit()
  }
  watchDensity()
  const ray = new T.Raycaster()
  let down = [0, 0]
  function start(e: PointerEvent) {
    down = [e.clientX, e.clientY]
  }
  function pick(e: PointerEvent) {
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    const r = host.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    )
    for (const hit of ray.intersectObjects(world.children)) {
      let obj: T.Object3D | null = hit.object
      while (obj) {
        if (obj.userData.id !== undefined) return select(obj.userData.id)
        obj = obj.parent
      }
    }
  }
  host.addEventListener('pointerdown', start)
  host.addEventListener('pointerup', pick)
  return {
    view,
    update({ plan, s, stock, running, locked }: Frame) {
      const { t, fill, stage } = s
      juice.color.set(blend(plan.mix))
      const mixed = juice.color.clone()
      if (stage <= 2)
        juice.color.set(colors[plan.mix.indexOf(Math.max(...plan.mix))]).lerp(mixed, clamp((t - 3) / 2))
      tanks.forEach(({ level, handle, curve, beads }, i) => {
        const h = i === 3 ? (s.mixer / 500) * 1.72 : (stock[i] / capacity) * 1.71
        level.visible = h > 0.001
        level.scale.y = h
        level.position.y = 1.63 + h / 2
        const on = stage === 1 && plan.mix[i] > 0
        if (handle) handle.rotation.z = on ? Math.PI / 2 : 0
        beads?.forEach((b, j) => {
          b.visible = on
          if (on && curve) b.position.copy(curve.getPointAt((j / 12 + t * 0.55) % 1))
        })
      })
      rotor.rotation.y = clamp((t - 3) / 2) * Math.PI * 10
      head.position.y = -0.108 * clamp(Math.min(t - 5, 7 - t) / 0.34)
      stream.visible = fill > 0 && fill < 1
      stream.scale.y = 1.08 - 0.72 * fill
      stream.position.y = 1.93 - stream.scale.y / 2
      press.position.y = -0.085 * clamp(Math.min(t - 8, 9 - t) / 0.46)
      lid.visible = t >= 8 && t < 8.5
      lights.forEach((m, i) =>
        m.emissive.copy(m.color).multiplyScalar(i === (running ? 2 : locked ? 1 : -1) ? 1.8 : 0),
      )
      bottles.forEach(({ g, liquid, top }, j) => {
        g.visible = j < plan.count - s.done
        g.position.x =
          j === 0
            ? 0.42 + 1.04 * s.infeed + 1.66 * s.transfer + 2.5 * s.outfeed
            : 0.42 - j * 1.04 + 1.04 * s.infeed
        const h = j ? 0 : fill * 0.72
        liquid.visible = h > 0
        liquid.scale.y = h
        liquid.position.y = h / 2
        top.visible = !j && t >= 8.5
      })
      rollers.forEach((o) => (o.rotation.y = (s.infeed + s.transfer + s.outfeed) * Math.PI * 2))
      render()
    },
    dispose() {
      host.removeEventListener('pointerdown', start)
      host.removeEventListener('pointerup', pick)
      resize.disconnect()
      resolution.removeEventListener('change', watchDensity)
      orbit.dispose()
      world.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      sun.shadow.dispose()
      map.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
