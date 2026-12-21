import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (relative: string) => readFileSync(join(process.cwd(), relative), 'utf8')
const whatsappPath = join(process.cwd(), 'src/app/whatsapp/page.tsx')
const whatsapp = existsSync(whatsappPath) ? readFileSync(whatsappPath, 'utf8') : ''
const contact = read('src/app/contact/page.tsx')
const form = read('src/components/contact/ContactForm.tsx')
const footer = read('src/components/layout/Footer.tsx')
const sitemap = read('src/app/sitemap.ts')

describe('contact experience separation', () => {
  it('restores the WhatsApp-first experience on its own route', () => {
    expect(existsSync(whatsappPath)).toBe(true)
    expect(whatsapp).toContain('EnquiryJourney')
    expect(whatsapp).toContain('<Suspense')
    expect(whatsapp).toContain("breadcrumb('WhatsApp', '/whatsapp')")
    expect(whatsapp).toContain("'/whatsapp'")
    expect(whatsapp).not.toContain('ContactForm')
  })

  it('keeps every WhatsApp action out of the written enquiry experience', () => {
    expect(contact).toContain('ContactForm')
    expect(contact).not.toContain('EnquiryJourney')
    expect(contact).not.toContain('wa.me')
    expect(contact).not.toContain('mailto:')
    expect(contact).not.toContain('tel:')
    expect(form).not.toContain('wa.me')
    expect(form).not.toContain('api.whatsapp.com')
    expect(form).not.toContain('mailto:')
  })

  it('makes the separate WhatsApp route discoverable globally', () => {
    expect(footer).toMatch(/\/whatsapp/)
    expect(sitemap).toMatch(/\/whatsapp/)
  })
})
