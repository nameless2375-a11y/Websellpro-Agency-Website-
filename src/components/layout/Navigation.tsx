'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { siteConfig } from '@/lib/site'

/**
 * Quiet by default, and always there. Sticky on an opaque paper ground, not a
 * transparent overlay that becomes a blur, and never hidden on scroll — the
 * founder found a nav that scrolled away confusing. The primary paths stay
 * one click away from anywhere on the page.
 */
const links = [
  { href: '/work', label: 'Work' },
  { href: '/services', label: 'Services' },
  { href: '/approach', label: 'Approach' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/guides', label: 'Guides' },
]

/** A link is active on its own route and on any route below it (/guides/...). */
function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function Navigation() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  // The home page is the dark 3D studio; its nav is dark glass and "Start a project" scrolls to the enquiry journey.
  const studio = pathname === '/'
  const startHref = studio ? '#start' : '/contact'
  const toggleRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  // Close on route change.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  // Lock scroll, trap focus, restore focus to the toggle on close.
  useEffect(() => {
    if (!open) return

    document.body.style.overflow = 'hidden'
    const previouslyFocused = document.activeElement as HTMLElement | null
    const toggle = toggleRef.current
    sheetRef.current?.querySelector<HTMLElement>('a, button')?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        return
      }
      if (e.key !== 'Tab' || !sheetRef.current) return

      const focusable = sheetRef.current.querySelectorAll<HTMLElement>('a, button')
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
      ;(previouslyFocused ?? toggle)?.focus()
    }
  }, [open])

  return (
    <header className={cn('enter-nav sticky top-0 z-50 border-b border-rule bg-paper', studio && 'nav-studio')}>
      <div className="container-v2 flex h-[4.5rem] items-center justify-between py-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-display text-display-m leading-none text-ink"
          aria-label="WebSellPro, home"
        >
          WebSellPro
        </Link>

        <nav className="hidden items-center gap-5 md:flex lg:gap-8" aria-label="Primary">
          {links.map((link) => {
            const active = isActive(pathname, link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'text-small underline decoration-transparent decoration-2 underline-offset-8 transition-[color,text-decoration-color] duration-[160ms] motion-reduce:transition-none',
                  active
                    ? 'text-ink decoration-accent'
                    : 'text-ink-muted hover:text-ink hover:decoration-accent/60',
                )}
              >
                {link.label}
              </Link>
            )
          })}
          <Link
            href={startHref}
            data-cta="nav_cta"
            className="btn-v2 inline-flex min-h-10 items-center rounded-md border border-rule-strong px-4 text-small font-medium text-ink transition-[background-color,border-color,transform] duration-[160ms] hover:border-ink hover:bg-accent-wash motion-reduce:transition-none"
          >
            Start a project
          </Link>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <Link
            href={startHref}
            data-cta="nav_cta"
            className="btn-v2 inline-flex min-h-11 items-center whitespace-nowrap rounded-md border border-rule-strong px-3 text-small font-medium text-ink transition-[background-color,border-color,transform] duration-[160ms] hover:border-ink hover:bg-accent-wash motion-reduce:transition-none"
          >
            Start a project
          </Link>
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink"
          >
            <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
            <span aria-hidden="true" className="text-small font-medium uppercase tracking-widest">
              {open ? 'Close' : 'Menu'}
            </span>
          </button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-nav"
          ref={sheetRef}
          className={cn('fixed inset-0 top-[4.5rem] z-50 bg-paper md:hidden', studio && 'nav-studio-sheet')}
        >
          <nav className="container-v2 flex flex-col py-8" aria-label="Primary, mobile">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(pathname, link.href) ? 'page' : undefined}
                className="border-b border-rule py-5 font-display text-display-m text-ink"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href={startHref}
              onClick={() => setOpen(false)}
              data-cta="nav_cta"
              className="btn-v2 mt-8 inline-flex min-h-12 items-center justify-center rounded-md bg-accent px-6 text-small font-medium text-paper transition-[background-color,transform] duration-[160ms] hover:bg-accent-hover motion-reduce:transition-none"
            >
              Start a project
            </Link>
            <ul className="mt-10 space-y-2 text-small">
              <li>
                <a href={`mailto:${siteConfig.contact.email}`} className="text-ink-body">
                  {siteConfig.contact.email}
                </a>
              </li>
              <li>
                <a href={siteConfig.contact.phoneHref} className="text-ink-body">
                  {siteConfig.contact.phone}
                </a>
              </li>
            </ul>
          </nav>
        </div>
      )}
    </header>
  )
}
