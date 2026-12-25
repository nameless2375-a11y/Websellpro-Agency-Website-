import { GRAPH_BASE } from '@/lib/instagram/config'

export type TemplateErrorCode =
  | 'TEMPLATE_NOT_APPROVED'
  | 'INVALID_PARAMETERS'
  | 'UNSUPPORTED_PARAMETERS'

export class TemplateInputError extends Error {
  constructor(
    public readonly code: TemplateErrorCode,
    message: string,
    public readonly templateStatus?: string,
    public readonly rejectedReason?: string,
  ) {
    super(message)
    this.name = 'TemplateInputError'
  }
}

export class TemplateUpstreamError extends Error {
  constructor(public readonly status: 502 | 503) {
    super('WhatsApp template upstream failed')
    this.name = 'TemplateUpstreamError'
  }
}

export interface WhatsAppTemplateButton {
  type?: string
  text?: string
  url?: string
}

export interface WhatsAppTemplateComponent {
  type?: string
  format?: string
  text?: string
  buttons?: WhatsAppTemplateButton[]
}

export interface WhatsAppTemplate {
  id: string
  name: string
  language: string
  status: string
  rejected_reason?: string
  parameter_format?: 'NAMED' | 'POSITIONAL'
  category?: string
  components?: WhatsAppTemplateComponent[]
}

export interface WhatsAppTemplateList {
  data: WhatsAppTemplate[]
  paging?: { next?: string; previous?: string }
}

export interface ApprovedTemplatePayload {
  messaging_product: 'whatsapp'
  recipient_type: 'individual'
  to: string
  type: 'template'
  template: {
    name: string
    language: { code: string }
    components?: Record<string, unknown>[]
  }
}

const TEMPLATE_FIELDS = 'id,name,language,status,rejected_reason,parameter_format,category,components'

async function graphJson<T>(url: string, accessToken: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new TemplateUpstreamError(503)
  }
  if (!response.ok) throw new TemplateUpstreamError(502)
  return (await response.json()) as T
}

export async function getWhatsAppTemplate(id: string, accessToken: string): Promise<WhatsAppTemplate> {
  const params = new URLSearchParams({ fields: TEMPLATE_FIELDS })
  return graphJson<WhatsAppTemplate>(`${GRAPH_BASE}/${id}?${params}`, accessToken)
}

export async function listWhatsAppTemplates(input: {
  wabaId: string
  accessToken: string
  limit: number
  after?: string
}): Promise<WhatsAppTemplateList> {
  const params = new URLSearchParams({ fields: TEMPLATE_FIELDS, limit: String(input.limit) })
  if (input.after) params.set('after', input.after)
  return graphJson<WhatsAppTemplateList>(
    `${GRAPH_BASE}/${input.wabaId}/message_templates?${params}`,
    input.accessToken,
  )
}

type SendComponent = Record<string, unknown>

function invalid(message: string): never {
  throw new TemplateInputError('INVALID_PARAMETERS', message)
}

function unsupported(message: string): never {
  throw new TemplateInputError('UNSUPPORTED_PARAMETERS', message)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function allowKeys(value: Record<string, unknown>, allowed: string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) invalid('Unexpected template component field')
  }
}

function placeholders(text: string | undefined): string[] {
  return [...(text ?? '').matchAll(/\{\{([a-z0-9_]+|\d+)\}\}/g)].map((match) => match[1])
}

function textParameters(
  value: unknown,
  names: string[],
  format: 'NAMED' | 'POSITIONAL',
): Record<string, unknown>[] {
  if (value === undefined && names.length === 0) return []
  if (!Array.isArray(value) || value.length !== names.length) invalid('Template parameter count mismatch')
  const parsed = value.map((parameter) => {
    if (!isRecord(parameter)) invalid('Invalid template parameter')
    if (parameter.type !== 'text') unsupported('Only text template parameters are supported')
    allowKeys(parameter, ['type', 'text', 'parameter_name'])
    if (typeof parameter.text !== 'string' || parameter.text.length === 0 || parameter.text.length > 1024) {
      invalid('Invalid template parameter text')
    }
    if (format === 'NAMED') {
      if (typeof parameter.parameter_name !== 'string' || !names.includes(parameter.parameter_name)) {
        invalid('Named template parameter mismatch')
      }
    } else if (parameter.parameter_name !== undefined) {
      invalid('Positional parameters must not be named')
    }
    return parameter
  })
  if (format === 'NAMED' && new Set(parsed.map((parameter) => parameter.parameter_name)).size !== parsed.length) {
    invalid('Duplicate named template parameter')
  }
  return parsed
}

