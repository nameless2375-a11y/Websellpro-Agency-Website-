import { headers } from 'next/headers'
import ActionButton from '@/components/instagram/action-button'
import {
  Card,
  EmptyState,
  Presence,
  SectionHeading,
  StatusPill,
  formatDateTime,
} from '@/components/instagram/ui'
import { loadDashboardContext } from '@/lib/instagram/dashboard'

export const dynamic = 'force-dynamic'

/** Fields the webhook parser persists. */
const WEBHOOK_FIELDS = ['comments', 'mentions', 'messages'] as const

export default async function InstagramSettingsPage() {
  const context = await loadDashboardContext()
  const { config, account, token } = context

  const headerList = await headers()
  const host = headerList.get('host') ?? 'localhost:3000'
  const proto = headerList.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const origin = `${proto}://${host}`
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI ?? `${origin}/api/auth/instagram/callback`
  const connectHref = `/api/auth/instagram/start?redirect_uri=${encodeURIComponent(redirectUri)}`

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Settings</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Connection, webhook and configuration diagnostics. Values are never displayed, only whether
          they are set.
        </p>
      </div>

      <Card>
        <SectionHeading hint={token?.updatedAt ? `Updated ${formatDateTime(token.updatedAt)}` : undefined}>
          Account connection
        </SectionHeading>
        {!context.databaseConfigured ? (
          <p className="text-sm text-signal">
            <code>DATABASE_URL</code> is not configured in this environment, so OAuth cannot store a token.
          </p>
        ) : account && token ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="ok">Connected</StatusPill>
              <span className="text-sm text-ink">@{token.username}</span>
              <span className="text-xs text-ink-muted">Account ID {token.accountId}</span>
              <span className="text-xs text-ink-muted">Token {token.tokenType}</span>
            </div>
            <p className="text-xs text-ink-muted">
              Expiry: {token.expiresAt ? formatDateTime(token.expiresAt) : 'no expiry reported by Meta'} ·{' '}
              {token.expired === null ? 'unknown' : token.expired ? 'expired' : 'not expired'} ·{' '}
              {token.linkedAccounts} linked account(s)
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={connectHref}
                className="rounded-md border border-rule px-3 py-1.5 text-xs text-ink hover:border-accent"
              >
                Reconnect / change account
              </a>
              <ActionButton
                endpoint="/api/admin/instagram/disconnect"
                label="Disconnect"
                variant="danger"
                confirmLabel="Delete the stored Instagram token? You can reconnect afterwards."
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <EmptyState title="No Instagram account is connected" />
            <a
              href={connectHref}
              className="inline-block rounded-md border border-accent px-3 py-1.5 text-xs text-accent hover:bg-accent/10"
            >
              Connect Instagram
            </a>
          </div>
        )}
        <p className="mt-3 break-all text-xs text-ink-muted">
          OAuth callback URI: <span className="text-ink">{redirectUri}</span>
        </p>
      </Card>

      <Card>
        <SectionHeading hint="Meta App Dashboard must point at the same URL">
          Webhook
        </SectionHeading>
        <div className="space-y-3">
          <p className="break-all text-xs text-ink-muted">
            Callback URL: <span className="text-ink">{origin}/api/webhooks/instagram</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Presence label="Verify token" present={config.verifyToken} />
            <Presence label="App secret" present={config.appSecret} />
          </div>
          <ActionButton
            endpoint="/api/admin/instagram/webhook-subscribe"
            body={{ fields: [...WEBHOOK_FIELDS] }}
            label="Subscribe webhook fields"
            confirmLabel="Subscribe this Instagram account to comments, mentions and messages webhooks?"
          />
          <p className="text-xs text-ink-muted">
            Subscription is a Meta-side configuration change. Deliveries are rejected without a valid
            signature.
          </p>
        </div>
      </Card>

      <Card>
        <SectionHeading hint="Presence only - no secret values">Configuration</SectionHeading>
        <div className="grid gap-2 sm:grid-cols-2">
          <Presence label="Meta app ID" present={config.appId} />
          <Presence label="Meta app secret" present={config.appSecret} />
          <Presence label="Unified Login config ID" present={config.configId} />
          <Presence label="OAuth redirect URI" present={config.redirectUri} />
          <Presence label="Webhook verify token" present={config.verifyToken} />
          <Presence label="Token encryption key" present={config.encryptionKey} />
          <Presence label="Database" present={config.database} />
          <Presence
            label="Outbound actions"
            present={config.outboundAllowed}
            okLabel="Enabled"
            missingLabel="Disabled"
            missingTone="neutral"
          />
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Credentials live in Vercel → Settings → Environment Variables (Preview/Development). Never
          paste a secret into the dashboard, chat or the repository.
        </p>
      </Card>

      <Card>
        <SectionHeading>What this dashboard does not do</SectionHeading>
        <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
          <li>It never shows or returns access tokens, app secrets or encryption keys.</li>
          <li>It never sends DMs, publishes posts or replies to comments without explicit approval.</li>
          <li>It never backfills analytics that were not collected.</li>
          <li>It cannot change Meta Dashboard settings - that stays a founder action.</li>
        </ul>
      </Card>
    </div>
  )
}
