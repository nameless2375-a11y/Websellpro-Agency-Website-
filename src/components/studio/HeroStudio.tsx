'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, type RefObject } from 'react'
import LazyScene from '@/components/three/LazyScene'
import type { HeroBridge, HeroInput } from '@/components/three/HeroScene'

const HeroScene = dynamic(() => import('@/components/three/HeroScene'), { ssr: false })

export type StudioDemo = { slug: string; name: string; category: string; kind: string; url: string; host: string }

/**
 * Flat stand-in for the hero scene: the same captures, no depth. It is what a visitor sees while
 * the 3D bundle loads, on a device without WebGL, and if the scene ever fails.
 */
function HeroPoster({ items }: { items: StudioDemo[] }) {
  return (
    <div className="poster-stack poster-hero">
      {/* eslint-disable @next/next/no-img-element */}
      <img className="p-back-a" src={`/3d/${items[1].slug}-d-lite.webp`} alt="" loading="eager" fetchPriority="low" decoding="async" />
      <img className="p-main" src={`/3d/${items[0].slug}-d-lite.webp`} alt="" loading="eager" fetchPriority="low" decoding="async" />
      <img className="p-phone" src={`/3d/${items[0].slug}-m-lite.webp`} alt="" loading="lazy" decoding="async" />
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  )
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export default function HeroStudio({ items }: { items: StudioDemo[] }) {
  const section = useRef<HTMLElement>(null)
  const input = useRef<HeroInput>({ px: 0, py: 0, scroll: 0 }).current
  const bridge = useRef<HeroBridge['current']>(null) as HeroBridge
  const [selected, setSelected] = useState<number | null>(null)
  const [hovering, setHovering] = useState(false)

  // Pointer and scroll feed the scene through a mutable object, never through React state.
  useEffect(() => {
    const el = section.current
    if (!el) return
    // Under reduced motion, and on phones, the scene ignores pointer and scroll, so do not wake it for them.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 767px), (pointer: coarse)')
    const poke = () => {
      if (!calm.matches) bridge.current?.invalidate()
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const r = el.getBoundingClientRect()
      input.px = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1)
      input.py = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1, 1)
      poke()
    }
    const onLeave = () => {
      input.px = 0
      input.py = 0
      poke()
    }
    const onScroll = () => {
      const p = clamp(window.scrollY / (el.offsetHeight * 0.85), 0, 1)
      if (Math.abs(p - input.scroll) < 0.002) return
      input.scroll = p
      poke()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null)
    }
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    window.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('keydown', onKey)
    onScroll()
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('scroll', onScroll)
      el.removeEventListener('keydown', onKey)
    }
  }, [input, bridge])

  const current = items[selected ?? 0]

  return (
    <section
      ref={section}
      id="top"
      data-hero
      data-hover={hovering}
      data-selected={selected ?? ''}
      aria-labelledby="hero-title"
      className="hero-room relative isolate flex flex-col overflow-clip md:block md:min-h-[max(calc(100svh-4.5rem),46rem)]"
    >
      {/* Copy. On phones its three pieces are separate flex items so the order can be headline, buttons,
          3D scene, then the paragraph (the scene is visible in the first screen, buttons never below it).
          On desktop they stack in one column over the scene. DOM order is the reading order. */}
      <div className="contents md:relative md:z-10 md:mx-auto md:block md:w-full md:max-w-[1240px] md:px-10 md:pb-48 md:pt-24 lg:px-16">
        <div className="relative z-10 order-1 px-6 pt-10 md:order-none md:max-w-[36rem] md:p-0">
          <p className="s-label enter">Web studio · Gujarat, India</p>

          <h1 id="hero-title" className="mt-4 font-display text-[clamp(2.6rem,4.5vw,4.7rem)] font-normal leading-[0.96] tracking-[-0.03em] text-studio-ink md:mt-5 [text-wrap:balance]">
            <span className="line-mask line-mask-1">
              <span>We build the website first.</span>
            </span>
            <span className="line-mask line-mask-2">
              <span className="s-em">Then we show you.</span>
            </span>
          </h1>
        </div>

        <p className="enter enter-3 relative z-10 order-4 max-w-[30rem] px-6 pb-8 pt-2 text-[1.0625rem] leading-relaxed text-studio-muted md:order-none md:mt-6 md:p-0">
          WebSellPro designs and builds production websites for businesses that have outgrown a template, and puts the
          working site on a live URL for you to open on your own phone before anyone asks you for money.
        </p>

        <div className="enter enter-4 relative z-10 order-2 flex flex-wrap gap-3 px-6 pt-6 md:order-none md:mt-9 md:max-w-[36rem] md:p-0">
          <a href="#start" data-cta="Start your project (hero)" className="s-btn s-btn--primary">
            Start your project <span aria-hidden="true">→</span>
          </a>
          <a href="#work" data-cta="Explore our work (hero)" className="s-btn s-btn--ghost">
            Explore our work
          </a>
        </div>
      </div>

      {/* The scene: behind the copy on desktop, its own block under the buttons on phones. */}
      <div className="relative z-0 order-3 h-[52svh] min-h-[20rem] md:absolute md:inset-0 md:h-auto md:min-h-0">
        <LazyScene
          label="hero"
          eager
          className="absolute inset-0"
          Scene={HeroScene}
          fallback={<HeroPoster items={items} />}
          sceneProps={{
            items,
            selected,
            onSelect: setSelected,
            input,
            bridge,
            eventSource: section as RefObject<HTMLElement>,
            onHoverChange: setHovering,
          }}
        />
      </div>

      {/* Selection panel: says what the windows are, and is the keyboard route into the 3D scene. */}
      <div className="container-v2 relative z-10 order-5 pb-12 md:absolute md:inset-x-0 md:bottom-10 md:pb-0">
        <div className="enter enter-5 s-glass max-w-[34rem] p-5" data-keep-selection>
          <p className="s-label">{selected === null ? 'Ten live sites, built for fictional businesses' : `${current.category} · ${current.kind}`}</p>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="font-display text-[1.45rem] leading-tight text-studio-ink">{selected === null ? 'Move around the room. Pick a window.' : current.name}</p>
            {selected !== null && (
              <a href={current.url} data-site={current.slug} target="_blank" rel="noopener noreferrer" className="s-label inline-flex min-h-11 items-center gap-2 underline underline-offset-4" aria-label={`Open the live site: ${current.host}`}>
                Open the live site <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
          <p className="s-muted mt-1 text-sm md:sr-only">
            {selected === null
              ? 'Real, deployed websites, each with its own design system. Click one to bring it forward.'
              : 'A complete working website, shown here on desktop and on a phone.'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2" role="group" aria-label="Browse the featured sites">
            {items.map((item, i) => (
              <button key={item.slug} type="button" className="s-chip s-chip--sm" aria-pressed={selected === i} onClick={() => setSelected(selected === i ? null : i)}>
                {item.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
