'use client'

import { useEffect, useState } from 'react'

/**
 * What kind of 3D this visitor gets. Decided in the browser, after hydration, so the server HTML
 * (headline, copy, links, flat poster) never depends on it.
 *
 *  webgl    a context can actually be created
 *  reduced  prefers-reduced-motion: the scene renders, but nothing moves on its own or follows input
 *  lite     phone-class device: fewer objects, smaller textures, lower pixel ratio, no antialiasing
 *
 * `?3d=off`, `?3d=on` (skip the software-renderer check) and `?3d=lite` force a state for support and testing.
 */
export type SceneMode = { ready: boolean; webgl: boolean; reduced: boolean; lite: boolean }

const SERVER: SceneMode = { ready: false, webgl: false, reduced: false, lite: true }

const probes = new Map<boolean, boolean>()
/**
 * `strict` asks the browser to refuse a context that would be software-rendered or blocklisted
 * (failIfMajorPerformanceCaveat). Those visitors get the flat poster instead of a slideshow.
 * `?3d=on` skips the check, which is how the browser tests run the scenes on a CPU-only machine.
 */
function canCreateWebGL(strict: boolean): boolean {
  const known = probes.get(strict)
  if (known !== undefined) return known
  let ok = false
  try {
    const canvas = document.createElement('canvas')
    const opts = strict ? { failIfMajorPerformanceCaveat: true } : {}
    const gl = (canvas.getContext('webgl2', opts) ?? canvas.getContext('webgl', opts)) as WebGLRenderingContext | null
    ok = !!gl
    // Release the probe context immediately; browsers cap live contexts at about 16.
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    ok = false
  }
  probes.set(strict, ok)
  return ok
}

function detect(): SceneMode {
  const force = new URLSearchParams(window.location.search).get('3d')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const nav = navigator as Navigator & { deviceMemory?: number }
  const phone = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches
  const weak = (nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4
  return {
    ready: true,
    webgl: force === 'off' ? false : canCreateWebGL(force !== 'on'),
    reduced,
    lite: force === 'lite' || phone || weak,
  }
}

export function useSceneMode(): SceneMode {
  const [mode, setMode] = useState<SceneMode>(SERVER)
  useEffect(() => {
    setMode(detect())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setMode(detect())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return mode
}
