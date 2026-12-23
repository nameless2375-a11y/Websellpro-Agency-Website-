import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { BUSINESS_CATEGORIES, CONSENT_VERSION, SERVICES_REQUIRED } from '@/lib/enquiry'

type ScriptReply = {
  body: string
  setMimeType: (value: string) => ScriptReply
}

type ScriptContract = {
  BUSINESS_CATEGORIES?: string[]
  SERVICES_REQUIRED?: string[]
  CONSENT_VERSION?: string
  safeEqual_: (a: unknown, b: unknown) => boolean
  doPost: (event: { postData: { contents: string } }) => ScriptReply
}

const SCRIPT_SECRET = 'synthetic-script-secret'

/**
 * Runs the Apps Script source in a sandbox. The source is the TRACKED fixture
 * `contact-intake.fixture.gs` next to this test (byte-identical to
 * docs/reference/contact-intake.gs, the deployment reference, and to the source
 * deployed in the "WebSellPro Contact Intake — Production" Apps Script project;
 * the deployed copy additionally sets SHEET_ID_OVERRIDE, which is deliberately
 * not tracked because the spreadsheet id is local-only). Update all copies
 * together — the tests below fail if the fixture drifts from the website contract.
 */
function loadScript(): ScriptContract {
  const source = readFileSync(resolve(process.cwd(), 'src/app/api/contact/contact-intake.fixture.gs'), 'utf8')
  const context = vm.createContext({
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(body: string) {
        return {
          body,
          setMimeType() {
            return this
          },
        }
      },
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(key: string) {
            return key === 'CONTACT_SECRET' ? SCRIPT_SECRET : null
          },
        }
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet() {
        return null
      },
    },
    LockService: {
      getScriptLock() {
        return {
          waitLock() {},
          releaseLock() {},
        }
      },
    },
  })
  vm.runInContext(source, context)
  return context as unknown as ScriptContract
}

const validBody = {
  submissionId: 'WSP-ABCDEFGHIJKL',
  name: 'Test Person',
  email: 'test@example.com',
  phone: '+919876543210',
  businessName: 'Test Studio',
  businessCategory: 'Cafe or restaurant',
  service: 'New website',
  message: 'Synthetic contract test.',
  consent: `Yes — ${CONSENT_VERSION}`,
  leadStatus: 'New',
  source: 'websellpro-agency-contact',
}

function post(body: Record<string, unknown>) {
  const reply = loadScript().doPost({
    postData: { contents: JSON.stringify({ ...body, secret: SCRIPT_SECRET }) },
  })
  return JSON.parse(reply.body) as Record<string, unknown>
}

describe('Apps Script intake contract', () => {
  it('uses the same business categories as the route', () => {
    expect(loadScript().BUSINESS_CATEGORIES).toEqual([...BUSINESS_CATEGORIES])
  })

  it('uses the same services as the route', () => {
    expect(loadScript().SERVICES_REQUIRED).toEqual([...SERVICES_REQUIRED])
  })

  it('uses the same consent version as the route', () => {
    expect(loadScript().CONSENT_VERSION).toBe(CONSENT_VERSION)
  })

  it('pins the consent version to the 2026-12-20 policy revision', () => {
    // The /privacy-policy page stamps privacy-2026-12-20; the consent record must
    // identify the policy the visitor actually saw. Bump this only with the policy.
    expect(CONSENT_VERSION).toBe('privacy-2026-12-20')
  })

  it('accepts a valid route payload through the second validation wall', () => {
    expect(post(validBody)).toEqual({ ok: false, error: 'no_sheet' })
  })

  it('accepts the legacy transition consent version at the second validation wall', () => {
    // The site was redeployed with privacy-2026-12-20, but an older build may still
    // send privacy-2026-10-31 during the rollout. Both are real policy versions.
    expect(post({ ...validBody, consent: 'Yes — privacy-2026-10-31' })).toEqual({
      ok: false,
      error: 'no_sheet',
    })
  })

  it('rejects a missing consent value at the second validation wall', () => {
    expect(post({ ...validBody, consent: '' })).toEqual({ ok: false, error: 'invalid' })
  })

  it('agrees with the route on the exact consent string (version-mismatch guard)', () => {
    // The route builds `Yes — ${CONSENT_VERSION}`; the script must accept exactly
    // that string. A frontend/backend version drift fails this test, not production.
    const routeConsent = `Yes — ${CONSENT_VERSION}`
    expect(loadScript().CONSENT_VERSION).toBe(CONSENT_VERSION)
    expect(post({ ...validBody, consent: routeConsent })).toEqual({ ok: false, error: 'no_sheet' })
  })

  it.each([
    ['category', { businessCategory: 'Invalid category' }],
    ['service', { service: 'Invalid service' }],
    ['phone', { phone: '123' }],
    ['consent', { consent: 'Yes — privacy-2000-01-01' }],
  ])('rejects an invalid %s at the second validation wall', (_field, override) => {
    expect(post({ ...validBody, ...override })).toEqual({ ok: false, error: 'invalid' })
  })

  it('never treats a missing configured secret as a matching literal', () => {
    expect(loadScript().safeEqual_('null', null)).toBe(false)
    expect(loadScript().safeEqual_('undefined', undefined)).toBe(false)
  })
})
