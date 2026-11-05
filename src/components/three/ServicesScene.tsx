'use client'

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import SceneCanvas from './SceneCanvas'
import { BrowserWindow, CameraTo, GLOW, Mover, Outline, Phone, plateGeometry, preloadTexture, shot, useLabelTexture, useTex, type Vec3 } from './core'
import type { SceneProps } from './LazyScene'

/**
 * Three stations on one stage; the camera travels between them as the visitor picks a service.
 *  0  Website design and build  - a site pulled apart into its layers: structure, grid, finished page
 *  1  Rebuilds and rescues      - a broken page whose pieces fly back together
 *  2  Local business sites      - a phone with its three one-tap actions: call, WhatsApp, directions
 */
const STATION_X = [-7.5, 0, 7.5]
const W = 3.4
const SH = W * 0.625

function Station0({ active, instant, lite, onPick }: { active: boolean; instant: boolean; lite: boolean; onPick: () => void }) {
  const tex = useTex(shot('kettle-and-kiln', 'd', lite))
  const open = active ? 1 : 0
  return (
    <Mover pos={[STATION_X[0], 0, 0]} rot={[0.05, active ? -0.5 : -0.25, 0]} scale={active ? 1.05 : 0.9} instant={instant} speed={3}>
      <group onClick={onPick}>
        <BrowserWindow tex={tex} host="kettle-and-kiln.vercel.app" w={W} glow={active ? 0.3 : 0} instant={instant} />
        <Mover pos={[0, -0.085, 0.05 + open * 0.9]} instant={instant} speed={3.5}>
          <Outline w={W} h={SH} r={0.02} opacity={active ? 0.8 : 0.0} />
          {[-0.35, -0.12, 0.12, 0.35].map((y) => (
            <group key={y} position={[0, y * SH, 0]}>
              <mesh geometry={plateGeometry(W * 0.82, SH * 0.1, 0.02)}>
                <meshBasicMaterial color={GLOW} transparent opacity={active ? 0.22 : 0} depthWrite={false} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </Mover>
        <Mover pos={[0, -0.085, 0.05 + open * 1.8]} instant={instant} speed={3.5}>
          <Outline w={W * 0.86} h={SH * 0.86} r={0.1} color="#ffffff" opacity={active ? 0.55 : 0} />
          <mesh geometry={plateGeometry(W * 0.34, SH * 0.5, 0.06)} position={[W * 0.2, 0, 0]}>
            <meshBasicMaterial color={GLOW} transparent opacity={active ? 0.16 : 0} depthWrite={false} toneMapped={false} />
          </mesh>
        </Mover>
      </group>
    </Mover>
  )
}

/** A page cut into 3 x 2 tiles that share one texture, scattered when idle and assembled when active. */
function Station1({ active, instant, lite, onPick }: { active: boolean; instant: boolean; lite: boolean; onPick: () => void }) {
  const tex = useTex(shot('plinth-realty', 'd', lite))
  const COLS = 3
  const ROWS = 2
  const tw = W / COLS
  const th = SH / ROWS
  const tiles = useMemo(() => {
    const out: { geo: THREE.PlaneGeometry; home: Vec3; away: Vec3; spin: Vec3 }[] = []
    // Fixed scatter (no Math.random): the picture is the same on every visit.
    const away: Vec3[] = [[-1.8, 1.5, -1.2], [0.4, 2.1, 0.9], [2.1, 1.2, -0.6], [-2.2, -1.7, 0.7], [0.2, -2.0, -1.0], [2.0, -1.6, 0.8]]
    const spin: Vec3[] = [[0.6, -0.5, 0.4], [-0.4, 0.7, -0.5], [0.5, 0.4, 0.6], [-0.6, -0.4, -0.3], [0.3, -0.7, 0.5], [-0.5, 0.5, -0.6]]
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const geo = new THREE.PlaneGeometry(tw - 0.012, th - 0.012)
        const uv = geo.attributes.uv
        for (let i = 0; i < uv.count; i += 1) {
          uv.setXY(i, (c + uv.getX(i)) / COLS, (ROWS - 1 - r + uv.getY(i)) / ROWS)
        }
        const n = r * COLS + c
        out.push({ geo, home: [-W / 2 + tw * (c + 0.5), SH / 2 - th * (r + 0.5), 0], away: away[n], spin: spin[n] })
      }
    }
    return out
  }, [tw, th])
  useEffect(() => () => tiles.forEach((t) => t.geo.dispose()), [tiles])
  return (
    <Mover pos={[STATION_X[1], 0, 0]} rot={[0, active ? -0.12 : 0.2, 0]} scale={active ? 1.12 : 0.92} instant={instant} speed={3}>
      <group onClick={onPick}>
        {tiles.map((t, i) => (
          <Mover key={i} pos={active ? t.home : t.away} rot={active ? [0, 0, 0] : t.spin} instant={instant} speed={2.4 + (i % 3) * 0.5}>
            <mesh geometry={t.geo}>
              <meshBasicMaterial key={tex ? 'tex' : 'blank'} map={tex} color={tex ? '#ffffff' : '#0f1613'} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          </Mover>
        ))}
        <Outline w={W + 0.1} h={SH + 0.1} r={0.04} opacity={active ? 0.7 : 0} />
      </group>
    </Mover>
  )
}

function Chip({ label, pos, active, instant }: { label: string; pos: Vec3; active: boolean; instant: boolean }) {
  const tex = useLabelTexture(label)
  return (
    <Mover pos={active ? pos : [0, -0.2, 0.05]} scale={active ? 1 : 0.2} instant={instant} speed={3.2}>
      <mesh>
        <planeGeometry args={[1.2, 0.35]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </Mover>
  )
}

function Station2({ active, instant, lite, onPick }: { active: boolean; instant: boolean; lite: boolean; onPick: () => void }) {
  const tex = useTex(shot('sahaj-clinic', 'm', lite))
  return (
    <Mover pos={[STATION_X[2], 0, 0]} rot={[0.04, active ? -0.3 : 0.25, 0]} scale={active ? 1.35 : 1.1} instant={instant} speed={3}>
      <group onClick={onPick}>
        <Phone tex={tex} glow={active ? 0.7 : 0} instant={instant} />
        <Chip label="Call" pos={[-1.15, 0.55, 0.7]} active={active} instant={instant} />
        <Chip label="WhatsApp" pos={[1.2, 0.05, 0.9]} active={active} instant={instant} />
        <Chip label="Directions" pos={[-1.1, -0.6, 0.6]} active={active} instant={instant} />
      </group>
    </Mover>
  )
}

export default function ServicesScene({ mode, onReady, onFail, active, onPick }: SceneProps & { active: number; onPick: (i: number) => void }) {
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    // Ready once the first station's capture is decoded, so the poster never fades to a blank stage.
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
    <SceneCanvas mode={mode} loaded={loaded} onReady={onReady} onFail={onFail} camera={{ position: [STATION_X[active], 0.45, 9.3], fov: 30 }} floorY={-2.4}>
      <CameraTo x={STATION_X[active]} y={0.45} z={9.3} instant={instant} />
      <Station0 active={active === 0} instant={instant} lite={mode.lite} onPick={() => onPick(0)} />
      <Station1 active={active === 1} instant={instant} lite={mode.lite} onPick={() => onPick(1)} />
      <Station2 active={active === 2} instant={instant} lite={mode.lite} onPick={() => onPick(2)} />
    </SceneCanvas>
  )
}
