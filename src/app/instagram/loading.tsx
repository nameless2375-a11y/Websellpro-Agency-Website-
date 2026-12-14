export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-6 w-48 animate-pulse rounded bg-paper-raised" />
      <div className="h-32 animate-pulse rounded-xl bg-paper-raised" />
      <div className="h-32 animate-pulse rounded-xl bg-paper-raised" />
      <p className="text-xs text-ink-muted">Loading Instagram data…</p>
    </div>
  )
}
