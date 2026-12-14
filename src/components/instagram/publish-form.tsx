'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const field =
  'w-full rounded-md border border-rule bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none'

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `manual-${Date.now().toString(36)}`
}

export default function PublishForm({ disabled }: { disabled: boolean }) {
  const [mediaType, setMediaType] = useState('IMAGE')
  const [imageUrl, setImageUrl] = useState('')
  const [caption, setCaption] = useState('')
  const [creationId, setCreationId] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(newKey)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    setResult(null)
    try {
      const body = creationId
        ? { creation_id: creationId }
        : { media_type: mediaType, image_url: imageUrl, caption }
      const response = await fetch('/api/admin/instagram/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
        body: JSON.stringify(body),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: unknown }
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : `Failed (${response.status})`)
      } else {
        setResult(JSON.stringify(data))
        router.refresh()
      }
    } catch {
      setError('Network error')
    } finally {
      setPending(false)
    }
  }

  if (disabled) {
    return (
      <p className="text-sm text-ink-muted">
        Publishing is disabled pending founder approval (<code>INSTAGRAM_ALLOW_OUTBOUND</code>).
      </p>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs text-ink-muted">
          Media type (stage 1)
          <select className={field} value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
            <option value="IMAGE">IMAGE</option>
            <option value="REELS">REELS</option>
            <option value="STORIES">STORIES</option>
            <option value="CAROUSEL">CAROUSEL</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs text-ink-muted">
          Public image URL (JPEG)
          <input
            className={field}
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://…/image.jpg"
            disabled={Boolean(creationId)}
          />
        </label>
      </div>
      <label className="grid gap-1 text-xs text-ink-muted">
        Caption
        <textarea
          className={field}
          rows={2}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={2200}
          disabled={Boolean(creationId)}
        />
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Stage 2: container ID (leave empty to create a container)
        <input
          className={field}
          value={creationId}
          onChange={(e) => setCreationId(e.target.value)}
          placeholder="1789…"
        />
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Idempotency key (same key = same result, never a second post)
        <div className="flex gap-2">
          <input className={field} value={idempotencyKey} onChange={(e) => setIdempotencyKey(e.target.value)} />
          <button
            type="button"
            onClick={() => setIdempotencyKey(newKey())}
            className="shrink-0 rounded-md border border-rule px-3 py-1.5 text-xs text-ink hover:border-accent"
          >
            New key
          </button>
        </div>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || (!creationId && !imageUrl)}
          className="rounded-md border border-accent px-3 py-1.5 text-xs text-accent disabled:opacity-50"
        >
          {pending ? 'Publishing…' : creationId ? 'Publish container' : 'Create container'}
        </button>
        {error ? <span className="text-xs text-signal">{error}</span> : null}
        {result ? <span className="max-w-full break-all text-xs text-ink-muted">{result}</span> : null}
      </div>
    </form>
  )
}
