'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useState } from 'react'
import LazyScene from '@/components/three/LazyScene'

const ServicesScene = dynamic(() => import('@/components/three/ServicesScene'), { ssr: false })

export type StudioService = { title: string; body: string; detail: readonly string[] }

/** Flat version of the active station, for the loading moment and for devices without WebGL. */
const POSTERS = ['/3d/kettle-and-kiln-d-lite.webp', '/3d/plinth-realty-d-lite.webp', '/3d/sahaj-clinic-m-lite.webp']

const MOTIF = ['Layers: structure, grid, finished page', 'Pieces: a broken page, reassembled', 'Actions: call, WhatsApp, directions']

export default function ServicesStudio({ services }: { services: readonly StudioService[] }) {
  const [active, setActive] = useState(0)

  return (
    <section id="services" aria-labelledby="services-title" className="relative bg-void py-16 md:py-24">
      <div className="container-v2">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl" data-motion="up">
            <p className="s-label">Services</p>
            <h2 id="services-title" className="s-h2 mt-4">
              Three kinds of work. <span className="s-em">Pick one.</span>
            </h2>
          </div>
          <Link href="/services" className="s-label inline-flex min-h-11 items-center underline underline-offset-4">
            What each one involves →
          </Link>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-14">
          <div data-motion="media" className="relative h-[22rem] overflow-clip rounded-lg border border-void-line bg-void-raised sm:h-[26rem] lg:sticky lg:top-24 lg:col-span-7 lg:h-[34rem] lg:self-start">
            <LazyScene
              label="services"
              className="absolute inset-0"
              Scene={ServicesScene}
              sceneProps={{ active, onPick: setActive }}
              fallback={
                <div className="poster-stack">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img key={active} src={POSTERS[active]} alt={`${services[active].title} service illustration`} loading="lazy" decoding="async" className={`studio-swap ${active === 2 ? 'p-solo-phone' : 'p-solo'}`} />
                </div>
              }
            />
            <p className="s-label pointer-events-none absolute bottom-4 left-5 right-5 text-[0.68rem] text-studio-muted">{MOTIF[active]}</p>
          </div>

          <div className="min-w-0 lg:col-span-5">
            {services.map((service, i) => {
              const open = active === i
              return (
                <div key={service.title} className="s-row" data-open={open} data-motion="up" data-motion-index={i}>
                  <h3 className="m-0">
                    <button
                      type="button"
                      className="s-row__btn"
                      aria-expanded={open}
                      aria-controls={`service-panel-${i}`}
                      id={`service-tab-${i}`}
                      onClick={() => setActive(i)}
                    >
                      <span className="flex items-baseline gap-4">
                        <span className="s-row__title font-display text-[clamp(1.5rem,2.4vw,2.1rem)] leading-tight transition-colors">{service.title}</span>
                      </span>
                      <span aria-hidden="true" className="font-mono text-xl text-mint">
                        {open ? '−' : '+'}
                      </span>
                    </button>
                  </h3>
                  <div className="s-row__body" id={`service-panel-${i}`} role="region" aria-labelledby={`service-tab-${i}`}>
                    <div>
                      <p className="s-muted max-w-prose pb-5 leading-relaxed">{service.body}</p>
                      <ul className="grid gap-2 pb-8">
                        {service.detail.map((line) => (
                          <li key={line} className="flex gap-3 text-[0.95rem] text-studio-ink">
                            <span aria-hidden="true" className="mt-[0.6em] h-px w-4 shrink-0 bg-mint" />
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
