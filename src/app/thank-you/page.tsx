import type { Metadata } from 'next'
import PageHeader from '@/components/primitives/PageHeader'
import { Section, Text, TextLink } from '@/components/primitives'
import { siteConfig } from '@/lib/site'
import ThankYouRef from '@/components/contact/ThankYouRef'

// Reached only after a successful form submission: kept out of search and the sitemap.
// A page view here is the "form submitted" key event in Google Analytics.
export const metadata: Metadata = {
  title: 'Message received',
  description: 'Your message reached us. Here is what happens next.',
  robots: { index: false, follow: false },
}

export default function ThankYouPage() {
  return (
    <>
      <PageHeader
        eyebrow="Message received"
        heading="Thank you — it reached us."
        lead="We read every message ourselves and reply in our own words, usually within a working day."
      />
      <Section>
        <Text className="measure">
          If it is urgent, call or WhatsApp {siteConfig.contact.phone}. In the meantime, the ten
          sites on our work page are the best preview of what we would build for you.
        </Text>
        <ThankYouRef />
        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
          <TextLink href="/work">See the work</TextLink>
          <TextLink href="/">Back to the homepage</TextLink>
        </div>
      </Section>
    </>
  )
}
