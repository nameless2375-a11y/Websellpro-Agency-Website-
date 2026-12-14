'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const EVENT_TYPES = [
  'comment',
  'mention',
  'message',
  'message_reaction',
  'message_seen',
  'message_postback',
  'message_referral',
  'other',
  'any',
]
const MATCH_MODES = ['any', 'contains', 'equals', 'prefix']
const ACTIONS = ['record', 'reply_comment', 'send_message']

const field =
  'w-full rounded-md border border-rule bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none'

export default function RuleForm() {
  const [name, setName] = useState('')
  const [eventType, setEventType] = useState('comment')
  const [matchMode, setMatchMode] = useState('contains')
  const [matchValue, setMatchValue] = useState('')
  const [actionType, setActionType] = useState('record')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/instagram/rules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          eventType,
          matchMode,
          matchValue,
          actionType,
          actionConfig: actionType === 'record' ? {} : { message },
          requiresApproval: true,
          enabled: false,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: unknown }
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : `Failed (${response.status})`)
      } else {
        setName('')
        setMatchValue('')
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
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-xs text-ink-muted">
        Rule name
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Event type
        <select className={field} value={eventType} onChange={(e) => setEventType(e.target.value)}>
          {EVENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Match mode
        <select className={field} value={matchMode} onChange={(e) => setMatchMode(e.target.value)}>
          {MATCH_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Match value
        <input
          className={field}
          value={matchValue}
          onChange={(e) => setMatchValue(e.target.value)}
          disabled={matchMode === 'any'}
          placeholder={matchMode === 'any' ? 'Matches every event of this type' : 'e.g. price'}
        />
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Action
        <select className={field} value={actionType} onChange={(e) => setActionType(e.target.value)}>
          {ACTIONS.map((action) => (
            <option key={action} value={action}>
              {action}
            </option>
          ))}
        </select>
      </label>
      {actionType !== 'record' ? (
        <label className="grid gap-1 text-xs text-ink-muted">
          Message to send after approval
          <input className={field} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} required />
        </label>
      ) : null}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-accent px-3 py-1.5 text-xs text-accent disabled:opacity-50"
        >
          {pending ? 'Creating…' : 'Create rule (disabled)'}
        </button>
        <span className="text-xs text-ink-muted">
          New rules start disabled; customer-facing actions always need approval.
        </span>
        {error ? <span className="text-xs text-signal">{error}</span> : null}
      </div>
    </form>
  )
}
