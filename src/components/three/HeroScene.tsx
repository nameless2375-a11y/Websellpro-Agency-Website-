'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import SceneCanvas from './SceneCanvas'
import { BrowserWindow, Bridge, GLOW, Mover, Outline, Phone, plateGeometry, shot, useTex, type Vec3 } from './core'
import type { SceneProps } from './LazyScene'

export type HeroItem = { slug: string; host: string; name: string }

/** Written by DOM listeners on the hero section, read by the scene every frame. */
export type HeroInput = { px: number; py: number; scroll: number }
export type HeroBridge = { current: { invalidate: () => void } | null }

type Pose = { pos: Vec3; rot: Vec3; s: number }

/** Rest compositions. Wide: the cluster sits right of the copy. Narrow: one hero window, one companion. */
const WIDE: Pose[] = [
  { pos: [0.4, 0, 0], rot: [0, -0.28, 0], s: 1.18 },
  { pos: [-1.1, 1.85, -2.6], rot: [0, 0.4, 0], s: 0.95 },
  { pos: [3.0, 1.9, -3.6], rot: [0, -0.5, 0], s: 0.9 },
  { pos: [2.4, -2.55, -1.2], rot: [0, -0.4, 0], s: 0.8 },
]
const NARROW: Pose[] = [
  { pos: [0, 0.35, 0], rot: [0, -0.2, 0], s: 1.12 },
  { pos: [-1.3, 2.35, -2.8], rot: [0, 0.35, 0], s: 0.8 },
  { pos: [0, 0, 0], rot: [0, 0, 0], s: 0 },
  { pos: [0, 0, 0], rot: [0, 0, 0], s: 0 },
]
const FEATURED: Pose = { pos: [0.4, 0.1, 1.8], rot: [0, -0.06, 0], s: 1.15 }
// The phone stands beside the main window, never over its content or behind the copy: to its right on wide screens, under it on phones.
const PHONE_WIDE: Pose = { pos: [3.25, -0.4, 1.3], rot: [0.04, -0.32, 0.03], s: 0.9 }
/** Group shift that keeps the wide cluster to the right of the copy, and the camera numbers used to fit the phone in view. */
const WIDE_SHIFT = 2.3
const WIDE_CAM_Z = 12.8
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(15))
const PHONE_NARROW: Pose = { pos: [1.3, -2.15, 1.0], rot: [0.04, -0.25, 0.03], s: 0.68 }

const W = 3.2
const SCREEN_H = W * 0.625

/** The wireframe "blocks" layer that lifts off the main window as the page scrolls. */
const BLOCKS: [number, number, number, number][] = [
  [0, 0.43, 0.94, 0.09],
  [-0.25, 0.14, 0.4, 0.26],
  [0.25, 0.14, 0.4, 0.3],
  [-0.3, -0.24, 0.26, 0.3],
  [0, -0.24, 0.26, 0.3],
  [0.3, -0.24, 0.26, 0.3],
  [0, -0.45, 0.94, 0.06],
]

function BlocksLayer({ setRef }: { setRef: (g: THREE.Group | null) => void }) {
  return (
    <group ref={setRef} position={[0, -0.085, 0.02]} visible={false}>
      {BLOCKS.map(([x, y, w, h], i) => (
        <group key={i} position={[x * W, y * SCREEN_H, 0]}>
          <mesh geometry={plateGeometry(w * W, h * SCREEN_H, 0.04)}>
            <meshBasicMaterial color={GLOW} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
          </mesh>
          <Outline w={w * W} h={h * SCREEN_H} r={0.04} opacity={0.85} />
        </group>
      ))}
    </group>
  )
}

