// The Dashboard's 3D "highlands" world: a stone arch, a floating island with a big
// tree, waterfalls, mist, drifting clouds and a grassy path. Everything is built
// from code (no downloaded models or images), so it loads fast and works offline.
//
// startWorld() mounts into a canvas and returns a stop() that frees the GPU memory.
import * as THREE from 'three'

type Opts = { reducedMotion: boolean; onReady?: () => void }

// ── Small helpers ────────────────────────────────────────────────────────────
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeNoise(seed: number) {
  const rnd = mulberry32(seed)
  const perm = new Uint8Array(512)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const vals = Float32Array.from({ length: 256 }, () => rnd() * 2 - 1)
  const fade = (t: number) => t * t * (3 - 2 * t)
  const at = (x: number, y: number) => vals[perm[(x & 255) + perm[y & 255]]]
  const n2 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const xf = x - xi, yf = y - yi
    const u = fade(xf), v = fade(yf)
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  const fbm = (x: number, y: number, oct = 4) => {
    let s = 0, amp = 0.5, f = 1
    for (let i = 0; i < oct; i++) { s += amp * n2(x * f, y * f); f *= 2; amp *= 0.5 }
    return s
  }
  return { n2, fbm }
}

const noise = makeNoise(7)
const rand = mulberry32(42)
const rr = (a: number, b: number) => a + rand() * (b - a)

/** Push each vertex outward (from `center`) by a noise amount: turns smooth shapes into rock. */
function roughen(geo: THREE.BufferGeometry, amp: number, freq: number, center = new THREE.Vector3()) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3(), dir = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    dir.copy(v).sub(center)
    const len = dir.length() || 1
    dir.divideScalar(len)
    const n = noise.fbm(v.x * freq + v.z * 0.7 * freq + 11, v.y * freq + v.z * 0.3 * freq, 3)
    v.addScaledVector(dir, n * amp)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

/** Paint per-vertex colours by a function of the vertex position. */
function paint(geo: THREE.BufferGeometry, fn: (x: number, y: number, z: number, c: THREE.Color) => void) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    fn(pos.getX(i), pos.getY(i), pos.getZ(i), c)
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

