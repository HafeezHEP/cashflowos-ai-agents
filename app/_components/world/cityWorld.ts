// The full 3D World dashboard: a sky archipelago above a sea of clouds.
//   • Centre: the Dashboard island (the big tree, a stone plaza, signposts).
//   • Around it, joined by rope bridges, one island per menu group:
//       CRM        — a meeting house with a clock & calendar tower, a lantern per
//                    appointment today, stepping stones = leads at each pipeline stage
//       Marketing  — a lighthouse and a billboard whose bars are your sales funnel
//       ERP        — a warehouse, a crane, one crate per open task (red = late orders)
//                    (internal key 'operations')
//       HR         — a village hall with a flag, a little person per team member
//                    (dimmed = on leave today), a notice board that glows when
//                    leave or claims wait for approval
//       Finance    — a bank vault, coin stacks for this month's cash in vs out
//       Robot      — a giant robot, turning gears, one drone per AI employee
// Drag to orbit, scroll / pinch to zoom, click an island to fly to it.
// Everything is built from code, so it loads fast with nothing to download.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32, noise, roughen, paint, softDot, cloudTexture } from './kit'
import type { DistrictKey, WorldShape } from '@/lib/world-data'

type Opts = {
  reducedMotion: boolean
  shape: WorldShape
  labels: Partial<Record<DistrictKey, HTMLElement | null>>
  onPick: (key: DistrictKey | null) => void
  onReady?: () => void
}
export type CityHandle = { stop: () => void; focus: (key: DistrictKey | null) => void }

const rand = mulberry32(2026)
const rr = (a: number, b: number) => a + rand() * (b - a)

// Where each island sits (x, y, z) and its size.
// `view` is the compass angle the camera uses when it flies to that island (fronts face it).
// Tuning: all islands sit about 47–54 units from the hub. CRM and HR fill the open
// front gap (between Marketing on the left and Robot on the right); their `view` points
// straight out from the hub, so the hub's bridge lands at the back of each landmark.
// CRM and HR come LAST in this list so the random roots/clouds of the older islands
// stay exactly as they were.
const SITES: Record<DistrictKey, { pos: THREE.Vector3; r: number; accent: number; label: number; view: number }> = {
  dashboard: { pos: new THREE.Vector3(0, 0, 0), r: 16, accent: 0xe3c46b, label: 27, view: 0 },
  marketing: { pos: new THREE.Vector3(-48, 3, 12), r: 11.5, accent: 0xa50016, label: 22, view: -0.75 },
  operations: { pos: new THREE.Vector3(-24, 7, -46), r: 12.5, accent: 0x2f6fb0, label: 19, view: -0.45 },
  finance: { pos: new THREE.Vector3(28, 6, -46), r: 12.5, accent: 0xc9a227, label: 19, view: 0.45 },
  robot: { pos: new THREE.Vector3(48, 2, 12), r: 11.5, accent: 0x2ba39a, label: 14, view: 0.75 },
  crm: { pos: new THREE.Vector3(-28, 4, 38), r: 11, accent: 0xd9772b, label: 17, view: -0.6 },
  hr: { pos: new THREE.Vector3(28, 3, 38), r: 11, accent: 0x7d5bbe, label: 16, view: 0.6 },
}
/** Islands added after the first five: they draw from their own random streams. */
const LATE_ISLANDS: DistrictKey[] = ['crm', 'hr']
const DISTRICTS = Object.keys(SITES) as DistrictKey[]

