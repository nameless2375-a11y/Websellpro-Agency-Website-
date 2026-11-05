'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import SceneCanvas from './SceneCanvas'
import { BrowserWindow, CameraTo, GLOW, Mover, Phone, outlineGeometry, plateGeometry, preloadTexture, shot, useLabelTexture, useTex, type Vec3 } from './core'
import type { SceneProps } from './LazyScene'

/**
 * One object, four states, matching the four steps of an engagement (PROCESS in content.ts):
 *  0 Understand        loose notes drifting in space
 *  1 Build             the notes snap into the layout of a page
 *  2 Review            the finished site appears; a phone opens it
 *  3 Launch and hand   the site lifts off; repository, domain and access are handed over
 */
const W = 3.4
const SH = W * 0.625

/** x, y, w, h as fractions of the screen: the page layout the first seven pieces assemble into. */
const LAYOUT: [number, number, number, number][] = [
  [0, 0.43, 0.94, 0.09],
  [-0.25, 0.14, 0.4, 0.26],
  [0.25, 0.14, 0.4, 0.3],
  [-0.3, -0.24, 0.26, 0.3],
  [0, -0.24, 0.26, 0.3],
  [0.3, -0.24, 0.26, 0.3],
  [0, -0.45, 0.94, 0.06],
]
/** Where the pieces drift in step 0. The last five are loose notes that never join the layout. */
const SCATTER: Vec3[] = [
  [-2.6, 1.5, -0.8], [-0.9, 2.1, 0.6], [2.2, 1.7, -0.4], [-2.4, -0.6, 0.8], [0.4, -1.9, -0.6], [2.6, -0.9, 0.7], [0.1, 0.4, -1.4],
  [-1.4, 0.2, 1.2], [1.5, 0.5, 1.0], [-0.2, 1.3, -1.8], [1.0, -1.2, 1.3], [-1.9, -1.7, -0.3],
]
const SPIN: Vec3[] = [
  [0.3, -0.4, 0.2], [-0.2, 0.5, -0.3], [0.4, 0.3, 0.5], [-0.5, -0.2, 0.1], [0.2, -0.6, -0.4], [-0.3, 0.4, 0.3], [0.5, 0.2, -0.2],
  [-0.4, -0.5, 0.4], [0.3, 0.6, -0.1], [-0.6, 0.1, 0.5], [0.1, -0.3, -0.6], [0.6, -0.1, 0.3],
]
const NOTE_SIZE: [number, number][] = [[1.0, 0.5], [0.7, 0.4], [1.2, 0.4], [0.8, 0.6], [0.9, 0.35], [0.6, 0.6], [0.8, 0.4], [0.7, 0.5], [1.0, 0.3], [0.5, 0.5], [0.9, 0.45], [0.6, 0.35]]

function Piece({ i, stage, instant }: { i: number; stage: number; instant: boolean }) {
  const inLayout = i < LAYOUT.length
  const [lx, ly, lw, lh] = inLayout ? LAYOUT[i] : [0, 0, 0, 0]
  // One geometry per piece: the layout size for page pieces, a note size for the rest.
  const w = inLayout ? lw * W : NOTE_SIZE[i][0]
  const h = inLayout ? lh * SH : NOTE_SIZE[i][1]

  let pos: Vec3 = SCATTER[i]
  let rot: Vec3 = SPIN[i]
  let scale = 1
  let fill = 0.1
  let line = 0.55
  if (stage >= 1) {
    if (inLayout) {
      pos = [lx * W, ly * SH - 0.085, stage >= 2 ? 0.08 : 0]
      rot = [0, 0, 0]
      fill = stage === 1 ? 0.2 : 0
      line = stage === 1 ? 0.95 : stage === 2 ? 0.45 : 0
    } else {
      scale = 0
    }
  }
  if (stage === 3 && inLayout) pos = [pos[0], pos[1] + 0.5, 0.08]

  const fillMat = useRef<THREE.MeshBasicMaterial>(null)
  const lineMat = useRef<THREE.LineBasicMaterial>(null)
  const cur = useRef({ fill, line })
  useFrame((state, dt) => {
    const k = Math.min(dt, 0.05)
    const c = cur.current
    const f = instant ? fill : THREE.MathUtils.damp(c.fill, fill, 5, k)
    const l = instant ? line : THREE.MathUtils.damp(c.line, line, 5, k)
    c.fill = Math.abs(f - fill) < 0.002 ? fill : f
    c.line = Math.abs(l - line) < 0.002 ? line : l
    if (fillMat.current) fillMat.current.opacity = c.fill
    if (lineMat.current) lineMat.current.opacity = c.line
    if (c.fill !== fill || c.line !== line) state.invalidate()
  })

  const r = Math.min(0.05, h / 3)
  return (
    <Mover pos={pos} rot={rot} scale={scale} instant={instant} speed={2.6 + (i % 4) * 0.4}>
      <mesh geometry={plateGeometry(w, h, r)}>
        <meshBasicMaterial ref={fillMat} color={GLOW} transparent opacity={fill} depthWrite={false} toneMapped={false} />
      </mesh>
      <lineLoop geometry={outlineGeometry(w, h, r)}>
        <lineBasicMaterial ref={lineMat} color={GLOW} transparent opacity={line} toneMapped={false} />
      </lineLoop>
    </Mover>
  )
}

