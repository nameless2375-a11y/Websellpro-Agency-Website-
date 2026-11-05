'use client'

/**
 * Shared building blocks for every WebGL scene on the site.
 *
 * Rules that keep the scenes cheap (see docs/3D-PERFORMANCE-REPORT.md):
 *  - every Canvas uses frameloop="demand"; nothing renders while the scene is at rest
 *  - motion is damped toward a target and calls invalidate() only until it settles
 *  - textures are GPU-sized copies in /public/3d (1024w desktop tier, 512w lite tier)
 *  - no external HDRI, fonts or models: the only assets are our own approved captures
 */

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeElements } from '@react-three/fiber'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export const GLOW = '#4fd8a0'
export const VOID = '#0a0f0d'

export type Vec3 = [number, number, number]

/** True on phone-class devices: cheaper materials (Lambert instead of PBR) and no environment map. */
export const LiteContext = createContext(false)
export const useLite = () => useContext(LiteContext)

/** What a scene is told about the visitor's device (see useSceneMode). */
export type Quality = { lite: boolean; reduced: boolean }

/* ------------------------------------------------------------------ textures */

const cache = new Map<string, Promise<THREE.Texture>>()

function loadTexture(url: string): Promise<THREE.Texture> {
  let hit = cache.get(url)
  if (!hit) {
    hit = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 4
          resolve(tex)
        },
        undefined,
        (err) => {
          // A failed load must not be remembered: the next mount gets a fresh try.
          cache.delete(url)
          reject(err)
        },
      )
    })
    cache.set(url, hit)
  }
  return hit
}

/** Resolves when a capture is decoded and cached, so a scene can wait for its main image before it replaces the poster. */
export function preloadTexture(url: string): Promise<void> {
  return loadTexture(url).then(() => undefined)
}

/** Loads (and caches) a texture without Suspense; keeps the previous image while the next one loads. */
export function useTex(url: string | null): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!url) return
    let live = true
    loadTexture(url)
      .then((t) => {
        if (!live) return
        setTex(t)
        invalidate()
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [url, invalidate])
  return tex
}

export const shot = (slug: string, kind: 'd' | 'm', lite: boolean) => `/3d/${slug}-${kind}${lite ? '-lite' : ''}.webp`

/** A small canvas texture carrying the real host name of a live demo, drawn on the window chrome. */
export function useUrlTexture(label: string): THREE.Texture {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 48
    const g = c.getContext('2d')!
    g.fillStyle = 'rgba(0,0,0,0)'
    g.clearRect(0, 0, c.width, c.height)
    g.font = '500 26px ui-monospace, Menlo, Consolas, monospace'
    g.fillStyle = 'rgba(214,232,224,0.78)'
    g.textBaseline = 'middle'
    g.fillText(label.slice(0, 34), 16, 26)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [label])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/* ------------------------------------------------------------------ geometry */

function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}

const geoCache = new Map<string, THREE.BufferGeometry>()

/** Flat rounded rectangle with 0..1 UVs, so a capture can be mapped straight onto it. */
export function plateGeometry(w: number, h: number, r: number) {
  const key = `p${w}|${h}|${r}`
  let g = geoCache.get(key)
  if (!g) {
    g = new THREE.ShapeGeometry(roundedShape(w, h, r), 6)
    const pos = g.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i += 1) {
      uv[i * 2] = pos.getX(i) / w + 0.5
      uv[i * 2 + 1] = pos.getY(i) / h + 0.5
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geoCache.set(key, g)
  }
  return g
}

/** Rounded slab, front face at z = 0, extending back by `depth`. */
export function slabGeometry(w: number, h: number, r: number, depth: number) {
  const key = `s${w}|${h}|${r}|${depth}`
  let g = geoCache.get(key)
  if (!g) {
    g = new THREE.ExtrudeGeometry(roundedShape(w, h, r), { depth, bevelEnabled: false, curveSegments: 6 })
    g.translate(0, 0, -depth)
    geoCache.set(key, g)
  }
  return g
}

