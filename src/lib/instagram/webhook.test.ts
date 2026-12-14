import { describe, expect, it } from 'vitest'
import { parseInstagramWebhook } from './webhook'

function commentEvent(commentId = 'comment.17841234567890123') {
  return {
    object: 'instagram',
    entry: [
      {
        id: '17841234567890123',
        changes: [
          {
            field: 'comments',
            value: {
              media: { id: '17999999999999999' },
              comments: [
                {
                  id: commentId,
                  text: 'Great post!',
                  timestamp: '1765000000',
                  user: { username: 'synthetic_user' },
                },
              ],
            },
          },
        ],
      },
    ],
  }
}

describe('parseInstagramWebhook', () => {
  it('parses a comment event with its identifiers', () => {
    const result = parseInstagramWebhook(commentEvent())
    if (!('events' in result)) throw new Error('expected valid payload')
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({
      eventType: 'comment',
      field: 'comments',
      objectId: 'comment.17841234567890123',
      providerTimestamp: 1765000000,
    })
    expect(result.events[0].dedupeKey).toMatch(/^[0-9a-f]{64}$/)
  })

  it('gives one comment the same identity on retry regardless of key order', () => {
    const value = commentEvent().entry[0].changes[0].value
    const first = parseInstagramWebhook({
      object: 'instagram',
      entry: [{ id: 'WABA', changes: [{ field: 'comments', value }] }],
    })
    const reordered = {
      comments: value.comments,
      media: value.media,
    }
    const second = parseInstagramWebhook({
      object: 'instagram',
      entry: [{ id: 'WABA', changes: [{ field: 'comments', value: reordered }] }],
    })
    if (!('events' in first) || !('events' in second)) throw new Error('expected valid payloads')
    expect(second.events[0].dedupeKey).toBe(first.events[0].dedupeKey)
  })

  it('parses multiple event types in one delivery', () => {
    const payload = {
      object: 'instagram',
      entry: [
        {
          id: '17841234567890123',
          changes: [
            { field: 'comments', value: commentEvent().entry[0].changes[0].value },
            {
              field: 'mentions',
              value: {
                mentions: [
                  {
                    id: 'mention.17841234567890124',
                    text: '@websellpro.si thanks!',
                    timestamp: '1765000010',
                  },
                ],
              },
            },
          ],
          // Unified Login delivers DMs at entry level, not inside changes.
          messaging: [
            {
              timestamp: '1765000020',
              sender: { id: 'psid.17841234567890126' },
              recipient: { id: '17841234567890123' },
              message: { mid: 'mid.17841234567890125', text: 'Hello' },
            },
          ],
        },
      ],
    }
    const result = parseInstagramWebhook(payload)
    if (!('events' in result)) throw new Error('expected valid payload')
    expect(result.events.map((e) => e.eventType)).toEqual(['comment', 'mention', 'message'])
    expect(result.events[2].accountId).toBe('17841234567890123')
    expect(result.events[2].objectId).toBe('mid.17841234567890125')
  })

  it('stores unrecognised change fields as other events', () => {
    const result = parseInstagramWebhook({
      object: 'instagram',
      entry: [{ id: '17841234567890123', changes: [{ field: 'account_update', value: { event: 'VERIFIED' } }] }],
    })
    if (!('events' in result)) throw new Error('expected valid payload')
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({ eventType: 'other', field: 'account_update' })
  })

  it('gives an other event the same identity regardless of key order', () => {
    const first = parseInstagramWebhook({
      object: 'instagram',
      entry: [{ id: '1', changes: [{ field: 'account_update', value: { a: 1, b: { c: 2, d: 3 } } }] }],
    })
    const second = parseInstagramWebhook({
      object: 'instagram',
      entry: [{ id: '1', changes: [{ field: 'account_update', value: { b: { d: 3, c: 2 }, a: 1 } }] }],
    })
    if (!('events' in first) || !('events' in second)) throw new Error('expected valid payloads')
    expect(second.events[0].dedupeKey).toBe(first.events[0].dedupeKey)
  })

  it('gives an id-less comment the same identity regardless of key order', () => {
    const build = (comment: Record<string, unknown>) =>
      parseInstagramWebhook({
        object: 'instagram',
        entry: [{ id: '1', changes: [{ field: 'comments', value: { comments: [comment] } }] }],
      })
    const first = build({ text: 'hello', user: { username: 'synthetic_user', id: '2' } })
    const second = build({ user: { id: '2', username: 'synthetic_user' }, text: 'hello' })
    if (!('events' in first) || !('events' in second)) throw new Error('expected valid payloads')
    expect(first.events[0].objectId).toBeNull()
    expect(second.events[0].dedupeKey).toBe(first.events[0].dedupeKey)
  })

  it.each([
    ['null', null],
    ['a string', 'hello'],
    ['a foreign object', { object: 'page', entry: [] }],
    ['missing entry', { object: 'instagram' }],
    ['empty entry', { object: 'instagram', entry: [] }],
  ])('rejects %s', (_label, payload) => {
    expect(parseInstagramWebhook(payload)).toEqual({ ok: false })
  })

  it('parses the Unified Login comment shape (comment_id, from, media)', () => {
    const result = parseInstagramWebhook({
      object: 'instagram',
      entry: [
        {
          id: '17841234567890123',
          time: 1765000000,
          changes: [
            {
              field: 'comments',
              value: {
                from: { id: 'psid-1', username: 'synthetic_customer' },
                comment_id: 'comment-1',
                text: 'Do you deliver?',
                media: { id: 'media-1', media_product_type: 'FEED' },
              },
            },
          ],
        },
      ],
    })
    if (!('events' in result)) throw new Error('expected valid payload')
    expect(result.events[0]).toMatchObject({
      eventType: 'comment',
      accountId: '17841234567890123',
      objectId: 'comment-1',
      field: 'comments',
    })
  })

  it('parses entry-level messaging reactions and seen events', () => {
    const result = parseInstagramWebhook({
      object: 'instagram',
      entry: [
        {
          id: '17841234567890123',
          messaging: [
            {
              sender: { id: 'psid-1' },
              recipient: { id: '17841234567890123' },
              timestamp: 1765000000,
              reaction: { mid: 'mid-1', action: 'react', reaction: 'love' },
            },
            {
              sender: { id: 'psid-1' },
              recipient: { id: '17841234567890123' },
              timestamp: 1765000001,
              read: { mid: 'mid-1' },
            },
          ],
        },
      ],
    })
    if (!('events' in result)) throw new Error('expected valid payload')
    expect(result.events.map((event) => event.eventType)).toEqual(['message_reaction', 'message_seen'])
    expect(result.events[0].objectId).toBe('mid-1')
  })

  it('rejects an entry with neither changes nor messaging', () => {
    expect(
      parseInstagramWebhook({ object: 'instagram', entry: [{ id: '1', time: 1765000000 }] }),
    ).toEqual({ ok: false })
  })
})
