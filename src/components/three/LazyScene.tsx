'use client'

import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useSceneMode, type SceneMode } from './mode'

/** What every scene component receives. `onReady` fires after its first rendered frame. */
export type SceneProps = { mode: SceneMode; onReady: () => void; onFail: () => void }

class Boundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * Mounts a WebGL scene only when it can run and is near the viewport, and tears it down again
 * when it scrolls far away (frees the GPU context on phones). Everything the visitor needs is in
 * the server-rendered page; `fallback` is the flat version of the same picture and stays under
 * the canvas until the first frame is on screen, then fades away. If WebGL is unavailable, the
 * context is lost, or the scene throws, the fallback simply stays.
 *
 * This file imports no three.js code: `Scene` is a next/dynamic component, so the 3D bundle is
 * only fetched once this decides a scene should exist.
 */
export default function LazyScene<P extends object>({
  Scene,
  sceneProps,
  fallback,
  eager = false,
  className = '',
  label,
}: {
  Scene: ComponentType<SceneProps & P>
  sceneProps: P
  fallback: ReactNode
  eager?: boolean
  className?: string
  /** Names the scene in data-scene for tests and support. */
  label: string
}) {
  const mode = useSceneMode()
  const host = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(eager)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  // An eager scene (the hero, visible at load) still must not compete with first paint and hydration:
  // it starts when the browser is idle (desktop) or about 1.5 s after load, at an idle moment (phones).
  const [armed, setArmed] = useState(!eager)
  useEffect(() => {
    if (!eager || !mode.ready || armed) return
    const go = () => setArmed(true)
    if (mode.lite) {
      // Phone: wait for load, give hydration and first paint 1.5 s, then take an idle moment. A hitch while the visitor
      // is still reading a static headline is invisible; the same hitch at their first scroll would be felt.
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
      let timer = 0
      let idleId = 0
      const start = () => {
        timer = window.setTimeout(() => {
          if (w.requestIdleCallback) idleId = w.requestIdleCallback(go, { timeout: 4000 })
          else go()
        }, 1500)
      }
      if (document.readyState === 'complete') start()
      else window.addEventListener('load', start, { once: true })
      return () => {
        window.removeEventListener('load', start)
        window.clearTimeout(timer)
        if (idleId) w.cancelIdleCallback?.(idleId)
      }
    }
    // Safari has no requestIdleCallback: fall back to a short timer.
    const idle = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (idle.requestIdleCallback) {
      const id = idle.requestIdleCallback(go, { timeout: 800 })
      return () => idle.cancelIdleCallback?.(id)
    }
    const t = window.setTimeout(go, 1500)
    return () => window.clearTimeout(t)
  }, [eager, mode.ready, mode.lite, armed])

  useEffect(() => {
    const el = host.current
    if (!el || eager || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    // Phone-class devices keep a started scene mounted: tearing it down and re-creating it on the way back would
    // compile shaders in the middle of a scroll. Desktop unmounts far scenes to free the GPU context.
    const io = new IntersectionObserver(([entry]) => setNear((was) => (mode.lite ? was || entry.isIntersecting : entry.isIntersecting)), { rootMargin: mode.lite ? '900px 0px' : '300px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [eager, mode.lite])

  const run = mode.ready && mode.webgl && !failed && near && armed
  useEffect(() => {
    if (!run) setReady(false)
  }, [run])

  const state = !mode.ready ? 'pending' : !mode.webgl || failed ? 'fallback' : ready ? 'live' : run ? 'loading' : 'idle'

  return (
    <div ref={host} className={`scene-host ${className}`} data-scene={label} data-state={state}>
      <div className="scene-poster" aria-hidden="true" data-faded={ready}>
        {fallback}
      </div>
      {run && (
        <div className="scene-canvas" data-ready={ready} aria-hidden="true">
          <Boundary onFail={() => setFailed(true)}>
            <Scene {...(sceneProps as P)} mode={mode} onReady={() => setReady(true)} onFail={() => setFailed(true)} />
          </Boundary>
        </div>
      )}
    </div>
  )
}
