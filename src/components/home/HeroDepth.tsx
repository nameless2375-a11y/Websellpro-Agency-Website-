'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import './hero-depth.css'

/**
 * Wraps the hero capture. On a mouse-driven desktop without reduced-motion it tilts a few
 * degrees toward the pointer and floats a phone view in front of the capture, so the
 * "same site on a phone" claim is visible, not only stated. Everywhere else it renders the
 * children untouched (see hero-depth.css). The phone image is decorative, and lazy, so it
 * never competes with the LCP image.
 */
export default function HeroDepth({
  children,
  phoneSrc,
}: {
  children: ReactNode
  phoneSrc: string
}) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const fine = window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)')
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!fine.matches || calm.matches) return

    let frame = 0
    const set = (x: number, y: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--ry', x.toFixed(3))
        el.style.setProperty('--rx', y.toFixed(3))
      })
    }
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5)
    }
    const onLeave = () => set(0, 0)

    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <div ref={root} className="hero-depth">
      <div className="hero-depth__stage">
        {children}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={phoneSrc}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          className="hero-depth__phone rounded-xl border border-rule-strong"
        />
      </div>
    </div>
  )
}
