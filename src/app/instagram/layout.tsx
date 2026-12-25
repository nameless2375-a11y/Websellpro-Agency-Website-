import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'Instagram dashboard',
  robots: { index: false, follow: false },
}

const NAV = [
  { href: '/instagram', label: 'Overview' },
  { href: '/instagram/media', label: 'Media' },
  { href: '/instagram/comments', label: 'Comments' },
  { href: '/instagram/analytics', label: 'Analytics' },
  { href: '/instagram/automation', label: 'Automation' },
  { href: '/instagram/publishing', label: 'Publishing' },
  { href: '/instagram/settings', label: 'Settings' },
] as const

export default function InstagramLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper text-ink-body">
      <header className="border-b border-rule px-6 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-ink-muted">WebSellPro · founder</p>
            <h1 className="font-display text-xl text-ink">Instagram</h1>
          </div>
          <nav aria-label="Instagram dashboard" className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-1.5 text-sm text-ink-muted hover:bg-paper-raised hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-6 py-8">
        {children}
      </main>
    </div>
  )
}