function validateTextComponent(
  component: SendComponent,
  templateText: string | undefined,
  format: 'NAMED' | 'POSITIONAL',
): SendComponent {
  allowKeys(component, ['type', 'parameters'])
  return {
    type: component.type,
    parameters: textParameters(component.parameters, placeholders(templateText), format),
  }
}

function validateUrlButtonValue(value: string): void {
  // Meta requires URL-button values to be percent-encoded before sending.
  if (/[\s\\|:]|[^\x21-\x7E]/.test(value) || /%(?![0-9a-fA-F]{2})/.test(value)) {
    invalid('URL button parameter must be percent-encoded')
  }
}

function validateButtonComponent(
  component: SendComponent,
  templateComponent: WhatsAppTemplateComponent,
  format: 'NAMED' | 'POSITIONAL',
): SendComponent {
  allowKeys(component, ['type', 'sub_type', 'index', 'parameters'])
  if (component.sub_type !== 'url' || typeof component.index !== 'string' || !/^\d+$/.test(component.index)) {
    unsupported('Only URL button parameters are supported')
  }
  const index = Number(component.index)
  const button = templateComponent.buttons?.[index]
  if (!button || button.type !== 'URL') invalid('Template button index mismatch')
  const names = placeholders(button.url)
  const parameters = textParameters(component.parameters, names, format)
  for (const parameter of parameters) validateUrlButtonValue(parameter.text as string)
  return {
    type: 'button',
    sub_type: 'url',
    index: component.index,
    parameters,
  }
}

function componentKey(component: SendComponent): string {
  if (component.type === 'button') return `button:${String(component.index)}`
  return String(component.type).toLowerCase()
}

export function buildApprovedTemplatePayload(
  template: WhatsAppTemplate,
  to: string,
  components: unknown,
): ApprovedTemplatePayload {
  if (template.status !== 'APPROVED') {
    throw new TemplateInputError(
      'TEMPLATE_NOT_APPROVED',
      'WhatsApp template is not approved for sending',
      template.status,
      template.rejected_reason,
    )
  }
  if (!template.name || !template.language || !Array.isArray(components)) {
    invalid('Invalid template or components')
  }

  const format = template.parameter_format ?? 'POSITIONAL'
  const templateComponents = template.components ?? []
  const provided = new Map<string, SendComponent>()
  for (const value of components) {
    if (!isRecord(value) || typeof value.type !== 'string') invalid('Invalid template component')
    const key = componentKey(value)
    if (provided.has(key)) invalid('Duplicate template component')
    provided.set(key, value)
  }

  const expected = new Set<string>()
  for (const component of templateComponents) {
    const type = component.type?.toLowerCase()
    if ((type === 'header' || type === 'body') && placeholders(component.text).length > 0) {
      expected.add(type)
    }
    if (type === 'buttons') {
      component.buttons?.forEach((button, index) => {
        if (button.type === 'URL' && placeholders(button.url).length > 0) expected.add(`button:${index}`)
      })
    }
  }

  const validated: SendComponent[] = []
  for (const component of provided.values()) {
    const type = component.type
    if (type !== 'header' && type !== 'body' && type !== 'button') invalid('Unexpected template component')
    if (type === 'button') {
      const templateComponent = templateComponents.find((item) => item.type?.toLowerCase() === 'buttons')
      if (!templateComponent) invalid('Unexpected template button')
      validated.push(validateButtonComponent(component, templateComponent, format))
      continue
    }
    const templateComponent = templateComponents.find((item) => item.type?.toLowerCase() === type)
    if (!templateComponent) invalid('Unexpected template component')
    validated.push(validateTextComponent(component, templateComponent.text, format))
  }

  for (const key of expected) {
    if (!provided.has(key)) invalid('Missing template parameters')
  }

  const templatePayload: ApprovedTemplatePayload['template'] = {
    name: template.name,
    language: { code: template.language },
  }
  if (validated.length > 0) templatePayload.components = validated

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: templatePayload,
  }
}