function GridLayer({ setRef }: { setRef: (g: THREE.Group | null) => void }) {
  const geo = useMemo(() => {
    const pts: number[] = []
    for (let i = 0; i <= 12; i += 1) {
      const x = -W / 2 + (W / 12) * i
      pts.push(x, SCREEN_H / 2, 0, x, -SCREEN_H / 2, 0)
    }
    for (let i = 0; i <= 6; i += 1) {
      const y = -SCREEN_H / 2 + (SCREEN_H / 6) * i
      pts.push(-W / 2, y, 0, W / 2, y, 0)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <group ref={setRef} position={[0, -0.085, 0.04]} visible={false}>
      <lineSegments geometry={geo}>
        <lineBasicMaterial color={GLOW} transparent opacity={0.35} toneMapped={false} depthWrite={false} />
      </lineSegments>
    </group>
  )
}

function HeroWindow({
  item,
  index,
  pose,
  lift,
  glow,
  lite,
  instant,
  setCluster,
  onHover,
  onPick,
  extras,
  onTex,
}: {
  item: HeroItem
  index: number
  pose: Pose
  lift: number
  glow: number
  lite: boolean
  instant: boolean
  setCluster: (g: THREE.Group | null) => void
  onHover: (i: number | null) => void
  onPick: (i: number) => void
  extras?: ReactNode
  onTex?: (t: THREE.Texture | null) => void
}) {
  const tex = useTex(shot(item.slug, 'd', lite))
  useEffect(() => {
    onTex?.(tex)
  }, [tex, onTex])
  return (
    <group ref={setCluster}>
      <Mover
        pos={[pose.pos[0], pose.pos[1], pose.pos[2] + lift]}
        rot={pose.rot}
        scale={pose.s}
        instant={instant}
        speed={4.2 - index * 0.35}
        from={{ pos: [pose.pos[0] * 1.5, pose.pos[1] - 0.8, -9], rot: [0.2, pose.rot[1] * 2.2, 0], scale: pose.s * 0.55 }}
      >
        <BrowserWindow
          tex={tex}
          host={item.host}
          w={W}
          glow={glow}
          instant={instant}
          onPointerOver={(e) => {
            e.stopPropagation()
            onHover(index)
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => {
            e.stopPropagation()
            if ((e.nativeEvent.target as HTMLElement | null)?.closest?.('a,button')) return
            onPick(index)
          }}
        />
        {extras}
      </Mover>
    </group>
  )
}

/** The companion phone always shows the mobile capture of the featured site: same site, on a phone. */
function HeroPhone({ slug, lite, pose, instant, glow }: { slug: string; lite: boolean; pose: Pose; instant: boolean; glow: number }) {
  const tex = useTex(shot(slug, 'm', lite))
  return (
    <Mover pos={pose.pos} rot={pose.rot} scale={pose.s} instant={instant} speed={3.4} from={{ pos: [pose.pos[0] - 1, pose.pos[1] - 1, 4], rot: [0.3, 1, 0], scale: 0.4 }}>
      <Phone tex={tex} glow={glow} instant={instant} />
    </Mover>
  )
}

/** Camera parallax + scroll-driven recomposition. Under reduced motion it holds the rest composition. */
function Choreo({
  input,
  instant,
  still,
  narrow,
  cluster,
  layers,
}: {
  input: HeroInput
  instant: boolean
  /** Phones: no parallax or scroll recomposition, the scene only redraws when it is tapped. */
  still: boolean
  narrow: boolean
  cluster: RefObject<(THREE.Group | null)[]>
  layers: RefObject<{ blocks: THREE.Group | null; grid: THREE.Group | null }>
}) {
  const cur = useRef({ px: 0, py: 0, p: 0 })
  const look = useMemo(() => new THREE.Vector3(), [])
  useFrame((state, dt) => {
    const k = Math.min(dt, 0.05)
    const t = instant || still ? { px: 0, py: 0, p: 0 } : { px: input.px, py: input.py, p: input.scroll }
    const c = cur.current
    const damp = (a: number, b: number, speed: number) => {
      const v = instant ? b : THREE.MathUtils.damp(a, b, speed, k)
      return Math.abs(v - b) < 0.0005 ? b : v
    }
    const next = { px: damp(c.px, t.px, 3.2), py: damp(c.py, t.py, 3.2), p: damp(c.p, t.p, 4) }
    const moving = next.px !== t.px || next.py !== t.py || next.p !== t.p
    cur.current = next

    const baseZ = narrow ? 13.2 : 12.8
    state.camera.position.set(next.px * (narrow ? 0.4 : 1.1), (narrow ? 0.2 : 0.35) + next.py * 0.55 + next.p * 0.7, baseZ + next.p * 1.6)
    look.set(0, 0.1 - next.p * 0.2, 0)
    state.camera.lookAt(look)

    const dirs = [0, -1, 1, 1]
    ;(cluster.current ?? []).forEach((g, i) => {
      if (g) g.position.set(dirs[i] * next.p * 2.4, next.p * (i === 3 ? -0.5 : 0.4), -next.p * 1.4)
    })
    const L = layers.current
    if (L) {
      const visible = next.p > 0.02
      if (L.blocks) {
        L.blocks.position.z = 0.02 + next.p * 1.5
        L.blocks.visible = visible
      }
      if (L.grid) {
        L.grid.position.z = 0.04 + next.p * 0.75
        L.grid.visible = visible
      }
    }
    if (moving) state.invalidate()
  })
  return null
}

export default function HeroScene({
  mode,
  onReady,
  onFail,
  items,
  selected,
  onSelect,
  input,
  bridge,
  eventSource,
  onHoverChange,
}: SceneProps & {
  items: HeroItem[]
  selected: number | null
  onSelect: (i: number | null) => void
  input: HeroInput
  bridge: HeroBridge
  eventSource: RefObject<HTMLElement>
  onHoverChange: (hovering: boolean) => void
}) {
  const [hovered, setHovered] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)
  const cluster = useRef<(THREE.Group | null)[]>([])
  const layers = useRef<{ blocks: THREE.Group | null; grid: THREE.Group | null }>({ blocks: null, grid: null })
  const [narrow, setNarrow] = useState(mode.lite)
  const [aspect, setAspect] = useState(1.8)

  // Narrow follows the real element width, not the device class: a desktop window dragged narrow gets the phone layout.
  useEffect(() => {
    const el = eventSource.current
    if (!el) return
    const measure = () => {
      setNarrow(el.clientWidth < 820)
      setAspect(el.clientWidth / Math.max(1, el.clientHeight))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [eventSource])

  useEffect(() => {
    onHoverChange(hovered !== null)
  }, [hovered, onHoverChange])

  const rest = narrow ? NARROW : WIDE
  const feature = selected ?? 0
  // The picked window takes the featured pose; the main window takes the picked window's place.
  const poseFor = (i: number): Pose => {
    if (selected === null) return rest[i]
    if (i === selected) return FEATURED
    if (i === 0) return rest[selected]
    return rest[i]
  }
  const instant = mode.reduced
  // Wide screens: the phone sits right of the main window, pulled in until it is fully on screen (perspective makes
  // things nearer the camera spread outward, hence the 1.12 factor), so it never clips and never covers a window.
  // The whole cluster (windows + phone) is scaled to fit the visible width, so nothing is cut off and the phone never has to
  // be squeezed over a window. While a window is featured the cluster sits a little further left to make room.
  const halfWidth = WIDE_CAM_Z * TAN_HALF_FOV * aspect
  const fit = narrow ? 1 : Math.min(1, halfWidth / 6.8)
  const shift = (selected === null ? WIDE_SHIFT : 1.6) * fit
  const phonePose = narrow ? PHONE_NARROW : PHONE_WIDE

  return (
    <SceneCanvas
      mode={mode}
      loaded={loaded}
      onReady={onReady}
      onFail={onFail}
      camera={{ position: [0, 0.35, 12.8], fov: 30 }}
      eventSource={eventSource}
      floorY={-2.9}
      onPointerMissed={(e) => {
        if ((e.target as HTMLElement | null)?.closest?.('a,button,[data-keep-selection]')) return
        onSelect(null)
      }}
    >
      <Bridge api={bridge} />
      <Choreo input={input} instant={instant} still={mode.lite} narrow={narrow} cluster={cluster} layers={layers} />
      <group position={[narrow ? 0 : shift, narrow ? 0.2 : 0, 0]} scale={fit}>
        {items.map((item, i) => {
          const pose = poseFor(i)
          if (pose.s === 0) return null
          return (
            <HeroWindow
              key={item.slug}
              item={item}
              index={i}
              pose={pose}
              lift={hovered === i && selected !== i ? 0.3 : 0}
              glow={hovered === i || selected === i ? 1 : 0}
              lite={mode.lite}
              instant={instant}
              setCluster={(g) => {
                cluster.current[i] = g
              }}
              onHover={setHovered}
              onPick={(n) => onSelect(selected === n ? null : n)}
              onTex={i === 0 ? (t) => t && setLoaded(true) : undefined}
              extras={
                i === 0 && selected === null ? (
                  <>
                    <GridLayer setRef={(g) => (layers.current.grid = g)} />
                    <BlocksLayer setRef={(g) => (layers.current.blocks = g)} />
                  </>
                ) : undefined
              }
            />
          )
        })}
        <HeroPhone slug={items[feature].slug} lite={mode.lite} pose={phonePose} instant={instant} glow={selected !== null ? 0.6 : 0} />
      </group>
    </SceneCanvas>
  )
}
