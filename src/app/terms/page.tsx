import type { Metadata } from 'next'
import Link from 'next/link'
import { pageMeta } from '@/lib/meta'
import LegalPage from '@/components/primitives/LegalPage'
import { siteConfig } from '@/lib/site'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

export const metadata: Metadata = pageMeta(
  'Terms of Service',
  'Engagement terms: build-before-you-buy, payment on approval, timelines, ownership of code and repository, portfolio permission, integration use, and liability limits.',
  '/terms',
)

const email = siteConfig.contact.email

export default function TermsPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Terms of Service', '/terms')} />
      <LegalPage
        title="Terms of Service"
        lead="The working rules of an engagement, in plain language. These terms apply to this website and to the work we do for you."
        updated="20 December 2026 (terms-2026-12-20)"
        clauses={[
        {
          heading: 'Accepting these terms',
          body: 'By using this website, sending us an enquiry, or engaging us for work, you agree to these terms. If you do not agree with them, please do not use the site or our services. Anything specific to your project is set out in its own proposal, which takes precedence over this page.',
        },
        {
          heading: 'What we do',
          body: 'Website design, front-end development, and the deployment work that gets a site live. Engaging us means agreeing to these terms alongside whatever your project proposal says.',
        },
        {
          heading: 'Build before you buy',
          body: 'We build the site before asking for full payment. You get to review the completed, working site and request revisions before any invoice is due. If you decide not to proceed at that point, you owe nothing and we keep the code.',
        },
        {
          heading: 'Payment',
          body: 'Due on your approval of the completed work, on the terms set out in your proposal. Third-party costs you would pay anyway — domain registration, paid hosting, licensed fonts or stock — are separate and always flagged before they are incurred.',
        },
        {
          heading: 'Timelines',
          body: 'Estimates given in good faith. The common causes of slippage are delayed feedback and third parties we do not control; we will tell you when a date is at risk rather than let it pass quietly.',
        },
        {
          heading: 'Your responsibilities',
          body: 'Give us accurate information and the access you want us to use. If you connect an Instagram or WhatsApp account to our platform, you confirm you are authorised to connect it and to share its data with us, and you keep that authorisation in place. Tell us promptly if your contact details, an account, or a project requirement changes.',
        },
        {
          heading: 'What you own',
          body: 'On full payment, the completed design, the code and the repository are yours, along with the deployment and domain credentials. There is no ongoing licence to us and no retainer required to keep the site online.',
        },
        {
          heading: 'Showing the work',
          body: 'We would like to show your site in our portfolio, and we will ask you before we do. If you say no, or ask us to remove it later, that is the end of it — nothing on our site names a business that has not agreed to be named.',
        },
        {
          heading: 'Third-party platforms and integrations',
          body: (
            <>
              Our site links to and integrates with third-party platforms, including Meta’s
              Instagram and WhatsApp services. Those platforms are separate services with their own
              terms and privacy practices, and we are not responsible for them. Features that depend
              on them — connecting an account, receiving messages, publishing — depend on Meta’s
              authorisation, approvals and API availability; if Meta changes, restricts or disables
              an integration, we cannot guarantee it will keep working. Personal data we collect in
              connection with those integrations is described in our{' '}
              <Link href="/privacy-policy" className="text-accent underline underline-offset-4">
                Privacy Policy
              </Link>
              , not in these terms.
            </>
          ),
        },
        {
          heading: 'Prohibited use',
          body: 'Do not use this site or our services to break the law, infringe someone else’s rights, send unlawful or harmful content, transmit malware, or interfere with the site’s operation or security. Do not attempt to access areas of our systems, other customers’ data, or accounts you are not authorised to use.',
        },
        {
          heading: 'Suspension and termination',
          body: 'You can stop an engagement at the points your proposal describes. We may suspend or stop a service if an engagement cannot responsibly continue — for example, approved work going unpaid, misuse of the service, or a third-party platform cutting off access. If an engagement ends early, what you owe and what happens to the work is governed by your proposal. Connected integrations can be disconnected at any time; see our data deletion page for how.',
        },
        {
          heading: 'Liability',
          body: 'We are not liable for indirect or consequential losses arising from use of the work. Our total liability is limited to the amount paid for the service that gave rise to the claim.',
        },
        {
          heading: 'Changes to these terms',
          body: 'We may update these terms as the service changes; the date above shows the current version. The terms that apply to your project are those in force when your proposal is agreed.',
        },
        {
          heading: 'Contact',
          body: (
            <>
              WebSellPro is a sole proprietorship. Questions about these terms, or about the business
              behind them:{' '}
              <a href={`mailto:${email}`} className="text-accent underline underline-offset-4">
                {email}
              </a>
            </>
          ),
        },
      ]}
    />
    </>
  )
}