function Handover({ label, pos, show, instant }: { label: string; pos: Vec3; show: boolean; instant: boolean }) {
  const tex = useLabelTexture(label)
  return (
    <Mover pos={show ? pos : [0, 0, 0.2]} scale={show ? 0.82 : 0} instant={instant} speed={3}>
      <mesh>
        <planeGeometry args={[1.25, 0.365]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </Mover>
  )
}

function Stage({ stage, lite, instant }: { stage: number; lite: boolean; instant: boolean }) {
  const win = useTex(shot('kettle-and-kiln', 'd', lite))
  const phone = useTex(shot('kettle-and-kiln', 'm', lite))
  const ringMat = useRef<THREE.MeshBasicMaterial>(null)
  const ring = useRef(0)
  useFrame((state, dt) => {
    const to = stage === 3 ? 0.55 : 0
    const v = instant ? to : THREE.MathUtils.damp(ring.current, to, 4, Math.min(dt, 0.05))
    ring.current = Math.abs(v - to) < 0.002 ? to : v
    if (ringMat.current) ringMat.current.opacity = ring.current
    if (ring.current !== to) state.invalidate()
  })
  return (
    <>
      {SCATTER.map((_, i) => (
        <Piece key={i} i={i} stage={stage} instant={instant} />
      ))}
      <Mover pos={[0, stage === 3 ? 0.5 : 0, 0]} scale={stage >= 2 ? (stage === 3 ? 1.04 : 1) : 0} instant={instant} speed={3}>
        <BrowserWindow tex={win} host="kettle-and-kiln.vercel.app" w={W} glow={stage >= 2 ? 0.35 : 0} instant={instant} />
      </Mover>
      <Mover pos={[2.45, -0.5, 0.9]} rot={[0.04, -0.3, 0.02]} scale={stage >= 2 ? 0.8 : 0} instant={instant} speed={3}>
        <Phone tex={phone} glow={stage === 2 ? 0.6 : 0} instant={instant} />
      </Mover>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.7, 0]}>
        <ringGeometry args={[2.1, 2.16, 64]} />
        <meshBasicMaterial ref={ringMat} color={GLOW} transparent opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <Handover label="Repository" pos={[-2.15, 0.9, 0.8]} show={stage === 3} instant={instant} />
      <Handover label="Domain" pos={[-2.3, 0.1, 0.9]} show={stage === 3} instant={instant} />
      <Handover label="Access" pos={[-2.15, -0.7, 0.8]} show={stage === 3} instant={instant} />
    </>
  )
}

export default function ProcessScene({ mode, onReady, onFail, stage }: SceneProps & { stage: number }) {
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let live = true
    preloadTexture(shot('kettle-and-kiln', 'd', mode.lite)).then(
      () => live && setLoaded(true),
      () => {},
    )
    return () => {
      live = false
    }
  }, [mode.lite])
  const instant = mode.reduced
  return (
    <SceneCanvas mode={mode} loaded={loaded} onReady={onReady} onFail={onFail} camera={{ position: [0, 0.3, 9.6], fov: 30 }} floorY={-2.2}>
      <CameraTo x={0} y={stage === 3 ? 0.7 : 0.3} z={stage === 3 ? 10.6 : 9.6} instant={instant} speed={2.6} />
      <Stage stage={stage} lite={mode.lite} instant={instant} />
    </SceneCanvas>
  )
}