export function outlineGeometry(w: number, h: number, r: number) {
  const key = `o${w}|${h}|${r}`
  let g = geoCache.get(key)
  if (!g) {
    g = new THREE.BufferGeometry().setFromPoints(roundedShape(w, h, r).getPoints(8).map((p) => new THREE.Vector3(p.x, p.y, 0)))
    geoCache.set(key, g)
  }
  return g
}

/* ------------------------------------------------------------------ motion */

const EPS = 0.0006

/**
 * A group that damps toward a target pose and asks for frames only while it is moving.
 * `instant` (reduced motion) jumps straight to the target and never requests a frame.
 * `from` gives the entry pose; omit it to start at the target.
 */
export function Mover({
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  scale = 1,
  speed = 5,
  instant = false,
  from,
  visible = true,
  children,
  ...events
}: {
  pos?: Vec3
  rot?: Vec3
  scale?: number
  speed?: number
  instant?: boolean
  from?: { pos?: Vec3; rot?: Vec3; scale?: number }
  visible?: boolean
  children?: ReactNode
} & Omit<ThreeElements['group'], 'position' | 'rotation' | 'scale' | 'ref' | 'children' | 'visible'>) {
  const ref = useRef<THREE.Group>(null)
  const invalidate = useThree((s) => s.invalidate)

  useLayoutEffect(() => {
    const g = ref.current
    if (!g) return
    const start = instant ? undefined : from
    g.position.set(...(start?.pos ?? pos))
    g.rotation.set(...(start?.rot ?? rot))
    g.scale.setScalar(start?.scale ?? scale)
    invalidate()
    // Entry pose only: later target changes are handled by useFrame below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((state, dt) => {
    const g = ref.current
    if (!g) return
    const k = Math.min(dt, 0.05)
    let moving = false
    const step = (cur: number, tgt: number) => {
      if (instant) return tgt
      const v = THREE.MathUtils.damp(cur, tgt, speed, k)
      if (Math.abs(v - tgt) < EPS) return tgt
      moving = true
      return v
    }
    g.position.set(step(g.position.x, pos[0]), step(g.position.y, pos[1]), step(g.position.z, pos[2]))
    g.rotation.set(step(g.rotation.x, rot[0]), step(g.rotation.y, rot[1]), step(g.rotation.z, rot[2]))
    g.scale.setScalar(step(g.scale.x, scale))
    if (moving) state.invalidate()
  })

  return (
    <group ref={ref} visible={visible} {...events}>
      {children}
    </group>
  )
}

/** Damps one number toward a target on a ref; returns a getter. Used for glows and layer offsets. */
export function useDamped(target: number, speed = 6, instant = false) {
  const value = useRef(target)
  const get = (state: { invalidate: () => void }, dt: number) => {
    if (instant) {
      value.current = target
      return target
    }
    const v = THREE.MathUtils.damp(value.current, target, speed, Math.min(dt, 0.05))
    value.current = Math.abs(v - target) < EPS ? target : v
    if (value.current !== target) state.invalidate()
    return value.current
  }
  return get
}

/* ------------------------------------------------------------------ objects */

const SCREEN_ASPECT = 0.625
const CHROME = 0.17

/** Total height of a BrowserWindow of width `w`. */
export const windowHeight = (w: number) => w * SCREEN_ASPECT + CHROME

/**
 * A browser window: dark metal body, chrome bar with the live site's real host name, and the
 * approved capture on the screen. `glow` (0..1) lights the rim when hovered or selected.
 */
