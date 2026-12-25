/**
 * Small shared building blocks for the founder-only Instagram dashboard.
 * Server-safe: no hooks, no client state.
 */
import type { ReactNode } from 'react'

export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-xl border border-rule bg-paper-raised p-6 ${className}`}>
      {children}
    </section>
  )
}

export function SectionHeading({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-display text-xl text-ink">{children}</h2>
      {hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
    </div>
  )
}

const TONES = {
  ok: 'border-accent/40 bg-accent/10 text-accent',
  warn: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-300',
  error: 'border-signal/40 bg-signal/10 text-signal',
  neutral: 'border-rule bg-paper-sunken text-ink-muted',
} as const

export function StatusPill({
  tone,
  children,
}: {
  tone: keyof typeof TONES
  children: ReactNode
}) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${TONES[tone]}`}>
      {children}
    </span>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-rule px-6 py-10 text-center">
      <p className="text-sm text-ink">{title}</p>
      {children ? <div className="mt-2 text-xs text-ink-muted">{children}</div> : null}
    </div>
  )
}

/** Presence-only configuration row: never renders a value. */
export function Presence({
  label,
  present,
  okLabel = 'Configured',
  missingLabel = 'Missing',
  missingTone = 'warn',
}: {
  label: string
  present: boolean
  okLabel?: string
  missingLabel?: string
  missingTone?: 'warn' | 'neutral'
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-rule bg-paper-sunken px-3 py-2">
      <span className="text-xs text-ink-muted">{label}</span>
      <StatusPill tone={present ? 'ok' : missingTone}>{present ? okLabel : missingLabel}</StatusPill>
    </div>
  )
}

export function Metric({
  label,
  value,
  hint,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
}) {
  return (
    <div className="rounded-lg border border-rule bg-paper-sunken p-4">
      <dt className="text-xs uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl text-ink">{value}</dd>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  )
}

/** null/undefined means Meta did not return it - never render that as 0. */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  return new Intl.NumberFormat('en-IN').format(value)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
}

export function formatDate(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : 'Unknown'
}

/** Tiny CSS bar: width is the value relative to the maximum in the series. */
export function Bar({
  value,
  max,
  label,
}: {
  value: number | null
  max: number
  label: string
}) {
  const width = value === null || max <= 0 ? 0 : Math.max(2, Math.round((value / max) * 100))
  return (
    <div className="flex items-center gap-3">
      <span className="w-40 shrink-0 text-xs text-ink-muted">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-sunken">
        <div className="h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
      </div>
      <span className="w-20 shrink-0 text-right text-xs text-ink">{formatNumber(value)}</span>
    </div>
  )
}