export function startCity(canvas: HTMLCanvasElement, opts: Opts): CityHandle {
  const { shape } = opts
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xb9cde2, 190, 520)
  const camera = new THREE.PerspectiveCamera(45, 2, 0.5, 1400) // far must clear the 700-radius sky dome from the phone camera (~240 out)

  const time = { value: 0 }
  const disposables: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x }
  const anims: ((t: number, dt: number) => void)[] = []

  // Materials: vertex-coloured flat rock/grass, plus a cache of plain colours.
  const flat = (p: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, ...p }))
  const flatMat = flat()
  const mats = new Map<string, THREE.MeshStandardMaterial>()
  const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const k = color + JSON.stringify(extra)
    if (!mats.has(k)) mats.set(k, keep(new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...extra })))
    return mats.get(k)!
  }
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    keep(geo)
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    return o
  }
  const GOLD = 0xc9a227, CHAR = 0x2a2d33, CREAM = 0xf0e9d8, RED = 0xa50016

  // ── Sky
  const sunDir = new THREE.Vector3(0.5, 0.6, -0.62).normalize()
  scene.add(new THREE.Mesh(
    keep(new THREE.SphereGeometry(700, 32, 16)),
    keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSun: { value: sunDir } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uSun; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y*2.6 + 0.12, 0.0, 1.0);
          vec3 col = mix(vec3(0.93,0.91,0.86), vec3(0.24,0.5,0.86), pow(h, 0.75));
          // Below the horizon: a deep, hazy blue so the islands stand out over the clouds.
          float d = clamp(-vDir.y*2.2, 0.0, 1.0);
          col = mix(col, vec3(0.42,0.58,0.78), smoothstep(0.0, 1.0, d));
          float s = max(dot(normalize(vDir), uSun), 0.0);
          col += vec3(1.0,0.86,0.6) * pow(s, 16.0) * 0.5 + vec3(1.0,0.95,0.85) * pow(s, 380.0) * 0.8;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })),
  ))
  scene.add(new THREE.HemisphereLight(0xdbe9f7, 0x7a8a6a, 1.05))
  const sun = new THREE.DirectionalLight(0xffe3b3, 3.0)
  sun.position.copy(sunDir).multiplyScalar(120)
  scene.add(sun)

  // ── Islands
  const stone = (x: number, y: number, z: number, c: THREE.Color) => {
    const n = noise.fbm(x * 0.2 + 3, y * 0.2 + z * 0.1, 2) * 0.5 + 0.5
    c.setRGB(0.7 + n * 0.16, 0.62 + n * 0.14, 0.52 + n * 0.12)
    if (n > 0.7) c.lerp(new THREE.Color(0x6f8f45), 0.55)
  }
  const pickables: THREE.Mesh[] = []
  const groups = {} as Record<DistrictKey, THREE.Group>
  const falls: { x: number; y: number; z: number; h: number }[] = []

  for (const key of DISTRICTS) {
    const { pos, r } = SITES[key]
    const g = new THREE.Group()
    g.position.copy(pos)
    scene.add(g)
    groups[key] = g

    const depth = r * 1.25
    const under = keep(new THREE.ConeGeometry(r * 1.02, depth, 18, 9))
    under.rotateX(Math.PI)
    under.translate(0, -depth / 2 - 0.9, 0)
    roughen(under, r * 0.3, 0.22, new THREE.Vector3(0, -depth * 0.3, 0), key.length)
    roughen(under, r * 0.08, 0.8, new THREE.Vector3(0, -depth * 0.3, 0))
    paint(under, stone)
    g.add(new THREE.Mesh(under, flatMat))

    // Grass top: only the rim is roughened sideways, so buildings sit flat at y = 0.
    const top = keep(new THREE.CylinderGeometry(r, r * 0.97, 1.8, 26, 1))
    top.translate(0, -0.9, 0)
    {
      const p = top.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z)
        if (d < 0.01) continue
        const k = 1 + noise.n2(x * 0.3 + key.length, z * 0.3) * 0.07
        p.setX(i, x * k); p.setZ(i, z * k)
      }
      top.computeVertexNormals()
    }
    paint(top, (x, y, z, c) => {
      if (y > -0.1) c.set(0x79a640).lerp(new THREE.Color(0xa2c457), noise.n2(x * 0.4, z * 0.4) * 0.5 + 0.4)
      else c.set(0x6e5a40)
    })
    g.add(new THREE.Mesh(top, flatMat))

    // Hanging roots (newer islands use their own random stream; see LATE_ISLANDS)
    const own = LATE_ISLANDS.includes(key) ? mulberry32(key.charCodeAt(0) * 131 + key.length) : rand
    for (let k = 0; k < 9; k++) {
      const len = 2 + own() * 4
      const rg = keep(new THREE.CylinderGeometry(0.05, 0.12, len, 4))
      rg.translate(0, -len / 2, 0)
      const m = new THREE.Mesh(rg, mat(k % 3 ? 0x6b8f3a : 0x5a4630))
      const a = own() * Math.PI * 2
      m.position.set(Math.cos(a) * r * 0.93, -1.6, Math.sin(a) * r * 0.93)
      g.add(m)
    }

    // A waterfall pouring off the side that faces away from the sun
    const a = Math.atan2(pos.z, pos.x) + (key === 'dashboard' ? 1.9 : 0.6)
    falls.push({ x: pos.x + Math.cos(a) * r * 0.97, y: pos.y - 0.4, z: pos.z + Math.sin(a) * r * 0.97, h: 46 })

    // Invisible column used to detect clicks on the island
    const pick = new THREE.Mesh(keep(new THREE.CylinderGeometry(r * 1.05, r * 0.6, 34, 12)), keep(new THREE.MeshBasicMaterial({ visible: false })))
    pick.position.set(0, 4, 0)
    pick.userData.key = key
    g.add(pick)
    pickables.push(pick)
  }

  // ── Waterfalls into the cloud sea
  const fallMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: time },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h(float n){ return fract(sin(n*127.1)*43758.5453); }
      void main(){
        float lane = floor(vUv.x*20.0);
        float f = fract(vUv.y*2.0 + uTime*(0.5 + h(lane)*0.7) + h(lane+3.0)*7.0);
        float s = smoothstep(0.0,0.45,f) * smoothstep(1.0,0.55,f);
        float edge = smoothstep(0.0,0.3,vUv.x) * smoothstep(1.0,0.7,vUv.x);
        float fade = smoothstep(1.0,0.94,vUv.y) * smoothstep(0.0,0.5,vUv.y);
        gl_FragColor = vec4(mix(vec3(0.8,0.9,0.97), vec3(1.0), s), (0.3 + 0.5*s) * edge * fade);
      }`,
  }))
  for (const f of falls) {
    const geo = keep(new THREE.PlaneGeometry(2.2, f.h))
    geo.translate(0, -f.h / 2, 0)
    const m = new THREE.Mesh(geo, fallMat)
    m.position.set(f.x, f.y, f.z)
    m.lookAt(f.x * 2, f.y, f.z * 2)
    scene.add(m)
  }

  // ── Sea of clouds below, and a few high clouds drifting past
  const cloudTex = keep(cloudTexture(5))
  const clouds: { s: THREE.Sprite; speed: number }[] = []
  for (let k = 0; k < 90; k++) {
    const low = k < 70
    const m = keep(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: low ? rr(0.7, 0.95) : rr(0.4, 0.7), depthWrite: false }))
    const s = new THREE.Sprite(m)
    const sc = low ? rr(50, 95) : rr(30, 60)
    s.scale.set(sc, sc * 0.5, 1)
    const a = rand() * Math.PI * 2, d = low ? rr(0, 230) : rr(120, 260)
    s.position.set(Math.cos(a) * d, low ? rr(-46, -28) : rr(30, 60), Math.sin(a) * d - 20)
    scene.add(s)
    clouds.push({ s, speed: low ? rr(0.4, 1) : rr(1, 2) })
  }

  // ── Rope bridges from the centre island to each district
  const plank = keep(new THREE.BoxGeometry(2.6, 0.22, 0.75))
  const plankMat = mat(0x8a6642)
  const ropeMat = mat(0x5a4630)
  for (const key of DISTRICTS) {
    if (key === 'dashboard') continue
    const to = SITES[key].pos
    const dir = new THREE.Vector3(to.x, 0, to.z).normalize()
    const A = dir.clone().multiplyScalar(SITES.dashboard.r - 0.5).setY(0.05)
    const B = to.clone().addScaledVector(dir, -(SITES[key].r - 0.5)).setY(to.y + 0.05)
    const mid = A.clone().lerp(B, 0.5)
    mid.y -= A.distanceTo(B) * 0.08 // sag
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B)
    const n = Math.round(A.distanceTo(B) / 0.95)
    const im = new THREE.InstancedMesh(plank, plankMat, n)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const p = curve.getPoint(t), tan = curve.getTangent(t)
      const side = new THREE.Vector3().crossVectors(up, tan).normalize()
      const nrm = new THREE.Vector3().crossVectors(tan, side).normalize()
      q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, nrm, tan))
      im.setMatrixAt(i, m4.compose(p, q, new THREE.Vector3(1, 1, 1)))
    }
    scene.add(im)
    const side = new THREE.Vector3().crossVectors(up, dir).normalize()
    for (const s of [-1.35, 1.35]) {
      const off = side.clone().multiplyScalar(s).setY(1.1)
      const rope = new THREE.QuadraticBezierCurve3(A.clone().add(off), mid.clone().add(off).setY(mid.y + 1.1), B.clone().add(off))
      scene.add(mesh(new THREE.TubeGeometry(rope, 40, 0.07, 5), ropeMat))
      for (const end of [A, B]) {
        const post = mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.2, 6), ropeMat)
        post.position.copy(end).add(side.clone().multiplyScalar(s)).setY(end.y + 1.1)
        scene.add(post)
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // Landmarks
  // ════════════════════════════════════════════════════════════════════════

  // ── Dashboard: plaza, the big tree, lanterns, signposts, a slow gold ring
  {
    const g = groups.dashboard
    g.add(mesh(new THREE.CylinderGeometry(8.5, 8.8, 0.35, 28), mat(0xd9d2c3), 0, 0.15, 0))
    g.add(mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.6, 20), mat(0xbfb6a4), 0, 0.4, 0))
    const tree = new THREE.Group()
    const trunk = keep(new THREE.CylinderGeometry(0.7, 1.6, 10, 9, 6))
    trunk.translate(0, 5, 0)
    {
      const p = trunk.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin((p.getY(i) / 10) * Math.PI) * 0.9)
      trunk.computeVertexNormals()
    }
    paint(trunk, (x, y, z, c) => c.setRGB(0.36, 0.27, 0.19).multiplyScalar(0.85 + noise.n2(y * 2, x * 3) * 0.2))
    tree.add(new THREE.Mesh(trunk, flatMat))
    const leaves = [0x5b8f30, 0x77a93c, 0x98c24c]
    for (let k = 0; k < 26; k++) {
      const lg = keep(new THREE.IcosahedronGeometry(rr(2.4, 3.8), 1))
      roughen(lg, 0.6, 0.8)
      const base = new THREE.Color(leaves[k % 3])
      paint(lg, (x, y, z, c) => c.copy(base).multiplyScalar(0.82 + (y > 0 ? 0.28 : 0)))
      const m = new THREE.Mesh(lg, flatMat)
      const a = rand() * Math.PI * 2, d = rr(0.4, 7)
      m.position.set(0.9 + Math.cos(a) * d, rr(10.5, 13.5) - d * 0.22, Math.sin(a) * d)
      m.scale.y = 0.62
      tree.add(m)
    }
    tree.position.y = 0.7
    g.add(tree)
    anims.push(t => { tree.rotation.z = Math.sin(t * 0.6) * 0.012 })

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2
      const x = Math.cos(a) * 7.6, z = Math.sin(a) * 7.6
      g.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.4, 6), mat(CHAR), x, 1.3, z))
      g.add(mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), mat(0xffe2a0, { emissive: 0xffc860, emissiveIntensity: 0.9 }), x, 2.7, z))
    }
    // Signposts pointing to each district, in that district's colour
    for (const key of DISTRICTS) {
      if (key === 'dashboard') continue
      const d = new THREE.Vector3(SITES[key].pos.x, 0, SITES[key].pos.z).normalize()
      const post = new THREE.Group()
      post.position.set(d.x * 11.5, 0, d.z * 11.5)
      post.add(mesh(new THREE.CylinderGeometry(0.18, 0.22, 4, 6), mat(0x6b5236), 0, 2, 0))
      const board = mesh(new THREE.BoxGeometry(3.2, 0.9, 0.18), mat(SITES[key].accent), 1.2, 3.3, 0)
      post.add(board)
      post.rotation.y = -Math.atan2(d.z, d.x)
      g.add(post)
    }
    const ring = mesh(new THREE.TorusGeometry(5, 0.28, 8, 64), mat(GOLD, { metalness: 0.7, roughness: 0.3, emissive: 0x3a2a00 }), 0, 21, 0)
    g.add(ring)
    anims.push(t => { ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.4) * 0.25; ring.rotation.z = t * 0.3 })
  }

  // ── Marketing: lighthouse with a sweeping beam + funnel billboard
  {
    const g = groups.marketing
    const lh = new THREE.Group()
    lh.position.set(-3, 0, -2.5)
    let y = 0
    for (let k = 0; k < 6; k++) {
      const r0 = 2.3 - k * 0.14, r1 = r0 - 0.14
      lh.add(mesh(new THREE.CylinderGeometry(r1, r0, 2, 16), mat(k % 2 ? 0xf4f1ea : RED), 0, y + 1, 0))
      y += 2
    }
    lh.add(mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 16), mat(CHAR), 0, y + 0.15, 0))
    lh.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.9, 12), mat(0xfff0b8, { emissive: 0xffd76a, emissiveIntensity: 1.4 }), 0, y + 1.3, 0))
    lh.add(mesh(new THREE.ConeGeometry(1.5, 1.6, 12), mat(RED), 0, y + 3, 0))
    const beamMat = keep(new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    const beams = new THREE.Group()
    beams.position.y = y + 1.3
    for (const s of [1, -1]) {
      const cone = keep(new THREE.ConeGeometry(2.2, 18, 20, 1, true))
      cone.translate(0, -9, 0)
      const b = new THREE.Mesh(cone, beamMat)
      b.rotation.z = (s * Math.PI) / 2
      beams.add(b)
    }
    lh.add(beams)
    g.add(lh)
    anims.push((t) => { beams.rotation.y = t * 0.6 })

    // Billboard: five bars = your funnel (views → leads → appointments → closed → nurture)
    const bb = new THREE.Group()
    bb.position.set(4.2, 0, 3)
    bb.rotation.y = -0.2
    bb.add(mesh(new THREE.BoxGeometry(8.4, 0.6, 2.4), mat(CHAR), 0, 0.3, 0))
    bb.add(mesh(new THREE.BoxGeometry(8.4, 9.5, 0.3), mat(0x3a3e46), 0, 5.35, -1.05))
    const fmax = Math.max(...shape.funnel, 1)
    const barCols = [0xe3c46b, 0xd9a441, 0xc9752e, RED, 0x7e0011]
    const bars: { m: THREE.Mesh; h: number }[] = []
    shape.funnel.forEach((v, i) => {
      // Log scale: website views run in the hundreds of thousands, closed deals in single digits.
      const h = 0.5 + 7.5 * (Math.log10(v + 1) / Math.log10(fmax + 1))
      const geo = keep(new THREE.BoxGeometry(1.25, 1, 1.25))
      geo.translate(0, 0.5, 0)
      const m = new THREE.Mesh(geo, mat(barCols[i], { emissive: barCols[i], emissiveIntensity: 0.12 }))
      m.position.set(-3.2 + i * 1.6, 0.6, 0)
      m.scale.y = 0.01
      bb.add(m)
      bars.push({ m, h })
    })
    g.add(bb)
    anims.push((t) => {
      for (const [i, b] of bars.entries()) {
        const k = THREE.MathUtils.clamp((t - 0.8 - i * 0.18) / 1.2, 0, 1)
        b.m.scale.y = Math.max(0.01, b.h * (1 - Math.pow(1 - k, 3)))
      }
    })
  }

  // ── Operations: warehouse, crane, crates (one per open task; red = late orders)
  {
    const g = groups.operations
    const wh = new THREE.Group()
    wh.position.set(-2.5, 0, -2)
    wh.add(mesh(new THREE.BoxGeometry(9, 4.6, 7), mat(0xb9c3cc), 0, 2.3, 0))
    wh.add(mesh(new THREE.BoxGeometry(9.05, 0.7, 7.05), mat(0x2f6fb0), 0, 3.6, 0))
    for (const s of [1, -1]) {
      const slab = mesh(new THREE.BoxGeometry(9.8, 0.3, 4.3), mat(CHAR), 0, 5.55, s * 1.85)
      slab.rotation.x = s * 0.42
      wh.add(slab)
    }
    wh.add(mesh(new THREE.BoxGeometry(3, 3, 0.2), mat(0x4a525c), 0, 1.5, 3.55))
    const warn = mesh(new THREE.SphereGeometry(0.45, 12, 8), mat(shape.lowStock ? 0xff3b30 : 0x47c26b, { emissive: shape.lowStock ? 0xff2a1a : 0x2fae55, emissiveIntensity: 1.2 }), 3.6, 6.4, 0)
    wh.add(warn)
    g.add(wh)
    if (shape.lowStock) anims.push((t) => { warn.visible = Math.sin(t * 6) > -0.2 })

    const crate = keep(new THREE.BoxGeometry(1.3, 1.3, 1.3))
    const total = Math.min(shape.crates, 18), red = Math.min(shape.lateCrates, 4)
    for (let i = 0; i < total + red; i++) {
      const col = i < red ? RED : i % 3 ? 0xb08850 : 0xc49a5c
      const k = i, row = Math.floor(k / 6), cIdx = k % 6
      const x = 3 + (cIdx % 3) * 1.45, z = 2 + Math.floor(cIdx / 3) * 1.45, yy = 0.65 + row * 1.32
      const m = new THREE.Mesh(crate, mat(col))
      m.position.set(x, yy, z)
      m.rotation.y = rr(-0.15, 0.15)
      g.add(m)
    }
    const crane = new THREE.Group()
    crane.position.set(5.5, 0, -5)
    crane.add(mesh(new THREE.BoxGeometry(0.6, 13, 0.6), mat(0xe3b53c), 0, 6.5, 0))
    const jib = new THREE.Group()
    jib.position.y = 13
    jib.add(mesh(new THREE.BoxGeometry(11, 0.5, 0.5), mat(0xe3b53c), 3, 0, 0))
    jib.add(mesh(new THREE.BoxGeometry(1.6, 1.2, 1.2), mat(CHAR), -2.4, -0.3, 0))
    jib.add(mesh(new THREE.BoxGeometry(0.06, 5, 0.06), mat(0x333333), 7.5, -2.5, 0))
    jib.add(mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mat(0xc49a5c), 7.5, -5.4, 0))
    crane.add(jib)
    g.add(crane)
    anims.push((t) => { jib.rotation.y = Math.sin(t * 0.25) * 1.3 })
  }

  // ── Finance: the bank vault, coin stacks (this month in vs out), a spinning coin
  {
    const g = groups.finance
    const bank = new THREE.Group()
    bank.position.set(-1, 0, -2.5)
    bank.add(mesh(new THREE.BoxGeometry(11.5, 0.5, 8.5), mat(0xd9d2c3), 0, 0.25, 0))
    bank.add(mesh(new THREE.BoxGeometry(10.5, 0.5, 7.5), mat(0xe6dfd0), 0, 0.75, 0))
    bank.add(mesh(new THREE.BoxGeometry(9, 5, 4.6), mat(0xe9e2d2), 0, 3.5, -1.2))
    for (let i = 0; i < 6; i++) bank.add(mesh(new THREE.CylinderGeometry(0.42, 0.5, 5, 12), mat(CREAM), -4.2 + i * 1.68, 3.5, 2.6))
    bank.add(mesh(new THREE.BoxGeometry(10.6, 0.6, 7.6), mat(CHAR), 0, 6.3, 0))
    const tri = new THREE.Shape([new THREE.Vector2(-5.3, 0), new THREE.Vector2(5.3, 0), new THREE.Vector2(0, 2.1)])
    const ped = keep(new THREE.ExtrudeGeometry(tri, { depth: 0.6, bevelEnabled: false }))
    const pm = new THREE.Mesh(ped, mat(GOLD, { metalness: 0.6, roughness: 0.35 }))
    pm.position.set(0, 6.6, 3.2)
    bank.add(pm)
    const doorMat = mat(GOLD, { metalness: 0.8, roughness: 0.3, emissive: shape.overdue ? 0x8a0010 : 0x000000, emissiveIntensity: shape.overdue ? 0.8 : 0 })
    const door = mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.3, 28), doorMat, 0, 3, 1.15)
    door.rotation.x = Math.PI / 2
    bank.add(door)
    const wheel = new THREE.Group()
    wheel.position.set(0, 3, 1.35)
    for (let k = 0; k < 3; k++) {
      const s = mesh(new THREE.BoxGeometry(2, 0.14, 0.14), mat(CHAR), 0, 0, 0)
      s.rotation.z = (k * Math.PI) / 3
      wheel.add(s)
    }
    bank.add(wheel)
    g.add(bank)
    anims.push((t) => { wheel.rotation.z = t * 0.5 })
    if (shape.overdue) anims.push((t) => { doorMat.emissiveIntensity = 0.45 + Math.sin(t * 3) * 0.35 })

    const coin = keep(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 22))
    const stack = (n: number, x: number, color: number) => {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(coin, mat(color, { metalness: 0.7, roughness: 0.35 }))
        m.position.set(x + rr(-0.06, 0.06), 0.16 + i * 0.31, 6 + rr(-0.06, 0.06))
        g.add(m)
      }
    }
    stack(2 + Math.round(shape.coinIn * 14), 5.6, 0xe3c46b)
    stack(2 + Math.round(shape.coinOut * 14), 7.7, 0xb87333)
    const big = mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.4, 36), mat(0xe3c46b, { metalness: 0.85, roughness: 0.25, emissive: 0x3a2a00 }), -1, 13, -2)
    big.rotation.x = Math.PI / 2
    const bigG = new THREE.Group()
    bigG.add(big)
    g.add(bigG)
    anims.push((t) => { bigG.rotation.y = t * 0.9; bigG.position.y = Math.sin(t * 0.8) * 0.5 })
  }

  // ── Robot: a giant robot, gears, a drone for each AI employee
  {
    const g = groups.robot
    const bot = new THREE.Group()
    bot.position.set(0, 0, -1)
    const eyeCol = shape.waiting ? 0xff3b30 : 0x35e0d0
    bot.add(mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.3, 32), mat(0x2ba39a, { emissive: 0x1a6f68, emissiveIntensity: 0.6 }), 0, 0.15, 0))
    for (const s of [-1, 1]) bot.add(mesh(new THREE.BoxGeometry(1, 3.2, 1), mat(0x8c96a0), s * 0.9, 1.9, 0))
    bot.add(mesh(new THREE.BoxGeometry(4.2, 4.2, 2.8), mat(0xe8ecef), 0, 5.5, 0))
    bot.add(mesh(new THREE.BoxGeometry(2.2, 1.6, 0.2), mat(0x2ba39a, { emissive: 0x1a8f86, emissiveIntensity: 0.5 }), 0, 5.8, 1.45))
    const head = new THREE.Group()
    head.position.y = 9
    head.add(mesh(new THREE.BoxGeometry(3.2, 2.5, 2.6), mat(0xdfe4e8), 0, 0, 0))
    const eyeMat = mat(eyeCol, { emissive: eyeCol, emissiveIntensity: 1.6 })
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.38, 12, 8), eyeMat, s * 0.75, 0.2, 1.3))
    head.add(mesh(new THREE.BoxGeometry(1.4, 0.18, 0.1), mat(CHAR), 0, -0.6, 1.31))
    head.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 6), mat(0x8c96a0), 0, 2, 0))
    const tip = mesh(new THREE.SphereGeometry(0.32, 10, 8), mat(eyeCol, { emissive: eyeCol, emissiveIntensity: 2 }), 0, 2.9, 0)
    head.add(tip)
    bot.add(head)
    const arms: THREE.Group[] = []
    for (const s of [-1, 1]) {
      const arm = new THREE.Group()
      arm.position.set(s * 2.4, 7, 0)
      arm.add(mesh(new THREE.BoxGeometry(0.8, 3.6, 0.8), mat(0x8c96a0), 0, -1.8, 0))
      arm.add(mesh(new THREE.SphereGeometry(0.6, 10, 8), mat(0x2ba39a), 0, -3.7, 0))
      bot.add(arm)
      arms.push(arm)
    }
    g.add(bot)
    anims.push((t) => {
      arms[1].rotation.z = 2.4 + Math.sin(t * 3) * 0.35 // waving hello
      arms[0].rotation.z = -0.15
      head.rotation.y = Math.sin(t * 0.5) * 0.35
      tip.visible = Math.sin(t * 4) > -0.3
    })

    const gear = (r: number, x: number, y: number, z: number, speed: number) => {
      const gg = new THREE.Group()
      gg.position.set(x, y, z)
      const m = mat(0x6f7a85, { metalness: 0.5, roughness: 0.5 })
      const disc = mesh(new THREE.CylinderGeometry(r, r, 0.5, 24), m)
      disc.rotation.x = Math.PI / 2
      gg.add(disc)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2
        const tooth = mesh(new THREE.BoxGeometry(0.6, 0.6, 0.5), m, Math.cos(a) * (r + 0.25), Math.sin(a) * (r + 0.25), 0)
        tooth.rotation.z = a
        gg.add(tooth)
      }
      g.add(gg)
      anims.push((t) => { gg.rotation.z = t * speed })
    }
    gear(1.8, -5.5, 3, -4, 0.6)
    gear(1.2, -3.3, 5.2, -4.2, -0.9)

    const drones: { g: THREE.Group; r: number; h: number; s: number; o: number }[] = []
    const n = Math.min(Math.max(shape.robots, 0), 8)
    for (let i = 0; i < n; i++) {
      const d = new THREE.Group()
      d.add(mesh(new THREE.BoxGeometry(0.8, 0.3, 0.8), mat(0xe8ecef)))
      d.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0x35e0d0, { emissive: 0x35e0d0, emissiveIntensity: 1.5 }), 0, -0.2, 0.42))
      for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) d.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 10), mat(0x2a2d33), x, 0.2, z))
      g.add(d)
      drones.push({ g: d, r: rr(6, 9), h: rr(8, 13), s: rr(0.3, 0.6) * (i % 2 ? 1 : -1), o: (i / Math.max(n, 1)) * Math.PI * 2 })
    }
    anims.push((t) => {
      for (const d of drones) {
        const a = d.o + t * d.s
        d.g.position.set(Math.cos(a) * d.r, d.h + Math.sin(t * 1.5 + d.o) * 0.6, Math.sin(a) * d.r - 1)
        d.g.rotation.y = -a
      }
    })
  }

  const sparkTex = keep(softDot(32)) // shared soft dot (sparkles, notice-board glow)
  // ── Helpers for the newer islands: static parts are painted one colour each and
  // merged into ONE vertex-coloured mesh per landmark (one draw call instead of ~20).
  const kitbash = () => {
    const parts: THREE.BufferGeometry[] = []
    const add = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, ry = 0) => {
      if (ry) geo.rotateY(ry)
      geo.translate(x, y, z)
      paint(geo, (_x, _y, _z, c) => c.set(color))
      parts.push(geo)
    }
    const build = (m: THREE.Material = flatMat) => {
      const merged = keep(mergeGeometries(parts))
      for (const p of parts) p.dispose()
      return new THREE.Mesh(merged, m)
    }
    return { add, build }
  }
  /** A gabled roof: ridge along x, eaves at y = 0, apex at `height`, `width` across (z). */
  const gable = (len: number, width: number, height: number) => {
    const R = width / 1.732 // a 3-sided cylinder is a triangular prism
    const geo = new THREE.CylinderGeometry(R, R, len, 3)
    geo.rotateZ(-Math.PI / 2) // axis → x
    geo.rotateX(-Math.PI / 2) // one corner straight up
    geo.translate(0, R / 2, 0) // eaves at 0, apex at 1.5R
    geo.scale(1, height / (1.5 * R), 1)
    return geo
  }
  /** Rotate a geometry so its y axis points along +z (discs that face the front). */
  const facing = (geo: THREE.BufferGeometry) => { geo.rotateX(Math.PI / 2); return geo }
  const myt = () => new Date(Date.now() + 8 * 3_600_000) // Malaysia clock (UTC+8); read with getUTC*
  const white = mat(0xffffff, { roughness: 0.85 }) // base for per-instance colours
  const m5 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), col0 = new THREE.Color()
  const up1 = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), small = new THREE.Vector3(0.92, 0.92, 0.92)

  // ── CRM: meeting house + clock/calendar tower, lanterns, pipeline stepping stones.
  // Built in a local frame where the front faces +z, then turned to face the `view` angle.
  {
    const g = groups.crm
    const S = shape.crm
    const lm = new THREE.Group()
    lm.rotation.y = SITES.crm.view
    g.add(lm)
    const kb = kitbash()
    const ROOF = 0xb5562a, WALL = 0xf0e4cc, FOOT = 0xbfb6a4, WOOD = 0x6b4a2e

    // Meeting house (front wall at z = HZ + 2.5)
    const HX = -2.6, HZ = -1.2
    kb.add(new THREE.BoxGeometry(7.4, 0.4, 5.8), FOOT, HX, 0.2, HZ)
    kb.add(new THREE.BoxGeometry(6.6, 3.6, 5), WALL, HX, 2.2, HZ)
    kb.add(gable(7.6, 6, 2.6), ROOF, HX, 4, HZ)
    kb.add(new THREE.BoxGeometry(1.4, 2.4, 0.2), WOOD, HX, 1.6, HZ + 2.55) // door
    for (const s of [-1, 1]) kb.add(new THREE.BoxGeometry(1.1, 1, 0.16), 0xffe2a0, HX + s * 2.1, 2.5, HZ + 2.55) // warm windows
    kb.add(new THREE.BoxGeometry(2.4, 0.24, 1.1), FOOT, HX, 0.12, HZ + 3.1) // front step
    kb.add(new THREE.BoxGeometry(0.7, 1.6, 0.7), 0x8a7a66, HX - 2, 5.6, HZ - 1) // chimney

    // Clock & calendar tower, attached to the right of the house (front at z = TZ + 1.1)
    const TX = 2.4, TZ = -2.2
    kb.add(new THREE.BoxGeometry(2.6, 0.5, 2.6), FOOT, TX, 0.25, TZ)
    kb.add(new THREE.BoxGeometry(2.2, 9, 2.2), 0xe6dccb, TX, 4.9, TZ)
    kb.add(new THREE.BoxGeometry(2.6, 0.4, 2.6), CHAR, TX, 9.6, TZ)
    const spire = new THREE.ConeGeometry(2, 2.6, 4)
    spire.rotateY(Math.PI / 4)
    kb.add(spire, ROOF, TX, 11.1, TZ)
    kb.add(new THREE.SphereGeometry(0.28, 8, 6), GOLD, TX, 12.6, TZ)
    kb.add(facing(new THREE.CylinderGeometry(0.98, 0.98, 0.08, 24)), CHAR, TX, 8, TZ + 1.13) // clock rim
    kb.add(facing(new THREE.CylinderGeometry(0.86, 0.86, 0.1, 24)), CREAM, TX, 8, TZ + 1.16) // clock face
    for (let k = 0; k < 12; k++) { // hour marks
      const a = (k / 12) * Math.PI * 2
      kb.add(new THREE.BoxGeometry(0.08, k % 3 ? 0.1 : 0.2, 0.04), CHAR, TX + Math.sin(a) * 0.7, 8 + Math.cos(a) * 0.7, TZ + 1.22)
    }
    kb.add(new THREE.BoxGeometry(1.7, 1.8, 0.08), CHAR, TX, 5.3, TZ + 1.13) // calendar frame
    lm.add(kb.build())

    // Clock hands show the real time in Malaysia.
    const hands = new THREE.Group()
    hands.position.set(TX, 8, TZ + 1.26)
    const hourGeo = keep(new THREE.BoxGeometry(0.13, 0.48, 0.05)); hourGeo.translate(0, 0.22, 0)
    const minGeo = keep(new THREE.BoxGeometry(0.08, 0.7, 0.05)); minGeo.translate(0, 0.33, 0.03)
    const hourHand = new THREE.Mesh(hourGeo, mat(CHAR)), minHand = new THREE.Mesh(minGeo, mat(CHAR))
    hands.add(hourHand, minHand)
    lm.add(hands)
    const setClock = () => {
      const d = myt(), m = d.getUTCMinutes() + d.getUTCSeconds() / 60, h = (d.getUTCHours() % 12) + m / 60
      minHand.rotation.z = -(m / 60) * Math.PI * 2 // clockwise as seen from the front
      hourHand.rotation.z = -(h / 12) * Math.PI * 2
    }
    setClock()
    anims.push(setClock)

    // Calendar page: today's date, drawn once on a small canvas.
    {
      const cv = document.createElement('canvas')
      cv.width = cv.height = 128
      const c2 = cv.getContext('2d')!
      const d = myt()
      c2.fillStyle = '#fbf7ee'; c2.fillRect(0, 0, 128, 128)
      c2.fillStyle = '#c0452a'; c2.fillRect(0, 0, 128, 34)
      c2.fillStyle = '#fff'; c2.font = 'bold 24px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'
      c2.fillText(d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase(), 64, 18)
      c2.fillStyle = '#2a2d33'; c2.font = 'bold 68px sans-serif'
      c2.fillText(String(d.getUTCDate()), 64, 84)
      const tex = keep(new THREE.CanvasTexture(cv))
      tex.colorSpace = THREE.SRGBColorSpace
      const page = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 1.6)), keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })))
      page.position.set(TX, 5.3, TZ + 1.2)
      lm.add(page)
    }

    // Pipeline stepping stones: one per stage (new → contacted → appointment → closed → nurture),
    // winding from the bridge round the tower to the front. Height = how many leads (log scale).
    const STONE_COLS = [0xe3c46b, 0xe09a3e, 0xd9772b, 0x4bb36e, 0x8a9099]
    const PATH: [number, number][] = [[1.6, -8.2], [4.2, -5.6], [5.8, -2.4], [5.6, 1], [3.6, 3.9]]
    const stoneGeo = keep(new THREE.CylinderGeometry(0.8, 1, 1, 7))
    stoneGeo.translate(0, 0.5, 0)
    const stones = new THREE.InstancedMesh(stoneGeo, white, PATH.length)
    const smax = Math.max(...S.stages, 1)
    const stoneH = PATH.map((_, i) => 0.25 + 2.2 * (Math.log10((S.stages[i] ?? 0) + 1) / Math.log10(smax + 1)))
    const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), s0 = new THREE.Vector3()
    const col = new THREE.Color()
    PATH.forEach(([x, z], i) => {
      stones.setColorAt(i, col.set(STONE_COLS[i]))
      stones.setMatrixAt(i, m4.compose(v0.set(x, 0, z), q0, s0.set(1, 0.01, 1)))
    })
    lm.add(stones)
    let grown = false
    anims.push((t) => {
      if (grown) return
      grown = t > 4
      PATH.forEach(([x, z], i) => {
        const k = THREE.MathUtils.clamp((t - 0.8 - i * 0.18) / 1.2, 0, 1)
        stones.setMatrixAt(i, m4.compose(v0.set(x, 0, z), q0, s0.set(1, Math.max(0.01, stoneH[i] * (1 - Math.pow(1 - k, 3))), 1)))
      })
      stones.instanceMatrix.needsUpdate = true
    })

    // One lantern for each appointment today (max 8), in an arc across the front lawn.
    const nL = Math.min(Math.max(S.appointmentsToday, 0), 8)
    if (nL > 0) {
      const postGeo = keep(new THREE.CylinderGeometry(0.1, 0.13, 2, 6)); postGeo.translate(0, 1, 0)
      const lampGeo = keep(new THREE.BoxGeometry(0.5, 0.6, 0.5)); lampGeo.translate(0, 2.3, 0)
      const lampMat = keep(new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc860, emissiveIntensity: 1.1, flatShading: true }))
      const posts = new THREE.InstancedMesh(postGeo, mat(CHAR), nL)
      const lamps = new THREE.InstancedMesh(lampGeo, lampMat, nL)
      for (let i = 0; i < nL; i++) {
        const a = Math.PI / 2 + (i - (nL - 1) / 2) * 0.26 // 15° apart, centred on the front
        m4.makeTranslation(Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6)
        posts.setMatrixAt(i, m4)
        lamps.setMatrixAt(i, m4)
      }
      lm.add(posts, lamps)
      anims.push((t) => { lampMat.emissiveIntensity = 1.05 + Math.sin(t * 5) * 0.12 + Math.sin(t * 13) * 0.05 })
    }
  }

  // ── HR: village hall with a flag, the team on the lawn, a notice board for approvals.
  {
    const g = groups.hr
    const S = shape.hr
    const lm = new THREE.Group()
    lm.rotation.y = SITES.hr.view
    g.add(lm)
    const kb = kitbash()
    const ACC = SITES.hr.accent, WALL = 0xe2cfa9, FOOT = 0xbfb6a4, WOOD = 0x6b4a2e

    // Village hall (front wall at z = HZ + 2.5)
    const HX = 2.6, HZ = -1.6
    kb.add(new THREE.BoxGeometry(7.8, 0.4, 5.8), FOOT, HX, 0.2, HZ)
    kb.add(new THREE.BoxGeometry(7, 3.4, 5), WALL, HX, 2.1, HZ)
    kb.add(gable(7.8, 5.9, 2.4), 0x5d4a8a, HX, 3.8, HZ)
    kb.add(new THREE.BoxGeometry(1.5, 2.3, 0.2), WOOD, HX, 1.55, HZ + 2.55) // door
    for (const s of [-1, 1]) kb.add(new THREE.BoxGeometry(1, 1, 0.16), 0xffe2a0, HX + s * 2.3, 2.3, HZ + 2.55)
    for (const s of [-1, 1]) kb.add(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 6), CREAM, HX + s * 1.1, 1.5, HZ + 3.5) // porch posts
    kb.add(gable(1.6, 2.8, 0.8), 0x5d4a8a, HX, 2.8, HZ + 3.2, Math.PI / 2) // porch roof
    kb.add(new THREE.BoxGeometry(1, 1, 1), CREAM, HX, 6.4, HZ) // bell cupola on the ridge
    const cap = new THREE.ConeGeometry(0.85, 1, 4)
    cap.rotateY(Math.PI / 4)
    kb.add(cap, 0x5d4a8a, HX, 7.4, HZ)

    // Flag pole behind the hall's left end
    const FX = -3.4, FZ = -4.4
    kb.add(new THREE.CylinderGeometry(0.4, 0.5, 0.4, 8), FOOT, FX, 0.2, FZ)
    kb.add(new THREE.CylinderGeometry(0.09, 0.12, 10.4, 6), 0x8c96a0, FX, 5.2, FZ)
    kb.add(new THREE.SphereGeometry(0.22, 8, 6), GOLD, FX, 10.5, FZ)
    lm.add(kb.build())

    // The flag waves (a small grid of vertices moved each frame).
    const flagGeo = keep(new THREE.PlaneGeometry(2.8, 1.7, 10, 4))
    flagGeo.translate(1.4, 0, 0)
    const fp = flagGeo.getAttribute('position') as THREE.BufferAttribute
    const baseX = Float32Array.from({ length: fp.count }, (_, i) => fp.getX(i))
    const flag = new THREE.Mesh(flagGeo, mat(ACC, { side: THREE.DoubleSide, roughness: 0.9 }))
    flag.position.set(FX + 0.1, 9.4, FZ)
    lm.add(flag)
    anims.push((t) => {
      for (let i = 0; i < fp.count; i++) {
        const x = baseX[i]
        fp.setZ(i, Math.sin(x * 1.7 - t * 4.2) * 0.2 * (x / 2.8))
      }
      fp.needsUpdate = true
      flagGeo.computeVertexNormals()
    })

    // Notice board on the front-left lawn: papers = things waiting (max 6); glows amber when any wait.
    const pending = Math.max(S.pendingApprovals, 0)
    const nb = new THREE.Group()
    nb.position.set(-4.8, 0, 1.6)
    nb.rotation.y = 0.45
    const kb2 = kitbash()
    for (const s of [-1, 1]) kb2.add(new THREE.CylinderGeometry(0.11, 0.13, 3, 6), WOOD, s * 1.2, 1.5, 0)
    kb2.add(new THREE.BoxGeometry(2.4, 1.6, 0.14), 0xa47a4c, 0, 2.1, 0) // cork
    kb2.add(gable(3, 0.7, 0.35), WOOD, 0, 3.05, 0)
    const papers = Math.min(Math.max(pending, 1), 6)
    for (let i = 0; i < papers; i++) {
      kb2.add(new THREE.BoxGeometry(0.5, 0.6, 0.03), i < pending ? 0xffe9a8 : CREAM, -0.75 + (i % 3) * 0.75, 2.45 - Math.floor(i / 3) * 0.72, 0.09)
    }
    nb.add(kb2.build())
    const frameKb = kitbash()
    frameKb.add(new THREE.BoxGeometry(2.6, 0.14, 0.2), 0xffffff, 0, 2.95, 0)
    frameKb.add(new THREE.BoxGeometry(2.6, 0.14, 0.2), 0xffffff, 0, 1.25, 0)
    for (const s of [-1, 1]) frameKb.add(new THREE.BoxGeometry(0.14, 1.84, 0.2), 0xffffff, s * 1.25, 2.1, 0)
    const frameMat = keep(new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.6,
      color: pending ? 0xffb52e : 0x7a5a3a, emissive: pending ? 0xff9a10 : 0x000000, emissiveIntensity: pending ? 1 : 0,
    }))
    nb.add(frameKb.build(frameMat))
    if (pending) {
      const glowMat = keep(new THREE.SpriteMaterial({ map: sparkTex, color: 0xffb030, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }))
      const glow = new THREE.Sprite(glowMat)
      glow.scale.set(6, 4.5, 1)
      glow.position.set(0, 2.1, 0.4)
      nb.add(glow)
      anims.push((t) => {
        const p = 0.5 + Math.sin(t * 2.6) * 0.5
        frameMat.emissiveIntensity = 0.6 + p * 0.8
        glowMat.opacity = 0.3 + p * 0.35
      })
    }
    lm.add(nb)

    // The team on the lawn in front of the hall (max 12). Those off today are grey and still.
    const n = Math.min(Math.max(S.team, 0), 12)
    if (n > 0) {
      const off = Math.min(Math.max(S.offToday, 0), n)
      const own = mulberry32(4242)
      const bodyGeo = keep(new THREE.CylinderGeometry(0.26, 0.4, 1.1, 7)); bodyGeo.translate(0, 0.55, 0)
      const headGeo = keep(new THREE.SphereGeometry(0.28, 8, 6)); headGeo.translate(0, 1.42, 0)
      const bodies = new THREE.InstancedMesh(bodyGeo, white, n)
      const heads = new THREE.InstancedMesh(headGeo, white, n)
      const SHIRTS = [0xa50016, 0x2f6fb0, 0xc9a227, 0x2ba39a, 0x7d5bbe, 0xd9772b]
      const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524]
      const spots: { x: number; z: number; ry: number; here: boolean }[] = []
      for (let i = 0; i < n; i++) {
        const row = i < 6 ? 0 : 1, k = i % 6
        const x = (row ? -0.4 : -1.1) + k * 1.45 + (own() - 0.5) * 0.5
        const z = (row ? 5.7 : 3.7) + (own() - 0.5) * 0.5
        const here = i < n - off
        spots.push({ x, z, ry: (own() - 0.5) * 0.8, here })
        bodies.setColorAt(i, col0.set(here ? SHIRTS[i % SHIRTS.length] : 0x8a9099))
        heads.setColorAt(i, col0.set(here ? SKIN[(i * 3) % SKIN.length] : 0xa9adb3))
      }
      const place = (t: number) => {
        spots.forEach((s, i) => {
          const hop = s.here ? Math.abs(Math.sin(t * 2.2 + i * 1.3)) * 0.1 : 0
          q1.setFromAxisAngle(up1, s.ry + (s.here ? Math.sin(t * 0.7 + i) * 0.25 : 0))
          m5.compose(v1.set(s.x, hop, s.z), q1, s.here ? one : small)
          bodies.setMatrixAt(i, m5)
          heads.setMatrixAt(i, m5)
        })
        bodies.instanceMatrix.needsUpdate = true
        heads.instanceMatrix.needsUpdate = true
      }
      place(0)
      lm.add(bodies, heads)
      anims.push(place)
    }
  }

  // Sparkles drifting up around the centre (a little life in the air)
  const SP = 120
  const spPos = new Float32Array(SP * 3)
  for (let i = 0; i < SP; i++) { spPos[i * 3] = rr(-70, 70); spPos[i * 3 + 1] = rr(-10, 40); spPos[i * 3 + 2] = rr(-70, 55) }
  const spGeo = keep(new THREE.BufferGeometry())
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3))
  scene.add(new THREE.Points(spGeo, keep(new THREE.PointsMaterial({ map: sparkTex, size: 1.1, transparent: true, opacity: 0.65, depthWrite: false, color: 0xfff3c4 }))))

  // ════════════════════════════════════════════════════════════════════════
  // Camera: orbit, zoom, fly-to
  // ════════════════════════════════════════════════════════════════════════
  // Overview framing. The 7 islands spread about ±63 units around (0, -4) on the ground,
  // so the camera aims there; checked for desktop (wide), tablet and phone (tall, fitK 1.45)
  // at every idle-orbit angle: everything stays inside the old approved framing.
  const OVERVIEW = { tgt: new THREE.Vector3(0, 4, -4), radius: 160, pitch: 0.5 }
  const cam = { yaw: 0, pitch: 0.62, radius: 170, tgt: OVERVIEW.tgt.clone() } // starts high, then glides in
  const goal = { yaw: 0, pitch: OVERVIEW.pitch, radius: OVERVIEW.radius, tgt: OVERVIEW.tgt.clone() }
  let focused: DistrictKey | null = null
  let lastInput = 0

  function focus(key: DistrictKey | null) {
    focused = key
    lastInput = performance.now()
    if (!key) { goal.tgt.copy(OVERVIEW.tgt); goal.radius = OVERVIEW.radius; goal.pitch = OVERVIEW.pitch; return }
    const p = SITES[key].pos
    goal.tgt.set(p.x, p.y + (key === 'dashboard' ? 12 : 9), p.z)
    goal.radius = key === 'dashboard' ? 70 : 56
    goal.pitch = 0.42
    {
      let y = SITES[key].view
      while (y - cam.yaw > Math.PI) y -= Math.PI * 2
      while (y - cam.yaw < -Math.PI) y += Math.PI * 2
      goal.yaw = y
    }
    if (opts.reducedMotion) { cam.yaw = goal.yaw; cam.pitch = goal.pitch; cam.radius = goal.radius; cam.tgt.copy(goal.tgt) }
  }

  const pointers = new Map<number, { x: number; y: number }>()
  let downAt = { x: 0, y: 0 }, moved = 0, pinch = 0
  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    downAt = { x: e.clientX, y: e.clientY }; moved = 0
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) }
    lastInput = performance.now()
  }
  const onMove = (e: PointerEvent) => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    moved = Math.max(moved, Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y))
    if (pointers.size === 1) {
      goal.yaw -= dx * 0.005
      goal.pitch = THREE.MathUtils.clamp(goal.pitch + dy * 0.004, 0.12, 1.2)
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch) goal.radius = THREE.MathUtils.clamp(goal.radius * (pinch / d), 25, 210)
      pinch = d
    }
    lastInput = performance.now()
  }
  const raycaster = new THREE.Raycaster()
  const onUp = (e: PointerEvent) => {
    const wasTap = pointers.size === 1 && moved < 6
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinch = 0
    if (!wasTap) return
    const rect = canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.intersectObjects(pickables, false)[0]
    const key = (hit?.object.userData.key as DistrictKey | undefined) ?? null
    if (key) opts.onPick(key)
  }
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    goal.radius = THREE.MathUtils.clamp(goal.radius * (1 + Math.sign(e.deltaY) * 0.1), 25, 210)
    lastInput = performance.now()
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('wheel', onWheel, { passive: false })

  function placeCamera(dt: number) {
    const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 2.6)
    cam.yaw += (goal.yaw - cam.yaw) * k
    cam.pitch += (goal.pitch - cam.pitch) * k
    cam.radius += (goal.radius - cam.radius) * k
    cam.tgt.lerp(goal.tgt, k)
    const c = Math.cos(cam.pitch), R = cam.radius * fitK
    camera.position.set(
      cam.tgt.x + R * c * Math.sin(cam.yaw),
      cam.tgt.y + R * Math.sin(cam.pitch),
      cam.tgt.z + R * c * Math.cos(cam.yaw),
    )
    camera.lookAt(cam.tgt)
  }

  // ── Floating name tags: HTML elements pinned to 3D points every frame
  const anchors = DISTRICTS.map((key) => ({ key, p: SITES[key].pos.clone().setY(SITES[key].pos.y + SITES[key].label) }))
  const v3 = new THREE.Vector3()
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    for (const a of anchors) {
      const el = opts.labels[a.key]
      if (!el) continue
      v3.copy(a.p).project(camera)
      if (v3.z > 1 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2) { el.style.visibility = 'hidden'; continue }
      el.style.visibility = 'visible'
      el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -100%)`
      el.classList.toggle('dim', !!focused && focused !== a.key)
    }
  }

  // ── Size (narrow screens pull the camera back so all islands fit)
  let fitK = 1
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = camera.aspect < 0.8 ? 62 : camera.aspect < 1.3 ? 52 : 45
    fitK = camera.aspect < 0.8 ? 1.45 : camera.aspect < 1.3 ? 1.15 : 1
    // Keep the islands clear of the detail panel: on wide screens the panel sits on
    // the right, so the world shifts left; on phones it sits at the bottom, so the
    // world shifts up.
    if (w > 900) camera.setViewOffset(w, h, Math.min(150, w * 0.1), 0, w, h)
    else camera.setViewOffset(w, h, 0, h * 0.1, w, h)
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(() => { resize(); if (!running) frame(0) })
  ro.observe(canvas)
  resize()

  // ── Animate (only while visible)
  const clock = new THREE.Clock()
  let t = 0, raf = 0, running = false, onScreen = true
  function frame(dt: number) {
    t += dt
    time.value = t
    if (!opts.reducedMotion) {
      for (const a of anims) a(t, dt)
      for (const c of clouds) { c.s.position.x += dt * c.speed; if (c.s.position.x > 260) c.s.position.x = -260 }
      const sp = spGeo.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < SP; i++) { let y = sp.getY(i) + dt * 0.8; if (y > 40) y = -10; sp.setY(i, y) }
      sp.needsUpdate = true
      if (!focused && performance.now() - lastInput > 4000) goal.yaw += dt * 0.035 // gentle idle orbit
    } else {
      for (const a of anims) a(3, 0) // settle animated things (bars grown etc.) once
    }
    placeCamera(dt || 0.016)
    renderer.render(scene, camera)
    placeLabels()
  }
  function loop() { raf = requestAnimationFrame(loop); frame(Math.min(clock.getDelta(), 0.05)) }
  function setRunning(on: boolean) {
    if (on && !running) { running = true; clock.getDelta(); loop() }
    if (!on && running) { running = false; cancelAnimationFrame(raf) }
  }
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; setRunning(onScreen && !document.hidden) })
  io.observe(canvas)
  const onVis = () => setRunning(onScreen && !document.hidden)
  document.addEventListener('visibilitychange', onVis)

  frame(0.016)
  opts.onReady?.()
  setRunning(true)

  return {
    focus,
    stop() {
      setRunning(false)
      io.disconnect(); ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('wheel', onWheel)
      for (const d of disposables) d.dispose()
      renderer.dispose()
    },
  }
}