export function BrowserWindow({
  tex,
  host,
  w = 3.2,
  glow = 0,
  instant = false,
  ...events
}: {
  tex: THREE.Texture | null
  host: string
  w?: number
  glow?: number
  instant?: boolean
} & Omit<ThreeElements['group'], 'ref'>) {
  const h = windowHeight(w)
  const sh = w * SCREEN_ASPECT
  const lite = useLite()
  const urlTex = useUrlTexture(host)
  const glowMat = useRef<THREE.MeshBasicMaterial>(null)
  const glowTo = useDamped(glow, 8, instant)
  useFrame((state, dt) => {
    if (glowMat.current) glowMat.current.opacity = glowTo(state, dt) * 0.55
  })
  return (
    <group {...events}>
      <mesh geometry={plateGeometry(w + 0.34, h + 0.34, 0.2)} position={[0, 0, -0.09]}>
        <meshBasicMaterial ref={glowMat} color={GLOW} transparent opacity={0} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh geometry={slabGeometry(w + 0.06, h + 0.06, 0.09, 0.07)}>
        {lite ? <meshLambertMaterial color="#1a2428" /> : <meshStandardMaterial color="#10171a" metalness={0.7} roughness={0.38} />}
      </mesh>
      <mesh geometry={plateGeometry(w, CHROME, 0.001)} position={[0, h / 2 - CHROME / 2, 0.003]}>
        <meshBasicMaterial color="#161f1c" toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-w / 2 + 0.16 + i * 0.1, h / 2 - CHROME / 2, 0.006]}>
          <circleGeometry args={[0.027, 14]} />
          <meshBasicMaterial color={i === 0 ? '#ee7b6b' : i === 1 ? '#e9c46a' : GLOW} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[-w / 2 + 0.55 + 0.9, h / 2 - CHROME / 2, 0.006]}>
        <planeGeometry args={[1.8, 0.1]} />
        <meshBasicMaterial map={urlTex} transparent toneMapped={false} />
      </mesh>
      <mesh geometry={plateGeometry(w, sh, 0.001)} position={[0, -CHROME / 2, 0.004]}>
        {/* key: a material that gains its map after creation must be rebuilt, or the shader never samples it */}
        <meshBasicMaterial key={tex ? 'tex' : 'blank'} map={tex} color={tex ? '#ffffff' : '#0f1613'} toneMapped={false} />
      </mesh>
    </group>
  )
}

const PHONE_W = 0.92
const PHONE_H = 1.98

/** A phone showing the mobile capture of a live demo. Width 0.92 units at scale 1. */
export function Phone({ tex, glow = 0, instant = false, ...events }: { tex: THREE.Texture | null; glow?: number; instant?: boolean } & Omit<ThreeElements['group'], 'ref'>) {
  const lite = useLite()
  const glowMat = useRef<THREE.MeshBasicMaterial>(null)
  const glowTo = useDamped(glow, 8, instant)
  useFrame((state, dt) => {
    if (glowMat.current) glowMat.current.opacity = glowTo(state, dt) * 0.5
  })
  return (
    <group {...events}>
      <mesh geometry={plateGeometry(PHONE_W + 0.3, PHONE_H + 0.3, 0.3)} position={[0, 0, -0.07]}>
        <meshBasicMaterial ref={glowMat} color={GLOW} transparent opacity={0} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh geometry={slabGeometry(PHONE_W, PHONE_H, 0.15, 0.08)}>
        {lite ? <meshLambertMaterial color="#1a2428" /> : <meshStandardMaterial color="#10171a" metalness={0.75} roughness={0.34} />}
      </mesh>
      <mesh geometry={plateGeometry(PHONE_W - 0.1, PHONE_H - 0.1, 0.11)} position={[0, 0, 0.004]}>
        {/* key: a material that gains its map after creation must be rebuilt, or the shader never samples it */}
        <meshBasicMaterial key={tex ? 'tex' : 'blank'} map={tex} color={tex ? '#ffffff' : '#0f1613'} toneMapped={false} />
      </mesh>
      <mesh geometry={plateGeometry(0.26, 0.06, 0.03)} position={[0, PHONE_H / 2 - 0.1, 0.008]}>
        <meshBasicMaterial color="#05080a" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Hairline outline of a plate, used for the wireframe layers. */
export function Outline({ w, h, r = 0.05, color = GLOW, opacity = 0.7, ...rest }: { w: number; h: number; r?: number; color?: string; opacity?: number } & Omit<ThreeElements['group'], 'ref'>) {
  const line = useMemo(
    () => new THREE.LineLoop(outlineGeometry(w, h, r), new THREE.LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false })),
    [w, h, r, color, opacity],
  )
  useEffect(() => () => (line.material as THREE.Material).dispose(), [line])
  return (
    <group {...rest}>
      <primitive object={line} />
    </group>
  )
}

