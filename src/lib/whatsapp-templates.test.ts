import { describe, expect, it } from 'vitest'
import { buildApprovedTemplatePayload, type WhatsAppTemplate } from './whatsapp-templates'

const template: WhatsAppTemplate = {
  id: '123',
  name: 'order_update',
  language: 'en_US',
  status: 'APPROVED',
  parameter_format: 'POSITIONAL',
  components: [
    { type: 'HEADER', format: 'TEXT', text: 'Hello {{1}}' },
    { type: 'BODY', text: 'Order {{1}} is {{2}}' },
    {
      type: 'BUTTONS',
      buttons: [{ type: 'URL', text: 'Track', url: 'https://example.com/orders/{{1}}' }],
    },
  ],
}

const components: Array<Record<string, unknown>> = [
  { type: 'header', parameters: [{ type: 'text', text: 'Smeet' }] },
  { type: 'body', parameters: [{ type: 'text', text: 'A-42' }, { type: 'text', text: 'shipped' }] },
  {
    type: 'button',
    sub_type: 'url',
    index: '0',
    parameters: [{ type: 'text', text: 'A-42' }],
  },
]

describe('buildApprovedTemplatePayload', () => {
  it('builds a positional template payload with header, body and URL button parameters', () => {
    const payload = buildApprovedTemplatePayload(template, '919000000000', components)
    expect(payload).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '919000000000',
      type: 'template',
      template: {
        name: 'order_update',
        language: { code: 'en_US' },
        components,
      },
    })
  })

  it('builds a named-parameter payload and omits components when no values are needed', () => {
    const named: WhatsAppTemplate = {
      ...template,
      parameter_format: 'NAMED',
      components: [{ type: 'BODY', text: 'Order {{order_number}} is {{state}}' }],
    }
    const namedComponents = [{
      type: 'body',
      parameters: [
        { type: 'text', parameter_name: 'order_number', text: 'A-42' },
        { type: 'text', parameter_name: 'state', text: 'shipped' },
      ],
    }]
    expect(buildApprovedTemplatePayload(named, '919000000000', namedComponents).template.components)
      .toEqual(namedComponents)

    const staticTemplate = { ...template, components: [{ type: 'BODY', text: 'Your order shipped' }] }
    expect(buildApprovedTemplatePayload(staticTemplate, '919000000000', []).template)
      .toEqual({ name: 'order_update', language: { code: 'en_US' } })
  })

  it('accepts named parameters in any order', () => {
    const named: WhatsAppTemplate = {
      ...template,
      parameter_format: 'NAMED',
      components: [{ type: 'BODY', text: 'Order {{order_number}} is {{state}}' }],
    }
    const reversed = [{
      type: 'body',
      parameters: [
        { type: 'text', parameter_name: 'state', text: 'shipped' },
        { type: 'text', parameter_name: 'order_number', text: 'A-42' },
      ],
    }]
    expect(buildApprovedTemplatePayload(named, '919000000000', reversed).template.components)
      .toEqual(reversed)
  })

  it.each(['PENDING', 'REJECTED', 'PAUSED', 'DISABLED', 'ARCHIVED'])(
    'blocks a template whose current status is %s',
    (status) => {
      expect(() => buildApprovedTemplatePayload({ ...template, status }, '919000000000', components))
        .toThrowError(expect.objectContaining({ code: 'TEMPLATE_NOT_APPROVED', templateStatus: status }))
    },
  )

  it('includes the rejected reason in approval failures', () => {
    expect(() => buildApprovedTemplatePayload(
      { ...template, status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' },
      '919000000000',
      components,
    )).toThrowError(expect.objectContaining({ rejectedReason: 'INVALID_FORMAT' }))
  })

  it('rejects missing positional values', () => {
    const missing = components.map((component) => ({ ...component }))
    missing[1] = { type: 'body', parameters: [{ type: 'text', text: 'A-42' }] }
    expect(() => buildApprovedTemplatePayload(template, '919000000000', missing))
      .toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))
  })

  it('rejects unknown named parameters and positional parameter names', () => {
    const named: WhatsAppTemplate = {
      ...template,
      parameter_format: 'NAMED',
      components: [{ type: 'BODY', text: 'Order {{order_number}}' }],
    }
    expect(() => buildApprovedTemplatePayload(named, '919000000000', [{
      type: 'body',
      parameters: [{ type: 'text', parameter_name: 'unexpected', text: 'A-42' }],
    }])).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))

    expect(() => buildApprovedTemplatePayload(
      { ...template, components: [{ type: 'BODY', text: 'Order {{1}}' }] },
      '919000000000',
      [{ type: 'body', parameters: [{ type: 'text', parameter_name: '1', text: 'A-42' }] }],
    )).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))
  })

  it('rejects components and parameter fields that are not in the template contract', () => {
    expect(() => buildApprovedTemplatePayload(template, '919000000000', [
      ...components,
      { type: 'footer', parameters: [{ type: 'text', text: 'extra' }] },
    ])).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))

    expect(() => buildApprovedTemplatePayload(template, '919000000000', [{
      type: 'body',
      parameters: [{ type: 'text', text: 'A-42', unexpected: true }, { type: 'text', text: 'shipped' }],
    }])).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))
  })

  it('rejects unencoded URL button values and unsupported media parameters', () => {
    const badUrl = components.map((component) => ({ ...component }))
    badUrl[2] = {
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: 'Gonçalves' }],
    }
    expect(() => buildApprovedTemplatePayload(template, '919000000000', badUrl))
      .toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETERS' }))

    expect(() => buildApprovedTemplatePayload(template, '919000000000', [{
      type: 'header',
      parameters: [{ type: 'image', image: { link: 'https://example.com/a.png' } }],
    }])).toThrowError(expect.objectContaining({ code: 'UNSUPPORTED_PARAMETERS' }))
  })
})
