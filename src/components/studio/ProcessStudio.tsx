'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import LazyScene from '@/components/three/LazyScene'

const ProcessScene = dynamic(() => import('@/components/three/ProcessScene'), { ssr: false })

export type StudioStep = { n: string; title: string; body: string }

const CAPTION = ['Notes, drifting', 'Notes become a page', 'The finished site, opened on a phone', 'Handed over, in your name']

/**
 * The four steps as a plain ordered list (always complete, readable with no script and no motion),
 * with a 3D object beside it that changes state as each step scrolls into the middle of the screen,
 * or when a step is clicked.
 */
export default function ProcessStudio({ steps }: { steps: readonly StudioStep[] }) {
  const [stage, setStage] = useState(0)
  const items = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setStage(Number((e.target as HTMLElement).dataset.index))
      },
      { rootMargin: '-42% 0px -42% 0px' },
    )
    items.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [])

  return (
    <section id="process" aria-labelledby="process-title" className="relative border-t border-void-line bg-void py-16 md:py-24">
      <div className="container-v2">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl" data-motion="up">
            <p className="s-label">How an engagement runs</p>
            <h2 id="process-title" className="s-h2 mt-4">
              Four steps, <span className="s-em">no theatre.</span>
            </h2>
          </div>
          <Link href="/approach" className="s-label inline-flex min-h-11 items-center underline underline-offset-4">
            The full approach →
          </Link>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:gap-14">
          <div data-motion="media" className="sticky top-[4.75rem] z-10 lg:col-span-6 lg:top-24 lg:self-start">
            <div className="relative h-[17rem] overflow-clip rounded-lg border border-void-line bg-void-raised sm:h-[22rem] lg:h-[32rem]">
              <LazyScene
                label="process"
                className="absolute inset-0"
                Scene={ProcessScene}
                sceneProps={{ stage }}
                fallback={
                  <div className="poster-stack">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/3d/kettle-and-kiln-d-lite.webp" alt="Kettle & Kiln website desktop view showing the process stage" loading="lazy" decoding="async" className="p-solo" />
                  </div>
                }
              />
              <p className="s-label pointer-events-none absolute bottom-4 left-5 right-5 text-[0.68rem] text-studio-muted" aria-live="polite">
                {steps[stage].n} · {CAPTION[stage]}
              </p>
            </div>
          </div>

          <ol className="relative grid gap-4 lg:col-span-6 lg:gap-6 lg:pt-4">
            <span aria-hidden="true" className="track absolute bottom-4 left-[7px] top-4 w-px bg-mint/50" />
            {steps.map((step, i) => (
              <li
                key={step.n}
                ref={(el) => {
                  items.current[i] = el
                }}
                data-index={i}
                data-motion="left"
                data-motion-index={i}
                className="s-glass relative ml-10 p-6 transition-colors lg:ml-12 lg:p-8"
                data-active={stage === i}
                style={stage === i ? { borderColor: 'var(--color-mint)' } : undefined}
              >
                <span aria-hidden="true" className="process-node absolute -left-10 top-8 h-4 w-4 rounded-full border border-mint bg-void lg:-left-12" style={{ '--i': i } as CSSProperties} />
                <button type="button" onClick={() => setStage(i)} className="block w-full text-left" aria-current={stage === i ? 'step' : undefined}>
                  <span className="s-label">{step.n}</span>
                  <span className="mt-3 block font-display text-[clamp(1.6rem,2.6vw,2.2rem)] leading-tight text-studio-ink">{step.title}</span>
                </button>
                <p className="s-muted mt-3 leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