/* ------------------------------------------------------------------ environment */

/** Soft studio reflections for the metal bezels (built in code, no HDRI download), distance fog, a floor grid. */
export function Atmosphere({ floorY = -2.5, grid = true, lite = false }: { floorY?: number; grid?: boolean; lite?: boolean }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    // Phones skip the environment map: it costs an extra render pass and shader per scene mount for a subtle reflection.
    if (lite) return
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const env = pmrem.fromScene(room, 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.55
    invalidate()
    return () => {
      scene.environment = null
      env.dispose()
      room.dispose()
      pmrem.dispose()
    }
  }, [gl, scene, invalidate, lite])
  const gridRef = useRef<THREE.GridHelper>(null)
  useEffect(() => {
    const m = gridRef.current?.material as THREE.Material | undefined
    if (m) {
      m.transparent = true
      m.opacity = 0.32
      m.depthWrite = false
    }
  }, [])
  return (
    <>
      <fog attach="fog" args={[VOID, 12, 38]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 6]} intensity={1.6} />
      <pointLight position={[-5, 1, 4]} intensity={40} color={GLOW} distance={16} />
      {grid && <gridHelper ref={gridRef} args={[60, 60, '#2fae82', '#173a2d']} position={[0, floorY, 0]} />}
    </>
  )
}

/** Hands the canvas' invalidate() to DOM event handlers living outside the Canvas. */
export function Bridge({ api }: { api: { current: { invalidate: () => void } | null } }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    api.current = { invalidate }
    return () => {
      api.current = null
    }
  }, [api, invalidate])
  return null
}

/** Counts rendered frames on the wrapper element (data-frames) so the idle-render rule can be tested. */
export function FrameProbe({ target }: { target: { current: HTMLElement | null } }) {
  const n = useRef(0)
  useFrame(() => {
    n.current += 1
    target.current?.setAttribute('data-frames', String(n.current))
  })
  return null
}

/** A pill-shaped text label as a texture (used for the "Call / WhatsApp / Directions" chips on the phone). */
export function useLabelTexture(text: string): THREE.Texture {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 384
    c.height = 112
    const g = c.getContext('2d')!
    g.fillStyle = '#10241b'
    g.beginPath()
    g.roundRect(4, 4, c.width - 8, c.height - 8, 52)
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = GLOW
    g.stroke()
    g.font = '600 44px ui-sans-serif, system-ui, Segoe UI, sans-serif'
    g.fillStyle = '#eef4f0'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, c.width / 2, c.height / 2 + 2)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [text])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/** Eases the camera toward a target each frame (x/y/z) and asks for frames only while it travels. */
export function CameraTo({ x = 0, y = 0.2, z = 10, lookY = 0, speed = 3.5, instant = false }: { x?: number; y?: number; z?: number; lookY?: number; speed?: number; instant?: boolean }) {
  useFrame((state, dt) => {
    const c = state.camera
    const k = Math.min(dt, 0.05)
    const go = (a: number, b: number) => {
      const v = instant ? b : THREE.MathUtils.damp(a, b, speed, k)
      return Math.abs(v - b) < EPS ? b : v
    }
    const nx = go(c.position.x, x)
    const ny = go(c.position.y, y)
    const nz = go(c.position.z, z)
    const moving = nx !== x || ny !== y || nz !== z
    c.position.set(nx, ny, nz)
    c.lookAt(nx, lookY, 0)
    if (moving) state.invalidate()
  })
  return null
}

/**
 * Asks the GPU driver to compile the scene's shaders in parallel (KHR_parallel_shader_compile) instead of
 * stalling the main thread on the first frame. A no-op where the renderer has no compileAsync.
 */
export function Precompile() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    let live = true
    const r = gl as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> }
    r.compileAsync?.(scene, camera).then(
      () => live && invalidate(),
      () => {},
    )
    return () => {
      live = false
    }
  }, [gl, scene, camera, invalidate])
  return null
}
