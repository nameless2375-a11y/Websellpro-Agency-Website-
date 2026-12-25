import { describe, expect, it } from 'vitest'
import { checkFounderMutation } from './csrf'

function req(
  method: string,
  headers: Record<string, string>,
  host = 'www.websellpro.si',
) {
  return { method, headers: new Headers(headers), host }
}

const SAME_ORIGIN = { origin: 'https://www.websellpro.si' }

describe('checkFounderMutation', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('allows safe method %s without Origin (read-only)', (method) => {
    expect(checkFounderMutation(req(method, {}))).toEqual({ ok: true })
  })

  it('allows a same-origin JSON mutation', () => {
    expect(
      checkFounderMutation(
        req('POST', { ...SAME_ORIGIN, 'content-type': 'application/json', 'content-length': '12' }),
      ),
    ).toEqual({ ok: true })
  })

  it('allows a same-origin body-less mutation (sync/disconnect shape)', () => {
    expect(checkFounderMutation(req('POST', { ...SAME_ORIGIN }))).toEqual({ ok: true })
  })

  it('allows application/json with charset', () => {
    expect(
      checkFounderMutation(
        req('PATCH', {
          ...SAME_ORIGIN,
          'content-type': 'application/json; charset=utf-8',
          'content-length': '2',
        }),
      ),
    ).toEqual({ ok: true })
  })

  it('rejects a foreign origin', () => {
    expect(checkFounderMutation(req('POST', { origin: 'https://evil.example.com' }))).toEqual({
      ok: false,
      reason: 'origin-mismatch',
    })
  })

  it('rejects a missing Origin on a mutation', () => {
    expect(checkFounderMutation(req('POST', {}))).toEqual({ ok: false, reason: 'missing-origin' })
  })

  it.each(['null', 'not a url', '://bad'])('rejects malformed Origin %j', (origin) => {
    expect(checkFounderMutation(req('POST', { origin }))).toEqual({
      ok: false,
      reason: 'malformed-origin',
    })
  })

  it('rejects when the Origin host does not match the request Host', () => {
    expect(
      checkFounderMutation(req('POST', { origin: 'https://www.websellpro.si' }, 'preview.example.com')),
    ).toEqual({ ok: false, reason: 'origin-mismatch' })
  })

  it('rejects a non-JSON content type when a body is present', () => {
    expect(
      checkFounderMutation(
        req('POST', { ...SAME_ORIGIN, 'content-type': 'text/plain', 'content-length': '5' }),
      ),
    ).toEqual({ ok: false, reason: 'bad-content-type' })
  })

  it('matches hosts case-insensitively including port (localhost dev)', () => {
    expect(
      checkFounderMutation(
        req('POST', { origin: 'http://LocalHost:3000' }, 'localhost:3000'),
      ),
    ).toEqual({ ok: true })
  })
})
