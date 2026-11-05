import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import LegalPage from '@/components/primitives/LegalPage'
import { siteConfig } from '@/lib/site'

export const metadata: Metadata = pageMeta(
  'Privacy',
  'What we collect, why, and how to have it removed.',
  '/privacy',
)

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      lead="Short, because we collect very little. If you have a question this does not answer, email us and you will get a real reply."
      updated="17 October 2026"
      clauses={[
        {
          heading: 'What we collect',
          body: 'What you give us: your name, email address, business name, phone or WhatsApp number, type of business, the service you are interested in, and your message, when you use the contact form or write to us directly. With the form we also keep a reference number, the page you first arrived on, the website that sent you (its host name only) and any campaign tags in the link you followed, so we know which of our channels is working. There is no account to create. We ask you to tick a box agreeing to us using these details to reply; that agreement is stored with the enquiry.',
        },
        {
          heading: 'Why we use it',
          body: 'To reply to you and to carry out work you have asked us to do. We do not add you to a marketing list, and we do not sell or share your details with anyone for their own purposes.',
        },
        {
          heading: 'Where it goes',
          body: 'Form submissions are delivered to our own systems and to a spreadsheet we control. Our site is hosted on Vercel, which processes standard request data under its own privacy terms. To stop spam, the form briefly holds the sending IP address in memory (minutes, never stored) to limit repeat submissions.',
        },
        {
          heading: 'Cookies and analytics',
          body: process.env.NEXT_PUBLIC_GA_ID
            ? 'No advertising cookies. If you accept the banner, Google Analytics 4 sets cookies to count visits and pages viewed (IP addresses anonymised). If you decline, nothing is loaded. To change your answer, clear this site’s data in your browser and the banner returns.'
            : 'This site sets no tracking or advertising cookies and runs no analytics. If we add analytics later, this page will be updated before it goes live, not after.',
        },
        {
          heading: 'How long we keep it',
          body: 'Enquiries that do not become projects are kept while they are still useful to answer, and deleted on request. Project records are kept for as long as we have a working relationship and a reasonable period afterwards.',
        },
        {
          heading: 'Your rights',
          body: `Ask us for a copy of what we hold, a correction, or deletion, and we will do it. Email ${siteConfig.contact.email} and say what you want; you do not need to give a reason.`,
        },
      ]}
    />
  )
}
