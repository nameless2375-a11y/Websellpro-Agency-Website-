'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import SceneCanvas from './SceneCanvas'
import { BrowserWindow, Bridge, Mover, Phone, preloadTexture, shot, useTex } from './core'
import type { SceneProps } from './LazyScene'

export type PortfolioItem = { slug: string; host: string }
/** Written by the drag handlers in the DOM, in units of one project (+1 = dragged one project to the right). */
export type PortfolioInput = { drag: number }

const W = 3.3
const SPACING = 2.9

function Slot({ item, i, near, lite, setRef, onPick, instant }: { item: PortfolioItem; i: number; near: boolean; lite: boolean; setRef: (g: THREE.Group | null) => void; onPick: (i: number) => void; instant: boolean }) {
  // Windows far from the centre stay blank and unloaded: ten textures never sit in memory at once on a phone.
  const tex = useTex(near ? shot(item.slug, 'd', lite) : null)
  const [lit, setLit] = useState(false)
  return (
    <group ref={setRef}>
      <BrowserWindow
        tex={near ? tex : null}
        host={item.host}
        w={W}
        glow={lit ? 0.6 : 0}
        instant={instant}
        onPointerOver={(e) => {
          e.stopPropagation()
          setLit(true)
        }}
        onPointerOut={() => setLit(false)}
        onClick={(e) => {
          e.stopPropagation()
          onPick(i)
        }}
      />
    </group>
  )
}

function Carousel({ items, index, input, onPick, lite, instant, onLoaded }: { items: PortfolioItem[]; index: number; input: PortfolioInput; onPick: (i: number) => void; lite: boolean; instant: boolean; onLoaded: () => void }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  const cur = useRef(index)
  const [centre, setCentre] = useState(index)
  const reach = lite ? 2 : 3

  useEffect(() => {
    // Ready once the first window's capture is decoded, so the poster never fades to empty frames.
    let live = true
    preloadTexture(shot(items[index].slug, 'd', lite)).then(
      () => live && onLoaded(),
      () => {},
    )
    return () => {
      live = false
    }
    // First paint only: later projects stream in as they come near.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((state, dt) => {
    const target = index - input.drag
    const v = instant ? target : THREE.MathUtils.damp(cur.current, target, 5, Math.min(dt, 0.05))
    cur.current = Math.abs(v - target) < 0.001 ? target : v
    const c = cur.current
    refs.current.forEach((g, i) => {
      if (!g) return
      const off = i - c
      const a = Math.abs(off)
      g.visible = a <= reach + 1
      g.position.set(off * SPACING, a < 0.5 ? 0.05 : 0, -Math.min(a, 3) * 1.2 + (a < 0.5 ? 0.5 : 0))
      g.rotation.set(0, -THREE.MathUtils.clamp(off, -2.5, 2.5) * 0.28, 0)
      g.scale.setScalar(1.12 - Math.min(a, 3) * 0.1)
    })
    const nearest = Math.round(c)
    if (nearest !== centre) setCentre(nearest)
    if (cur.current !== target) state.invalidate()
  })

  return (
    <>
      {items.map((item, i) => (
        <Slot
          key={item.slug}
          item={item}
          i={i}
          near={Math.abs(i - centre) <= reach}
          lite={lite}
          instant={instant}
          setRef={(g) => {
            refs.current[i] = g
          }}
          onPick={onPick}
        />
      ))}
    </>
  )
}

function Companion({ item, lite, instant }: { item: PortfolioItem; lite: boolean; instant: boolean }) {
  const tex = useTex(shot(item.slug, 'm', lite))
  return (
    <Mover pos={[2.55, -0.55, 1.5]} rot={[0.04, -0.3, 0.03]} scale={0.78} instant={instant} speed={4}>
      <Phone tex={tex} instant={instant} />
    </Mover>
  )
}

export default function PortfolioScene({ mode, onReady, onFail, items, index, input, bridge, onPick }: SceneProps & { items: PortfolioItem[]; index: number; input: PortfolioInput; bridge: { current: { invalidate: () => void } | null }; onPick: (i: number) => void }) {
  const [loaded, setLoaded] = useState(false)
  const instant = mode.reduced
  return (
    <SceneCanvas mode={mode} loaded={loaded} onReady={onReady} onFail={onFail} camera={{ position: [0, 0.4, 9.4], fov: 30 }} floorY={-2.5}>
      <Bridge api={bridge} />
      <Carousel items={items} index={index} input={input} onPick={onPick} lite={mode.lite} instant={instant} onLoaded={() => setLoaded(true)} />
      <Companion item={items[index]} lite={mode.lite} instant={instant} />
    </SceneCanvas>
  )
}
