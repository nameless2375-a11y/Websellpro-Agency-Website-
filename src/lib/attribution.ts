import type { Attribution } from '@/lib/enquiry'

/**
 * First-touch attribution for the enquiry form: where the visit started, what sent it,
 * and any utm_* tags. Kept in sessionStorage for the visit only and read once, when the
 * form is submitted. It is first-party context for the enquiry the visitor chooses to
 * send, so it does not wait for the analytics banner; it never leaves the browser until
 * they press "Send message". Every storage call is guarded: private windows can throw.
 */

const KEY = 'wsp-attribution'
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const

function empty(): Attribution {
  return { landingPage: '', referrer: '', utmSource: '', utmMedium: '', utmCampaign: '' }
}

function read(): Attribution | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? { ...empty(), ...(JSON.parse(raw) as Partial<Attribution>) } : null
  } catch {
    return null
  }
}

/** Call on every page load; only the first call in a visit writes anything. */
export function captureAttribution() {
  if (read()) return
  const params = new URLSearchParams(window.location.search)
  let referrer = ''
  try {
    const ref = document.referrer ? new URL(document.referrer) : null
    // Only the host: a full referrer URL can carry a visitor's search terms or tokens.
    if (ref && ref.host !== window.location.host) referrer = ref.host
  } catch {
    /* unparseable referrer: treat as direct */
  }
  const [source, medium, campaign] = UTM_KEYS.map((k) => (params.get(k) ?? '').slice(0, 100))
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        landingPage: window.location.pathname,
        referrer,
        utmSource: source,
        utmMedium: medium,
        utmCampaign: campaign,
      } satisfies Attribution),
    )
  } catch {
    /* storage unavailable: the enquiry simply goes without attribution */
  }
}

export function readAttribution(): Attribution {
  return read() ?? { ...empty(), landingPage: window.location.pathname }
}

/** The utm_* query string of the current URL, for GA page_location (no other params, no PII). */
export function utmQuery(): string {
  const params = new URLSearchParams(window.location.search)
  const keep = new URLSearchParams()
  for (const k of [...UTM_KEYS, 'utm_term', 'utm_content']) {
    const v = params.get(k)
    if (v) keep.set(k, v.slice(0, 100))
  }
  const s = keep.toString()
  return s ? `?${s}` : ''
}
