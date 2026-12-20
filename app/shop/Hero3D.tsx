'use client'

// The live 3D scene behind the shop hero: a gold arch, floating gold coins, glass cubes with gold
// edges, a few red gems and gold dust. It leans toward the mouse or finger, pauses when off screen,
// holds still for people who ask for less motion, and simply stays hidden if WebGL is missing
// (the CSS glow behind it is the fallback).
import { useEffect, useRef } from 'react'

export function Hero3D() {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = box.current
    if (!host) return
    let stop = () => {}
    let dead = false

    ;(async () => {
      const THREE = await import('three')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      if (dead) return

      let renderer: import('three').WebGLRenderer
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
      } catch {
        return
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      renderer.outputColorSpace = THREE.SRGBColorSpace
      host.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = env

      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
      camera.position.set(0, 0.4, 11)

      // Lights: warm gold key, deep red rim from behind, soft fill.
      scene.add(new THREE.AmbientLight(0xffffff, 0.25))
      const key = new THREE.DirectionalLight(0xffdd99, 2.4)
      key.position.set(4, 6, 6)
      scene.add(key)
      const rim = new THREE.PointLight(0xff2238, 60, 30, 1.6)
      rim.position.set(-4, 1, -4)
      scene.add(rim)
      const glow = new THREE.PointLight(0xe3c46b, 30, 20, 1.6)
      glow.position.set(2, -2, 3)
      scene.add(glow)

      const gold = new THREE.MeshStandardMaterial({ color: 0xe3c46b, metalness: 1, roughness: 0.22, envMapIntensity: 1.2 })
      const coinGold = new THREE.MeshStandardMaterial({ color: 0xd9b452, metalness: 1, roughness: 0.38, envMapIntensity: 0.9 })
      const goldDark = new THREE.MeshStandardMaterial({ color: 0xc9a646, metalness: 1, roughness: 0.32 })
      const glass = new THREE.MeshPhysicalMaterial({
        color: 0x2a1a12, metalness: 0.1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05,
        transparent: true, opacity: 0.5, envMapIntensity: 1.6,
      })
      const ruby = new THREE.MeshStandardMaterial({ color: 0xa50016, metalness: 0.6, roughness: 0.18, emissive: 0x3a0008, envMapIntensity: 1.4 })
      const edge = new THREE.LineBasicMaterial({ color: 0xe3c46b, transparent: true, opacity: 0.9 })

      const world = new THREE.Group()
      scene.add(world)

      // The arch: a thick gold half ring with a thin glass ring inside it.
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.26, 40, 160, Math.PI), gold)
      arch.position.set(0.2, -1.5, -1.2)
      arch.rotation.y = -0.35
      world.add(arch)
      const archIn = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.09, 24, 140, Math.PI), glass)
      archIn.position.copy(arch.position)
      archIn.rotation.y = arch.rotation.y
      world.add(archIn)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 0.16, 80), goldDark)
      base.position.set(0.2, -1.62, -1.2)
      base.scale.set(1, 1, 0.42)
      world.add(base)

      type Floater = { o: import('three').Object3D; y: number; sp: number; ph: number; rx: number; ry: number }
      const floaters: Floater[] = []
      const add = (o: import('three').Object3D, x: number, y: number, z: number, sp = 1) => {
        o.position.set(x, y, z)
        world.add(o)
        floaters.push({ o, y, sp, ph: Math.random() * Math.PI * 2, rx: (Math.random() - 0.5) * 0.6, ry: (Math.random() - 0.5) * 0.8 })
      }

      // Gold coins with a raised rim.
      const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.07, 56)
      const rimGeo = new THREE.TorusGeometry(0.42, 0.035, 12, 56)
      const coin = () => {
        const g = new THREE.Group()
        g.add(new THREE.Mesh(coinGeo, coinGold))
        const r1 = new THREE.Mesh(rimGeo, goldDark); r1.rotation.x = Math.PI / 2; r1.position.y = 0.035; g.add(r1)
        const r2 = r1.clone(); r2.position.y = -0.035; g.add(r2)
        g.rotation.set(Math.PI / 2 - 0.4, 0, 0.3)
        return g
      }
      ;[[-1.1, 2.0, 0.2], [2.9, 1.9, -0.6], [3.2, -0.5, 0.8], [-0.7, -1.0, 1.2], [1.2, 2.6, -1.6], [-1.7, 0.6, -1.8], [0.9, 0.9, 1.7]]
        .forEach(([x, y, z], i) => add(coin(), x, y, z, 0.8 + (i % 3) * 0.25))

      // Glass cubes with gold edges.
      const cube = (s: number) => {
        const g = new THREE.Group()
        const geo = new THREE.BoxGeometry(s, s, s)
        g.add(new THREE.Mesh(geo, glass))
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge))
        g.rotation.set(Math.random() * 2, Math.random() * 2, 0)
        return g
      }
      ;[[-0.3, 2.6, -0.8, 0.7], [2.2, 0.7, 0.2, 0.95], [-1.4, -1.4, 0.2, 0.55], [0.6, 3.1, -2.4, 0.55], [3.6, 2.9, -2.2, 0.5]]
        .forEach(([x, y, z, s], i) => add(cube(s), x, y, z, 0.6 + i * 0.12))

      // Red gems.
      const gemGeo = new THREE.OctahedronGeometry(0.34, 0)
      ;[[0.5, 1.5, 1.2], [1.8, -1.1, 1.6], [-0.8, 3.0, -2.2]].forEach(([x, y, z], i) => {
        const m = new THREE.Mesh(gemGeo, ruby)
        m.scale.y = 1.4
        add(m, x, y, z, 1.1 + i * 0.2)
      })

      // Gold dust.
      const small = window.innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4
      const N = small ? 220 : 520
      const pos = new Float32Array(N * 3)
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 16
        pos[i * 3 + 1] = (Math.random() - 0.5) * 9
        pos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1
      }
      const dustGeo = new THREE.BufferGeometry()
      dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
        color: 0xf3d98a, size: 0.035, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
      }))
      scene.add(dust)

      // Size and placement: to the right on wide screens, centred and smaller on phones.
      const fit = () => {
        const w = host.clientWidth, h = host.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        const wide = w >= 900
        world.position.set(wide ? Math.min(4.4, 2.6 + (w - 900) / 320) : 0.2, wide ? -0.1 : (h / w > 1.2 ? 3.4 : 1.6), 0)
        world.scale.setScalar(wide ? 0.8 : Math.max(0.5, Math.min(0.75, w / 900)))
      }
      fit()
      const ro = new ResizeObserver(fit)
      ro.observe(host)

      // Lean toward the pointer.
      const aim = { x: 0, y: 0 }, now = { x: 0, y: 0 }
      const onMove = (e: PointerEvent) => {
        const r = host.getBoundingClientRect()
        aim.x = ((e.clientX - r.left) / r.width - 0.5) * 2
        aim.y = ((e.clientY - r.top) / r.height - 0.5) * 2
      }
      window.addEventListener('pointermove', onMove, { passive: true })

      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const clock = new THREE.Clock()
      let raf = 0, onScreen = true, shown = false
      const frame = () => {
        const t = clock.getElapsedTime()
        now.x += (aim.x - now.x) * 0.05
        now.y += (aim.y - now.y) * 0.05
        world.rotation.y = now.x * 0.22 + Math.sin(t * 0.15) * 0.08
        world.rotation.x = now.y * 0.1
        for (const f of floaters) {
          f.o.position.y = f.y + Math.sin(t * 0.7 * f.sp + f.ph) * 0.18
          f.o.rotation.x += f.rx * 0.01
          f.o.rotation.y += f.ry * 0.012
        }
        dust.rotation.y = t * 0.02
        rim.intensity = 55 + Math.sin(t * 0.8) * 10
        renderer.render(scene, camera)
        if (!shown) { shown = true; host.classList.add('on') }
      }
      const loop = () => { frame(); raf = requestAnimationFrame(loop) }
      const play = () => { if (!raf && onScreen && !document.hidden && !still) raf = requestAnimationFrame(loop) }
      const pause = () => { cancelAnimationFrame(raf); raf = 0 }
      const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) play(); else pause() })
      io.observe(host)
      const onVis = () => (document.hidden ? pause() : play())
      document.addEventListener('visibilitychange', onVis)
      if (still) frame(); else play()

      stop = () => {
        pause()
        io.disconnect()
        ro.disconnect()
        window.removeEventListener('pointermove', onMove)
        document.removeEventListener('visibilitychange', onVis)
        scene.traverse(o => {
          const m = o as import('three').Mesh
          m.geometry?.dispose?.()
        })
        ;[gold, coinGold, goldDark, glass, ruby, edge].forEach(m => m.dispose())
        env.dispose()
        pmrem.dispose()
        renderer.dispose()
        renderer.domElement.remove()
      }
    })()

    return () => { dead = true; stop() }
  }, [])

  return <div ref={box} className="s-hero3d" aria-hidden="true" />
}

/** Moves a soft gold light under the pointer on any `.s-glow` card. */
export function GlowTracker() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('.s-glow') as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])
  return null
}
