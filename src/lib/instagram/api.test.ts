import { describe, expect, it, vi } from 'vitest'
import { graphUrl, sendMessage, validateContainerPayload } from './api'
import { GRAPH_BASE } from './config'

describe('graphUrl', () => {
  it('always resolves relative to the fixed Graph origin and never passes an absolute URL through', () => {
    expect(graphUrl('/me')).toBe(`${GRAPH_BASE}/me`)
    expect(graphUrl('me/media?fields=id')).toBe(`${GRAPH_BASE}/me/media?fields=id`)
    expect(graphUrl('https://evil.example/path')).toBe(`${GRAPH_BASE}/https://evil.example/path`)
  })
})

describe('validateContainerPayload', () => {
  it('accepts a 2200-character multi-byte caption', () => {
    const caption = 'é'.repeat(2200) // 4400 UTF-8 bytes, but 2200 characters
    const result = validateContainerPayload({ image_url: 'https://example.com/a.jpg', caption })
    expect(result.ok).toBe(true)
    expect(Buffer.byteLength(caption, 'utf8')).toBeGreaterThan(2200)
  })

  it('rejects a caption over 2200 characters', () => {
    const result = validateContainerPayload({
      image_url: 'https://example.com/a.jpg',
      caption: 'a'.repeat(2201),
    })
    expect(result).toMatchObject({ ok: false })
  })

  it('accepts a carousel container without a media url', () => {
    expect(validateContainerPayload({ media_type: 'CAROUSEL', children: '1,2' }).ok).toBe(true)
  })

  it('rejects a carousel without children', () => {
    expect(validateContainerPayload({ media_type: 'CAROUSEL' }).ok).toBe(false)
  })

  it('rejects a video without media_type and unknown parameters', () => {
    expect(validateContainerPayload({ video_url: 'https://example.com/a.mp4' }).ok).toBe(false)
    expect(
      validateContainerPayload({ image_url: 'https://example.com/a.jpg', access_token: 'x' }).ok,
    ).toBe(false)
  })

  it('serialises object parameters as JSON', () => {
    const result = validateContainerPayload({
      media_type: 'REELS',
      video_url: 'https://example.com/a.mp4',
      trial_params: { graduation_strategy: 'MANUAL' },
    })
    expect(result.ok).toBe(true)
    expect(result.params.trial_params).toBe('{"graduation_strategy":"MANUAL"}')
  })
})

describe('sendMessage local limit', () => {
  it('rejects over 1000 UTF-8 bytes before loading a token', async () => {
    const load = vi.fn()
    const result = await sendMessage({ load }, 'ig-1', 'psid-1', 'é'.repeat(600))
    expect(result).toMatchObject({ ok: false, reason: 'error', status: 400 })
    expect(load).not.toHaveBeenCalled()
  })
})
