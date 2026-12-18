'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

const SELECTOR = '.enter, .line-mask > span, .reveal, .reveal-media, .reveal-side, .reveal-side-right, [data-motion]'
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

const EFFECTS: Record<string, { duration: number; frames: Keyframe[] }> = {
  enter: { duration: 540, frames: [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }] },
  up: { duration: 620, frames: [{ opacity: 0, transform: 'translateY(32px)' }, { opacity: 1, transform: 'none' }] },
  left: { duration: 620, frames: [{ opacity: 0, transform: 'translateX(-48px)' }, { opacity: 1, transform: 'none' }] },
  right: { duration: 620, frames: [{ opacity: 0, transform: 'translateX(48px)' }, { opacity: 1, transform: 'none' }] },
  media: { duration: 700, frames: [{ opacity: 0, transform: 'translateY(48px) scale(0.97)' }, { opacity: 1, transform: 'none' }] },
  scale: { duration: 620, frames: [{ opacity: 0, transform: 'translateY(24px) scale(0.97)' }, { opacity: 1, transform: 'none' }] },
  line: { duration: 620, frames: [{ transform: 'translateY(105%)' }, { transform: 'none' }] },
  fade: { duration: 450, frames: [{ opacity: 0 }, { opacity: 1 }] },
}

function variantFor(el: HTMLElement) {
  if (el.dataset.motion && EFFECTS[el.dataset.motion]) return el.dataset.motion
  if (el.matches('.line-mask > span')) return 'line'
  if (el.matches('.reveal-side')) return 'left'
  if (el.matches('.reveal-side-right')) return 'right'
  if (el.matches('.reveal-media')) return 'media'
  if (el.matches('.enter')) return 'enter'
  return 'up'
}

function delayFor(el: HTMLElement) {
  const explicit = Number(el.dataset.motionDelay)
  if (Number.isFinite(explicit) && el.dataset.motionDelay !== undefined) return explicit
  const enterBeat = /(?:^|\s)enter-(\d)(?:\s|$)/.exec(el.className)
  if (enterBeat) return ({ 1: 90, 2: 170, 3: 250, 4: 310, 5: 370, 6: 430 } as Record<number, number>)[Number(enterBeat[1])] ?? 0
  if (el.parentElement?.classList.contains('line-mask-1')) return 90
  if (el.parentElement?.classList.contains('line-mask-2')) return 170
  const index = Number(el.dataset.motionIndex ?? (getComputedStyle(el).getPropertyValue('--i') || 0))
  return Number.isFinite(index) ? Math.min(Math.max(index, 0), 5) * 90 : 0
}

export default function MotionController() {
  const pathname = usePathname()

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const running = new Set<Animation>()
    let entranceObserver: IntersectionObserver | undefined
    let subtreeObserver: MutationObserver | undefined

    const finishAll = () => {
      for (const animation of running) {
        try { animation.finish() } catch { animation.cancel() }
      }
      running.clear()
    }

    const stop = () => {
      entranceObserver?.disconnect()
      subtreeObserver?.disconnect()
      entranceObserver = undefined
      subtreeObserver = undefined
      finishAll()
      delete document.documentElement.dataset.motionController
    }

    const play = (el: HTMLElement) => {
      if (el.dataset.motionState) return
      const variant = variantFor(el)
      const effect = EFFECTS[variant]
      el.dataset.motionState = 'running'
      const animation = el.animate(effect.frames, {
        duration: effect.duration,
        delay: delayFor(el),
        easing: EASE,
        fill: 'both',
      })
      running.add(animation)
      animation.onfinish = () => {
        running.delete(animation)
        // The natural style is already the visible final state. Do not commit
        // an inline transform: hover/focus transitions must keep working.
        animation.cancel()
        el.dataset.motionState = 'done'
      }
    }

    const scan = (root: ParentNode) => {
      const elements = Array.from(root.querySelectorAll<HTMLElement>(SELECTOR))
      if (root instanceof HTMLElement && root.matches(SELECTOR)) elements.push(root)
      for (const el of elements) entranceObserver?.observe(el)
    }

    const start = () => {
      if (preference.matches || typeof IntersectionObserver === 'undefined' || typeof HTMLElement.prototype.animate !== 'function') return
      document.documentElement.dataset.motionController = 'ready'
      entranceObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          play(entry.target as HTMLElement)
        }
      }, { threshold: 0.05, rootMargin: '0px 0px -4% 0px' })
      scan(document)
      const main = document.getElementById('main')
      if (main) {
        subtreeObserver = new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node instanceof HTMLElement) scan(node)
            }
          }
        })
        subtreeObserver.observe(main, { childList: true, subtree: true })
      }
    }

    const onPreferenceChange = () => {
      stop()
      start()
    }

    start()
    preference.addEventListener('change', onPreferenceChange)
    return () => {
      preference.removeEventListener('change', onPreferenceChange)
      stop()
    }
  }, [pathname])

  return null
}
