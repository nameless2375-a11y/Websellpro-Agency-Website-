'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import LazyScene from '@/components/three/LazyScene'
import type { PortfolioInput } from '@/components/three/PortfolioScene'

const PortfolioScene = dynamic(() => import('@/components/three/PortfolioScene'), { ssr: false })

export type StudioProject = {
  slug: string
  name: string
  category: string
  kind: string
  url: string
  host: string
  direction: string
  notes: readonly { label: string; value: string }[]
}

/** Pixels of horizontal drag that move the gallery by one project. */
const DRAG_UNIT = 170

/**
 * The ten live demonstration sites as a drag-to-browse 3D gallery. Every project is also a plain
 * button, and the selected project's details (all from DEMOS) are ordinary HTML beside it, so the
 * section works with the scene switched off, with a keyboard, and for search engines.
 */
export default function PortfolioStudio({ projects }: { projects: readonly StudioProject[] }) {
  const [index, setIndex] = useState(0)
  const input = useRef<PortfolioInput>({ drag: 0 }).current
  const bridge = useRef<{ invalidate: () => void } | null>(null)
  const drag = useRef<{ x: number; id: number; moved: boolean } | null>(null)
  const current = projects[index]

  const go = useCallback(
    (to: number) => {
      setIndex(Math.min(projects.length - 1, Math.max(0, to)))
      input.drag = 0
      bridge.current?.invalidate()
    },
    [projects.length, input],
  )

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { x: e.clientX, id: e.pointerId, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) < 10) return
    if (!d.moved) {
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    // Resist at both ends so the gallery cannot be dragged into empty space.
    const raw = dx / DRAG_UNIT
    input.drag = Math.max(index - (projects.length - 1) - 0.35, Math.min(index + 0.35, raw))
    bridge.current?.invalidate()
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (!d || !d.moved) return
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      // capture already released (pointercancel / lost capture): nothing to do
    }
    go(Math.round(index - input.drag))
  }
  // Not wired to lostpointercapture: touch pointers are captured implicitly and re-captured by setPointerCapture above,
  // which fires lostpointercapture mid-gesture and would drop a swipe before pointerup.
  // The browser took the gesture back (for example it became a vertical page scroll): drop the drag, keep the project.
  const onCancel = () => {
    drag.current = null
    input.drag = 0
    bridge.current?.invalidate()
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(index + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(index - 1)
    }
  }

  return (
    <section id="work" aria-labelledby="work-title" className="relative border-t border-void-line bg-void py-16 md:py-24">
      <div className="container-v2">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl" data-motion="up">
            <p className="s-label">The work</p>
            <h2 id="work-title" className="s-h2 mt-4">
              Ten live websites. <span className="s-em">A different one for each kind of business.</span>
            </h2>
          </div>
          <Link href="/work" className="s-label inline-flex min-h-11 items-center underline underline-offset-4">
            See all the work →
          </Link>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-8" data-motion="media">
            <div
              role="group"
              aria-roledescription="carousel"
              aria-label="Project gallery. Use the left and right arrow keys, drag, or the buttons below."
              tabIndex={0}
              onKeyDown={onKey}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              className="relative h-[20rem] cursor-grab touch-pan-y overflow-clip rounded-lg border border-void-line bg-void-raised active:cursor-grabbing sm:h-[26rem] lg:h-[34rem]"
            >
              <LazyScene
                label="portfolio"
                className="absolute inset-0"
                Scene={PortfolioScene}
                sceneProps={{ items: projects.map((p) => ({ slug: p.slug, host: p.host })), index, input, bridge, onPick: go }}
                fallback={
                  <div className="poster-stack">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img key={current.slug} src={`/3d/${current.slug}-d.webp`} alt={`${current.name} website desktop view`} loading="lazy" decoding="async" className="studio-swap p-solo" />
                  </div>
                }
              />
              <p className="s-label pointer-events-none absolute bottom-4 left-5 right-5 text-[0.68rem] text-studio-muted">
                {index + 1} / {projects.length} · drag, tap a window, or use the arrow keys
              </p>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <button type="button" className="s-btn s-btn--ghost" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous project">
                ←
              </button>
              <button type="button" className="s-btn s-btn--ghost" onClick={() => go(index + 1)} disabled={index === projects.length - 1} aria-label="Next project">
                →
              </button>
              <div className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Choose a project">
                {projects.map((p, i) => (
                  <button key={p.slug} type="button" className="s-chip shrink-0" aria-pressed={i === index} onClick={() => go(i)}>
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <article key={current.slug} data-gallery-detail className="s-glass studio-swap p-6 lg:col-span-4 lg:p-8" aria-live="polite" aria-atomic="true">
            <p className="s-label">
              {current.category} · {current.kind}
            </p>
            <h3 className="mt-3 font-display text-[clamp(1.9rem,3vw,2.6rem)] leading-tight text-studio-ink">{current.name}</h3>
            <p className="s-muted mt-4 text-[0.95rem] leading-relaxed">{current.direction}</p>
            <dl className="mt-5 grid gap-3 border-t border-void-line pt-5">
              {current.notes.map((n) => (
                <div key={n.label}>
                  <dt className="s-label text-[0.66rem]">{n.label}</dt>
                  <dd className="mt-1 text-[0.9rem] text-studio-ink">{n.value}</dd>
                </div>
              ))}
            </dl>
            <a href={current.url} data-site={current.slug} target="_blank" rel="noopener noreferrer" className="s-btn s-btn--primary mt-6 w-full">
              Open the live site <span aria-hidden="true">↗</span>
            </a>
          </article>
        </div>

        <p className="s-muted mt-8 max-w-3xl text-sm">
          Ten complete websites, each built for a fictional business and each live on its own address. They show the range of our design work; they are demonstrations, not client projects, and no real business appears on this
          site without permission.
        </p>
      </div>
    </section>
  )
}