function softDot(size = 64, inner = 'rgba(255,255,255,1)') {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const g = cv.getContext('2d')!
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grd.addColorStop(0, inner)
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function cloudTexture() {
  const w = 256, h = 128
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const g = cv.getContext('2d')!
  const r = mulberry32(3)
  for (let i = 0; i < 22; i++) {
    const x = w * (0.18 + r() * 0.64), y = h * (0.42 + r() * 0.28), rad = 18 + r() * 34
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, 'rgba(255,255,255,0.85)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill()
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ── The terrain shape (shared by the ground mesh and everything placed on it) ─
const pathX = (z: number) => Math.sin(z * 0.07) * 2.6 + Math.sin(z * 0.023) * 1.5
function groundHeight(x: number, z: number) {
  const base = noise.fbm(x * 0.035, z * 0.035, 4) * 4.5
  const sides = THREE.MathUtils.smoothstep(Math.abs(x), 14, 46) * 16
  const back = THREE.MathUtils.smoothstep(-z, 55, 90) * 10
  const path = z > -30 ? -1.1 * Math.exp(-((x - pathX(z)) ** 2) / 3.5) : 0
  return base + sides + back + path
}

export function startWorld(canvas: HTMLCanvasElement, opts: Opts): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xc9dcec, 95, 340)

  const camera = new THREE.PerspectiveCamera(42, 2, 0.1, 600)
  const target = new THREE.Vector3(0, 19, -32)

  const time = { value: 0 }
  const disposables: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x }

  // ── Sky dome: warm haze at the horizon, soft blue overhead, a glow toward the sun
  const sunDir = new THREE.Vector3(0.45, 0.55, -0.7).normalize()
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(500, 32, 16)),
    keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSun: { value: sunDir } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uSun; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y*3.4, 0.0, 1.0);
          vec3 horizon = vec3(0.94,0.91,0.84);
          vec3 zenith  = vec3(0.27,0.53,0.86);
          vec3 col = mix(horizon, zenith, pow(h, 0.7));
          float s = max(dot(normalize(vDir), uSun), 0.0);
          col += vec3(1.0,0.86,0.6) * pow(s, 18.0) * 0.55 + vec3(1.0,0.95,0.85) * pow(s, 400.0) * 0.8;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })),
  )
  scene.add(sky)

  // ── Light
  scene.add(new THREE.HemisphereLight(0xd9e8f6, 0x5f7040, 1.0))
  const sun = new THREE.DirectionalLight(0xffe3b3, 3.1)
  sun.position.copy(sunDir).multiplyScalar(100)
  scene.add(sun)

  const flat = (opts2: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, ...opts2 }))

  // ── Ground
  {
    const geo = keep(new THREE.PlaneGeometry(320, 260, 140, 120))
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, 0, -60)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)))
    geo.computeVertexNormals()
    const grassA = new THREE.Color(0x6c9a3c), grassB = new THREE.Color(0xa6c45c), dirt = new THREE.Color(0x9b7b55), rock = new THREE.Color(0x8a8578)
    paint(geo, (x, y, z, c) => {
      const n = noise.fbm(x * 0.12, z * 0.12, 2) * 0.5 + 0.5
      c.copy(grassA).lerp(grassB, n)
      const d = Math.abs(x - pathX(z))
      if (z > -30 && d < 1.7) c.lerp(dirt, THREE.MathUtils.smoothstep(1.7 - d, 0, 0.9))
      if (y > 9) c.lerp(rock, THREE.MathUtils.smoothstep(y, 9, 16))
    })
    scene.add(new THREE.Mesh(geo, flat()))
  }

  const stone = (x: number, y: number, z: number, c: THREE.Color) => {
    const n = noise.fbm(x * 0.2 + 3, y * 0.2 + z * 0.1, 2) * 0.5 + 0.5
    c.setRGB(0.72 + n * 0.16, 0.63 + n * 0.14, 0.52 + n * 0.12)
    if (n > 0.72) c.lerp(new THREE.Color(0x6f8f45), 0.6) // moss
  }

  // ── The great stone arch
  {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-34, 2, -58), new THREE.Vector3(-30, 24, -60), new THREE.Vector3(-16, 41, -62),
      new THREE.Vector3(3, 46, -63), new THREE.Vector3(20, 40, -61), new THREE.Vector3(31, 22, -59), new THREE.Vector3(34, 2, -57),
    ])
    const geo = keep(new THREE.TubeGeometry(curve, 150, 6.2, 14, false))
    roughen(geo, 4.6, 0.12)
    roughen(geo, 1.6, 0.45)
    paint(geo, stone)
    scene.add(new THREE.Mesh(geo, flat()))
    // Rocky feet where the arch meets the ground
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const g = keep(new THREE.DodecahedronGeometry(rr(6, 11), 1))
        roughen(g, 2.5, 0.12)
        paint(g, stone)
        const m = new THREE.Mesh(g, flat())
        m.position.set(sx * rr(30, 44), rr(0, 8), rr(-66, -50))
        m.scale.set(1, rr(1.2, 2.2), 1)
        scene.add(m)
      }
    }
  }

  // ── Far mountains (fog turns them blue)
  for (let i = 0; i < 14; i++) {
    const h = rr(45, 90)
    const g = keep(new THREE.ConeGeometry(rr(22, 40), h, 8, 4))
    roughen(g, 5, 0.05)
    paint(g, (x, y, z, c) => c.setRGB(0.55, 0.6, 0.62).lerp(new THREE.Color(0xf2f2ef), THREE.MathUtils.smoothstep(y, h * 0.25, h * 0.5)))
    const m = new THREE.Mesh(g, flat())
    m.position.set(rr(-220, 220), h / 2 - 6, rr(-200, -150))
    scene.add(m)
  }

  // ── The floating island, its tree, roots and waterfalls
  const island = new THREE.Group()
  island.position.set(0, 17, -30)
  scene.add(island)
  {
    const under = keep(new THREE.ConeGeometry(8.4, 12, 14, 8))
    under.rotateX(Math.PI)
    under.translate(0, -6, 0)
    roughen(under, 3.4, 0.28, new THREE.Vector3(0, -3, 0))
    roughen(under, 1.1, 0.8, new THREE.Vector3(0, -3, 0))
    paint(under, stone)
    island.add(new THREE.Mesh(under, flat()))

    const top = keep(new THREE.CylinderGeometry(7.8, 7.4, 1.4, 14, 1))
    roughen(top, 0.9, 0.3)
    paint(top, (x, y, z, c) => c.set(y > 0.2 ? 0x77a33f : 0x6e5a40).lerp(new THREE.Color(0x9cc154), noise.n2(x * 0.5, z * 0.5) * 0.5 + 0.3))
    island.add(new THREE.Mesh(top, flat()))

    // Tree: bent trunk, a few branches, clumps of leaves
    const bark = flat()
    const trunk = keep(new THREE.CylinderGeometry(0.55, 1.35, 8, 9, 6))
    trunk.translate(0, 4, 0)
    {
      const p = trunk.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y / 8) * Math.PI) * 0.9) }
      trunk.computeVertexNormals()
    }
    paint(trunk, (x, y, z, c) => c.setRGB(0.36, 0.27, 0.19).multiplyScalar(0.85 + noise.n2(y * 2, x * 3) * 0.2))
    const tree = new THREE.Group()
    tree.position.set(-0.8, 0.6, 0.5)
    tree.add(new THREE.Mesh(trunk, bark))
    const branchGeo = keep(new THREE.CylinderGeometry(0.16, 0.42, 4.2, 6))
    branchGeo.translate(0, 2.1, 0)
    paint(branchGeo, (x, y, z, c) => c.setRGB(0.34, 0.26, 0.18))
    const leaves = [new THREE.Color(0x5b8f30), new THREE.Color(0x77a93c), new THREE.Color(0x98c24c)]
    for (let b = 0; b < 5; b++) {
      const br = new THREE.Mesh(branchGeo, bark)
      const a = (b / 5) * Math.PI * 2 + 0.4
      br.position.set(0.9, 6.6, 0)
      br.rotation.set(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95)
      tree.add(br)
    }
    for (let k = 0; k < 24; k++) {
      const g = keep(new THREE.IcosahedronGeometry(rr(2.0, 3.4), 1))
      roughen(g, 0.5, 0.8)
      const base = leaves[k % 3].clone()
      paint(g, (x, y, z, c) => c.copy(base).multiplyScalar(0.8 + (y > 0 ? 0.3 : 0)))
      const m = new THREE.Mesh(g, flat())
      const a = rand() * Math.PI * 2, r = rr(0.5, 6.4)
      m.position.set(0.9 + Math.cos(a) * r, rr(8.8, 11.6) - r * 0.2, Math.sin(a) * r)
      m.scale.y = 0.62
      tree.add(m)
    }
    island.add(tree)

    // Hanging roots and vines
    const rootMat = flat()
    for (let k = 0; k < 11; k++) {
      const len = rr(1.5, 5)
      const g = keep(new THREE.CylinderGeometry(0.03, 0.08, len, 4))
      g.translate(0, -len / 2, 0)
      paint(g, (x, y, z, c) => c.set(k % 3 ? 0x6b8f3a : 0x5a4630))
      const m = new THREE.Mesh(g, rootMat)
      const a = rand() * Math.PI * 2, r = rr(5.2, 7.2)
      m.position.set(Math.cos(a) * r, -0.6, Math.sin(a) * r)
      m.rotation.z = rr(-0.15, 0.15)
      island.add(m)
    }
  }

  // Waterfalls: scrolling streaks in a shader, fading out at top and bottom
  const fallMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: time },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h(float n){ return fract(sin(n*127.1)*43758.5453); }
      void main(){
        float lane = floor(vUv.x*22.0);
        float sp = 0.5 + h(lane)*0.7;
        float f = fract(vUv.y*2.5 + uTime*sp + h(lane+3.0)*7.0);
        float s = smoothstep(0.0,0.45,f) * smoothstep(1.0,0.55,f);
        float edge = smoothstep(0.0,0.3,vUv.x) * smoothstep(1.0,0.7,vUv.x);
        float fade = smoothstep(1.0,0.93,vUv.y) * smoothstep(0.0,0.35,vUv.y);
        float a = (0.32 + 0.5*s) * edge * fade;
        gl_FragColor = vec4(mix(vec3(0.8,0.9,0.97), vec3(1.0), s), a);
      }`,
  }))
  const falls: { x: number; y: number; z: number; h: number; w: number }[] = [
    { x: 5.8, y: 17.4, z: -27, h: 19, w: 1.4 },
    { x: -6.4, y: 17.2, z: -31, h: 18, w: 1.0 },
    { x: -26, y: 30, z: -56, h: 30, w: 2.2 },
    { x: 27, y: 26, z: -55, h: 26, w: 1.6 },
  ]
  for (const f of falls) {
    const g = keep(new THREE.PlaneGeometry(f.w, f.h, 1, 1))
    g.translate(0, -f.h / 2, 0)
    const m = new THREE.Mesh(g, fallMat)
    m.position.set(f.x, f.y, f.z)
    m.lookAt(0, f.y - f.h / 2, 40)
    scene.add(m)
  }

  // Mist rising at the waterfall feet
  const mistTex = keep(softDot(64))
  const MIST = 160
  const mistPos = new Float32Array(MIST * 3)
  const mistSeed = new Float32Array(MIST)
  for (let i = 0; i < MIST; i++) {
    const f = falls[i % falls.length]
    mistPos[i * 3] = f.x + rr(-2.5, 2.5)
    mistPos[i * 3 + 1] = f.y - f.h + rr(0, 4)
    mistPos[i * 3 + 2] = f.z + rr(-2, 2)
    mistSeed[i] = rand()
  }
  const mistGeo = keep(new THREE.BufferGeometry())
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3))
  const mist = new THREE.Points(mistGeo, keep(new THREE.PointsMaterial({ map: mistTex, size: 4.5, transparent: true, opacity: 0.35, depthWrite: false, color: 0xffffff })))
  scene.add(mist)

  // Small floating rocks with grassy caps
  const floaters: { m: THREE.Group; y: number; s: number }[] = []
  for (let k = 0; k < 6; k++) {
    const grp = new THREE.Group()
    const r = rr(1.0, 2.6)
    const g = keep(new THREE.DodecahedronGeometry(r, 1))
    g.scale(1, 1.3, 1)
    g.translate(0, -r * 0.9, 0)
    roughen(g, r * 0.45, 0.9, new THREE.Vector3(0, -r * 0.9, 0))
    paint(g, stone)
    grp.add(new THREE.Mesh(g, flat()))
    const cap = keep(new THREE.CylinderGeometry(r * 1.05, r, r * 0.3, 7))
    paint(cap, (x, y, z, c) => c.set(0x7aa641))
    grp.add(new THREE.Mesh(cap, flat()))
    const side = k % 2 ? 1 : -1
    grp.position.set(side * rr(9, 26), rr(10, 30), rr(-48, -14))
    scene.add(grp)
    floaters.push({ m: grp, y: grp.position.y, s: rand() * 10 })
  }

  // Clouds drifting behind the arch
  const cloudTex = keep(cloudTexture())
  const clouds: THREE.Sprite[] = []
  for (let k = 0; k < 16; k++) {
    const mat = keep(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: rr(0.55, 0.9), depthWrite: false }))
    const s = new THREE.Sprite(mat)
    const sc = rr(28, 60)
    s.scale.set(sc, sc * 0.5, 1)
    s.position.set(rr(-180, 180), rr(28, 70), rr(-150, -75))
    scene.add(s)
    clouds.push(s)
  }

  // Foreground grass that sways, plus a scatter of wildflowers
  {
    const COUNT = 2600
    const blade = keep(new THREE.ConeGeometry(0.09, 1, 3))
    blade.translate(0, 0.5, 0)
    const mat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }))
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = time
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float ph = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.3;
           transformed.x += sin(uTime * 1.7 + ph) * 0.14 * position.y;
           transformed.z += cos(uTime * 1.3 + ph) * 0.06 * position.y;
         #endif`,
      )
    }
    const grass = new THREE.InstancedMesh(blade, mat, COUNT)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3()
    const c = new THREE.Color()
    let placed = 0
    while (placed < COUNT) {
      const z = rr(-26, 21), x = rr(-26, 26)
      if (Math.abs(x - pathX(z)) < 1.4) continue
      const h = rr(0.6, 1.6) * (1 - Math.max(0, -z) / 60)
      p.set(x, groundHeight(x, z) - 0.05, z)
      e.set(rr(-0.25, 0.25), rand() * Math.PI, rr(-0.25, 0.25))
      q.setFromEuler(e)
      s.set(1, h, 1)
      grass.setMatrixAt(placed, m4.compose(p, q, s))
      grass.setColorAt(placed, c.setHSL(0.24 + rr(-0.03, 0.03), 0.55, rr(0.4, 0.56)))
      placed++
    }
    scene.add(grass)

    const FL = 380
    const petal = keep(new THREE.IcosahedronGeometry(0.13, 0))
    const flowers = new THREE.InstancedMesh(petal, keep(new THREE.MeshStandardMaterial({ roughness: 0.8 })), FL)
    const palette = [0xf2b8d0, 0xf5d36b, 0xffffff, 0xd98fd0, 0xf7a46b]
    for (let i = 0; i < FL; i++) {
      const z = rr(-22, 20), x = rr(-22, 22)
      p.set(x, groundHeight(x, z) + rr(0.25, 0.7), z)
      flowers.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z))
      flowers.setColorAt(i, c.set(palette[i % palette.length]))
    }
    scene.add(flowers)
  }

  // ── Camera: a slow drift, plus drag/swipe to look around (eases back afterwards)
  const basePos = new THREE.Vector3(0, groundHeight(0, 24) + 3.4, 24)
  const offset = new THREE.Vector3()
  let userYaw = 0, userPitch = 0, dragging = false, lastX = 0, lastY = 0, lastTouch = 0

  const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture?.(e.pointerId); lastTouch = performance.now() }
  const onMove = (e: PointerEvent) => {
    if (!dragging) return
    userYaw = THREE.MathUtils.clamp(userYaw - (e.clientX - lastX) * 0.003, -0.32, 0.32)
    userPitch = THREE.MathUtils.clamp(userPitch + (e.clientY - lastY) * 0.002, -0.08, 0.14)
    lastX = e.clientX; lastY = e.clientY; lastTouch = performance.now()
    if (opts.reducedMotion) renderOnce()
  }
  const onUp = () => { dragging = false; lastTouch = performance.now() }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)

  function placeCamera(t: number) {
    const drift = opts.reducedMotion ? 0 : 1
    const yaw = Math.sin(t * 0.045) * 0.16 * drift + userYaw
    const pitch = Math.sin(t * 0.031) * 0.025 * drift + userPitch
    offset.copy(basePos).sub(target)
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    const r = offset.length()
    offset.y += pitch * r
    offset.multiplyScalar(1 + Math.sin(t * 0.06) * 0.03 * drift)
    camera.position.copy(target).add(offset)
    // Never let the camera sink into the hills when looking around.
    const floor = groundHeight(camera.position.x, camera.position.z) + 3
    if (camera.position.y < floor) camera.position.y = floor
    camera.lookAt(target)
  }

  // ── Size
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Wide banners get a narrower lens so the island stays the hero.
    camera.fov = camera.aspect > 2.6 ? 40 : camera.aspect > 1.6 ? 48 : 58
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(() => { resize(); if (!running) renderOnce() })
  ro.observe(canvas)
  resize()

  // ── Animate (only while visible on screen and the browser tab is open)
  const clock = new THREE.Clock()
  let t = 0, raf = 0, running = false, onScreen = true

  function update(dt: number) {
    t += dt
    time.value = t
    if (!dragging && performance.now() - lastTouch > 1800) { userYaw *= 0.985; userPitch *= 0.985 }
    island.position.y = 17 + Math.sin(t * 0.5) * 0.35
    for (const f of floaters) f.m.position.y = f.y + Math.sin(t * 0.6 + f.s) * 0.6
    for (const c of clouds) { c.position.x += dt * 1.2; if (c.position.x > 200) c.position.x = -200 }
    const mp = mistGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < MIST; i++) {
      const f = falls[i % falls.length]
      let y = mp.getY(i) + dt * (0.6 + mistSeed[i] * 0.8)
      if (y > f.y - f.h + 7) y = f.y - f.h
      mp.setY(i, y)
    }
    mp.needsUpdate = true
    placeCamera(t)
  }
  function renderOnce() { placeCamera(t); renderer.render(scene, camera) }
  function loop() {
    raf = requestAnimationFrame(loop)
    update(Math.min(clock.getDelta(), 0.05))
    renderer.render(scene, camera)
  }
  function setRunning(on: boolean) {
    if (opts.reducedMotion) on = false
    if (on && !running) { running = true; clock.getDelta(); loop() }
    if (!on && running) { running = false; cancelAnimationFrame(raf) }
  }
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; setRunning(onScreen && !document.hidden) })
  io.observe(canvas)
  const onVis = () => setRunning(onScreen && !document.hidden)
  document.addEventListener('visibilitychange', onVis)

  update(0.016)
  renderOnce()
  opts.onReady?.()
  setRunning(true)

  return () => {
    setRunning(false)
    io.disconnect(); ro.disconnect()
    document.removeEventListener('visibilitychange', onVis)
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onUp)
    for (const d of disposables) d.dispose()
    renderer.dispose()
  }
}
