'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ReplyForm({
  commentId,
  disabled,
}: {
  commentId: string
  disabled: boolean
}) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  if (disabled) {
    return <p className="mt-2 text-xs text-ink-muted">Replies are disabled pending founder approval.</p>
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!message.trim()) return
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/instagram/reply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ comment_id: commentId, message }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: unknown }
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : `Failed (${response.status})`)
      } else {
        setMessage('')
        router.refresh()
      }
    } catch {
      setError('Network error')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2">
      <textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        maxLength={1000}
        rows={2}
        placeholder="Write a reply…"
        className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
      />
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending || !message.trim()}
          className="rounded-md border border-accent px-3 py-1.5 text-xs text-accent disabled:opacity-50"
        >
          {pending ? 'Sending…' : 'Send reply'}
        </button>
        {error ? <span className="text-xs text-signal">{error}</span> : null}
      </div>
    </form>
  )
}
