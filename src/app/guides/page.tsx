import type { Metadata } from 'next'
import Link from 'next/link'
import { pageMeta } from '@/lib/meta'
import PageHeader from '@/components/primitives/PageHeader'
import { Eyebrow, Heading, Section, Text, TextLink } from '@/components/primitives'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

const PATH = '/guides'

/**
 * One entry per published guide. The page renders the first as the featured
 * card and any later entries in the grid below, so a new guide is one object
 * here, not a redesign.
 *
 * Only facts that exist: no reading time, author credentials or article counts
 * until there is real content to support them.
 */
type Guide = {
  href: string
  title: string
  description: string
  category: string
  meta: string
}

const GUIDES: readonly Guide[] = [
  {
    href: '/guides/website-development-cost-in-india',
    title: 'Website Development Cost in India: A Practical Budget for Small Businesses',
    description:
      'What drives website cost for a small business in India: pages, design, content, forms, integrations, domain, hosting and upkeep. With the three common website shapes, a cost-planning checklist and the questions to ask an agency before you hire.',
    category: 'Pricing & scope',
    meta: 'Long-form guide · December 2026',
  },
]

export const metadata: Metadata = pageMeta(
  'Guides & Insights',
  'Practical guides on website cost, scope and decisions for small businesses in India — written from what we can actually verify.',
  PATH,
)

export default function GuidesPage() {
  const [featured, ...more] = GUIDES

  return (
    <>
      <JsonLd data={breadcrumb('Guides', PATH)} />
      <PageHeader
        eyebrow="Guides"
        heading="Guides & Insights"
        lead="Plain-English notes on what a website costs, what you are actually buying, and how to compare a quote before you pay anyone. We write only what we can stand behind."
      />

      <Section>
        <Eyebrow>Featured guide</Eyebrow>
        <article className="mt-8 overflow-hidden rounded-md border border-rule bg-paper-raised transition-colors duration-[160ms] hover:border-rule-strong motion-reduce:transition-none">
          <div className="grid gap-8 p-6 md:p-10 lg:grid-cols-12 lg:items-end lg:gap-12">
            <div className="lg:col-span-8">
              <p className="text-label font-medium uppercase tracking-[0.16em] text-accent">
                {featured.category}
              </p>
              <Heading level={2} size="l" className="mt-5">
                <Link
                  href={featured.href}
                  className="underline decoration-transparent decoration-2 underline-offset-8 transition-[text-decoration-color] duration-[160ms] hover:decoration-accent motion-reduce:transition-none"
                >
                  {featured.title}
                </Link>
              </Heading>
              <Text muted className="mt-5">
                {featured.description}
              </Text>
              <div className="mt-8">
                <TextLink href={featured.href}>Read guide</TextLink>
              </div>
            </div>
            <div className="border-t border-rule pt-5 lg:col-span-3 lg:col-start-10 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <p className="text-small text-ink-muted">{featured.meta}</p>
              <p className="mt-3 text-small text-ink-muted">
                Written by the WebSellPro studio team.
              </p>
            </div>
          </div>
        </article>

        {more.length > 0 && (
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {more.map((guide) => (
              <article key={guide.href} className="rounded-md border border-rule bg-paper-raised p-6 md:p-8">
                <p className="text-label font-medium uppercase tracking-[0.16em] text-accent">
                  {guide.category}
                </p>
                <Heading level={2} size="m" className="mt-4">
                  <Link href={guide.href} className="underline decoration-transparent underline-offset-8 hover:decoration-accent">
                    {guide.title}
                  </Link>
                </Heading>
                <Text muted size="small" className="mt-4">
                  {guide.description}
                </Text>
                <div className="mt-6">
                  <TextLink href={guide.href}>Read guide</TextLink>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-16 border-t border-rule pt-8">
          <Text muted size="small">
            New guides are added here as they are published. Need an answer now?{' '}
            <TextLink href="/contact">Tell us what the site has to do</TextLink> and we will reply in
            our own words.
          </Text>
        </div>
      </Section>
    </>
  )
}
