'use client'

import { useEffect, useRef } from 'react'

/**
 * Before / after comparison: a listing-only presence against a finished site.
 *
 * The "before" is built in markup, not a screenshot, and shows a fictional
 * business — no real listing, name or number appears here (real-business
 * consent rule). The "after" is one of our own captures of a fictional sample.
 *
 * Motion is CSS: the frame owns --ba-pos, the before layer is clipped to it
 * and the handle is translated by it (see section 11 in globals.css). The
 * only JS is writing that one property from the range input. A native range
 * input covers the frame, so pointer, touch and keyboard come from the
 * browser and assistive tech sees a real slider.
 *
 * On first view the handle sweeps across once to show it can be moved. It is
 * skipped under prefers-reduced-motion and cancelled the moment the visitor
 * touches the control.
 */
export default function BeforeAfter({
  name,
  afterDesktop,
  afterMobile,
  afterAlt,
}: {
  name: string
  afterDesktop: string
  afterMobile: string
  afterAlt: string
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const sweepRef = useRef<Animation | null>(null)
  const touchedRef = useRef(false)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || touchedRef.current) return
        observer.disconnect()
        sweepRef.current = frame.animate(
          [
            { '--ba-pos': '50%', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
            { '--ba-pos': '86%', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
            { '--ba-pos': '14%', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
            { '--ba-pos': '50%' },
          ],
          { duration: 2400 },
        )
      },
      { threshold: 0.6 },
    )
    observer.observe(frame)
    return () => {
      observer.disconnect()
      sweepRef.current?.cancel()
    }
  }, [])

  function handleInput(e: React.FormEvent<HTMLInputElement>) {
    touchedRef.current = true
    sweepRef.current?.cancel()
    const value = Number(e.currentTarget.value)
    frameRef.current?.style.setProperty('--ba-pos', `${value}%`)
    e.currentTarget.setAttribute(
      'aria-valuetext',
      `${value}% listing, ${100 - value}% finished site`,
    )
  }

  const chip =
    'absolute bottom-3 rounded-sm bg-ink px-2.5 py-1.5 text-label font-medium uppercase text-paper'

  return (
    <div
      ref={frameRef}
      className="ba-frame relative aspect-[390/470] select-none overflow-clip rounded-md bg-paper-sunken sm:aspect-[16/10]"
    >
      {/* After — the finished site, full frame underneath. */}
      <picture>
        <source media="(min-width: 768px)" srcSet={afterDesktop} />
        <img
          src={afterMobile}
          alt={afterAlt}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
      </picture>

      {/* Before — clipped to the left of the handle. The card sits inside the
          left half, so at the resting 50% it is whole rather than cut mid-word;
          dragging left wipes it away, and it never rescales. */}
      <div className="ba-before absolute inset-0 bg-paper-sunken">
        <div className="absolute inset-0 flex items-center pl-5 sm:pl-6">
          <div className="w-[calc(50%-1.75rem)] rounded-md border border-rule bg-paper-raised p-4 sm:w-[17rem] sm:p-6">
            <p className="font-display text-display-m text-ink">{name}</p>
            <p className="mt-1 text-small text-ink-muted">Café</p>
            <p className="mt-5 border-t border-rule pt-5 text-small text-ink-body">
              No website listed.
            </p>
            <p className="mt-2 text-small text-ink-muted">
              Often just a pin, a phone number and opening hours.
            </p>
          </div>
        </div>
      </div>

      <span className={`${chip} left-3`}>Listing only</span>
      <span className={`${chip} right-3`}>The site we build</span>

      {/* Handle — a full-width layer translated by --ba-pos, so the line sits
          on the clip edge. Decorative; the range input is the control. */}
      <div aria-hidden="true" className="ba-handle pointer-events-none absolute inset-y-0 left-0 w-full">
        <span className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-ink shadow-[0_0_0_1px_var(--color-paper)]" />
        <span className="absolute left-0 top-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-ink bg-paper text-small text-ink">
          ↔
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        defaultValue={50}
        onInput={handleInput}
        aria-label={`Compare ${name} as a listing only with the finished site. Slide left or right.`}
        aria-valuetext="50% listing, 50% finished site"
        className="ba-input absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  )
}
