import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import ContactForm from '@/components/contact/ContactForm'
import { Eyebrow, Heading, Text } from '@/components/primitives'
import { ENGAGEMENTS } from '@/lib/content'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

export const metadata: Metadata = pageMeta(
  'Contact WebSellPro',
  'Tell us what your website needs to do. Three clear packages start at ₹9,999. A few sentences is enough to begin; no call required.',
  '/contact',
)

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ package?: string }>
}) {
  const { package: packageId } = await searchParams
  const selected = ENGAGEMENTS.find((tier) => tier.id === packageId)
  const packageInterest = selected ? `${selected.kind} — ${selected.price}` : undefined

  return (
    <>
      <JsonLd data={breadcrumb('Contact', '/contact')} />

      <section className="bg-paper pb-16 pt-12 md:pb-24 md:pt-20">
        <div className="container-v2">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-7">
              <Eyebrow data-motion="enter">Website enquiry</Eyebrow>
              <Heading
                level={1}
                size="xl"
                className="mt-6 max-w-3xl"
                data-motion="enter"
                data-motion-delay={90}
              >
                Tell us what your website needs to do.
              </Heading>
              <p className="measure mt-8 text-body-l text-ink-body" data-motion="enter" data-motion-delay={180}>
                A few sentences is enough. We read every enquiry ourselves and reply with an honest
                view of fit, scope and price. Packages start at {ENGAGEMENTS[0].price}; we agree the
                package before any tailored demo work begins.
              </p>
            </div>

            <div className="lg:col-span-4 lg:col-start-9">
              <Eyebrow>What happens next</Eyebrow>
              <ol className="mt-6 border-t border-rule">
                {[
                  ['01', 'You write', 'We reply within one working day.'],
                  ['02', 'We agree scope', 'Package, pages, revisions and price are confirmed.'],
                  ['03', 'We build a preview', 'You open the working site on your own phone.'],
                  ['04', 'You decide', 'We invoice only after you have seen it.'],
                ].map(([n, title, body]) => (
                  <li key={n} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-rule py-5">
                    <span className="font-display text-xl leading-none text-accent">{n}</span>
                    <div>
                      <p className="font-display text-lg leading-tight text-ink">{title}</p>
                      <p className="mt-1 text-small text-ink-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Text muted size="small" className="mt-8">
                No call is needed to get a quote. Optional fields help us reply usefully and can be
                left blank.
              </Text>
            </div>
          </div>

          <div className="mt-16 grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-7">
              <div className="border-t border-rule pt-8">
                <Heading level={2} size="m">Send your enquiry</Heading>
                <Text muted size="small" className="mt-3">
                  Marked fields are required. Everything else is optional.
                </Text>
                <div className="mt-8">
                  <ContactForm packageInterest={packageInterest} />
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 lg:col-start-9">
              <div className="border-t border-rule pt-8">
                <Eyebrow>Price transparency</Eyebrow>
                <ul className="mt-6 space-y-4">
                  {ENGAGEMENTS.map((tier) => (
                    <li key={tier.id} className="flex items-baseline justify-between gap-4 border-b border-rule pb-4">
                      <span className="text-small text-ink-body">{tier.kind}</span>
                      <span className="font-display text-lg text-ink">{tier.price}</span>
                    </li>
                  ))}
                </ul>
                <Text muted size="small" className="mt-6">
                  Full deliverables, page limits and exclusions are on the pricing page.
                </Text>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
