import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import EnquiryJourney from '@/components/studio/EnquiryJourney'
import PageHeader from '@/components/primitives/PageHeader'
import { Eyebrow, Section, Text } from '@/components/primitives'
import { siteConfig } from '@/lib/site'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'
import { Suspense } from 'react'

export const metadata: Metadata = pageMeta(
  'WhatsApp',
  'Tell us what the site has to do with our four-step guided WhatsApp message. No call required to get a quote.',
  '/whatsapp',
)

/**
 * The WhatsApp-first page recovered from the committed pre-redesign contact page.
 * Its direct action is the visitor's own wa.me link in EnquiryJourney, built from the single
 * published `siteConfig.contact.whatsappNumber`. The written enquiry form stays on /contact.
 */
function EnquiryJourneyWrapper() {
  return (
    <Suspense fallback={<div className="s-glass p-6 md:p-8" data-enquiry>Loading…</div>}>
      <EnquiryJourney
        headingLevel={2}
        contact={{
          whatsappNumber: siteConfig.contact.whatsappNumber,
          email: siteConfig.contact.email,
          phone: siteConfig.contact.phone,
          phoneHref: siteConfig.contact.phoneHref,
        }}
      />
    </Suspense>
  )
}

export default function WhatsAppPage() {
  return (
    <>
      <JsonLd data={breadcrumb('WhatsApp', '/whatsapp')} />
      <PageHeader
        eyebrow="WhatsApp"
        heading="Tell us what the site has to do."
        lead="Answer four short questions and we will prepare your message. It opens in WhatsApp, where you read it, change it if you like, and press Send yourself. No call required to get a quote."
      />

      <Section>
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <EnquiryJourneyWrapper />
          </div>

          <div className="lg:col-span-4 lg:col-start-9">
            <Eyebrow>Or go direct</Eyebrow>
            <ul className="mt-6 space-y-5">
              <li>
                <p className="text-small text-ink-muted">Email</p>
                <a
                  href={`mailto:${siteConfig.contact.email}`}
                  className="text-body text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                >
                  {siteConfig.contact.email}
                </a>
              </li>
              <li>
                <p className="text-small text-ink-muted">Phone</p>
                <a
                  href={siteConfig.contact.phoneHref}
                  className="text-body text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                >
                  {siteConfig.contact.phone}
                </a>
              </li>
              <li>
                <p className="text-small text-ink-muted">Instagram</p>
                <a
                  href={siteConfig.links.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-body text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                >
                  {siteConfig.links.instagramHandle}
                </a>
              </li>
              <li>
                <p className="text-small text-ink-muted">Based in</p>
                <p className="text-body text-ink-body">{siteConfig.contact.location}</p>
              </li>
            </ul>

            <Text muted size="small" className="mt-10">
              We reply in our own words, usually within a working day. A chat started here stays in
              WhatsApp; it does not create a written enquiry.
            </Text>
          </div>
        </div>
      </Section>
    </>
  )
}
