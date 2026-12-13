// Small shared building blocks for the code-made 3D worlds (no downloaded models).
import * as THREE from 'three'

export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeNoise(seed: number) {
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

export const noise = makeNoise(11)

/** Push each vertex outward from `center` by a noise amount: smooth shapes become rock. */
export function roughen(geo: THREE.BufferGeometry, amp: number, freq: number, center = new THREE.Vector3(), seed = 11) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3(), dir = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    dir.copy(v).sub(center)
    const len = dir.length() || 1
    dir.divideScalar(len)
    const n = noise.fbm(v.x * freq + v.z * 0.7 * freq + seed, v.y * freq + v.z * 0.3 * freq, 3)
    v.addScaledVector(dir, n * amp)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

/** Paint per-vertex colours by a function of the vertex position. */
export function paint(geo: THREE.BufferGeometry, fn: (x: number, y: number, z: number, c: THREE.Color) => void) {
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

export function softDot(size = 64) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const g = cv.getContext('2d')!
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function cloudTexture(seed = 3) {
  const w = 256, h = 128
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const g = cv.getContext('2d')!
  const r = mulberry32(seed)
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
