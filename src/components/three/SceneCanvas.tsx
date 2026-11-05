'use client'

import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { Canvas, events as defaultEvents, type CanvasProps } from '@react-three/fiber'
import { Atmosphere, FrameProbe, LiteContext, Precompile } from './core'
import type { SceneMode } from './mode'

/**
 * The one Canvas every scene uses, so the performance rules live in a single place:
 * on-demand frames, pixel ratio capped by device tier, antialiasing only on capable devices,
 * and a context-loss handler that hands the page back to its flat fallback.
 */
export default function SceneCanvas({
  mode,
  loaded,
  onReady,
  onFail,
  camera,
  eventSource,
  floorY,
  grid,
  onPointerMissed,
  children,
}: {
  mode: SceneMode
  /** True once the scene's main texture is in, so the poster never fades to an empty canvas. */
  loaded: boolean
  onReady: () => void
  onFail: () => void
  camera: { position: [number, number, number]; fov: number }
  eventSource?: RefObject<HTMLElement>
  floorY?: number
  grid?: boolean
  onPointerMissed?: CanvasProps['onPointerMissed']
  children: ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const told = useRef(false)
  // Unmounting a Canvas force-loses its GL context on purpose; that must not be mistaken for a GPU failure.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // Latest callback without re-running the effect below every time the parent re-renders.
  const ready = useRef(onReady)
  ready.current = onReady

  useEffect(() => {
    if (!loaded || told.current) return
    told.current = true
    // Two animation frames: the first lets the textured frame render, the second lets it be painted.
    // Cancelled on unmount, so a scene scrolled away mid-wait cannot mark a later remount as ready.
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => ready.current())
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
      told.current = false
    }
  }, [loaded])

  return (
    <div ref={wrap} className="absolute inset-0" data-frames="0">
      <Canvas
        frameloop="demand"
        dpr={[1, mode.lite ? 1.25 : 1.75]}
        gl={{ antialias: !mode.lite, alpha: true, powerPreference: 'high-performance' }}
        camera={{ ...camera, near: 0.1, far: 80 }}
        eventSource={eventSource}
        // Pointer-to-ray from the canvas' live bounding box. The default uses the box measured at the last resize,
        // which goes stale when the page scrolls, so a click on a window missed it on phones (canvas below the fold).
        events={(store) => ({
          ...defaultEvents(store),
          compute(event, state) {
            const r = state.gl.domElement.getBoundingClientRect()
            state.pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1)
            state.raycaster.setFromCamera(state.pointer, state.camera)
          },
        })}
        onPointerMissed={onPointerMissed}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            // Deferred: on unmount the cleanup that clears `alive` runs in the same flush as the Canvas teardown.
            setTimeout(() => {
              if (alive.current) onFail()
            }, 0)
          })
        }}
      >
        <LiteContext.Provider value={mode.lite}>
          <Atmosphere floorY={floorY} grid={grid} lite={mode.lite} />
          <FrameProbe target={wrap} />
          {children}
          <Precompile />
        </LiteContext.Provider>
      </Canvas>
    </div>
  )
}
