'use client'

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="rounded-xl border border-signal/40 bg-signal/10 p-6">
      <h2 className="font-display text-lg text-signal">This view could not load</h2>
      <p className="mt-2 text-sm text-ink-muted">
        {error.message || 'An unexpected error occurred while reading Instagram data.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-md border border-signal/50 px-3 py-1.5 text-xs text-signal hover:border-signal"
      >
        Try again
      </button>
    </div>
  )
}
