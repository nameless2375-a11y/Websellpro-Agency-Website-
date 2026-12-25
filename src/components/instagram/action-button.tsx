'use client'

/**
 * Minimal mutation button for the dashboard: POSTs JSON to an admin endpoint,
 * shows pending/error state and refreshes the server components on success.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ActionButton({
  endpoint,
  body,
  label,
  pendingLabel = 'Working…',
  confirmLabel,
  disabled = false,
  idempotencyKey,
  variant = 'default',
  method = 'POST',
}: {
  endpoint: string
  body?: Record<string, unknown>
  label: string
  pendingLabel?: string
  confirmLabel?: string
  disabled?: boolean
  idempotencyKey?: string
  variant?: 'default' | 'danger' | 'primary'
  method?: 'POST' | 'PATCH' | 'DELETE'
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function run() {
    if (confirmLabel && !window.confirm(confirmLabel)) return
    setPending(true)
    setError(null)
    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        },
        body: JSON.stringify(body ?? {}),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: unknown }
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : `Request failed (${response.status})`)
      } else {
        router.refresh()
      }
    } catch {
      setError('Network error')
    } finally {
      setPending(false)
    }
  }

  const tone =
    variant === 'danger'
      ? 'border-signal/50 text-signal hover:border-signal'
      : variant === 'primary'
        ? 'border-accent bg-accent/10 text-accent hover:bg-accent/20'
        : 'border-rule text-ink hover:border-accent'

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={run}
        disabled={disabled || pending}
        className={`rounded-md border px-3 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tone}`}
      >
        {pending ? pendingLabel : label}
      </button>
      {error ? <span className="max-w-xs text-xs text-signal">{error}</span> : null}
    </span>
  )
}
