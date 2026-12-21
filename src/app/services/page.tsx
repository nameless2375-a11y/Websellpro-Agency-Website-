import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import CTABlock from '@/components/primitives/CTABlock'
import PageHeader from '@/components/primitives/PageHeader'
import Reveal from '@/components/primitives/Reveal'
import { Eyebrow, Heading, Section, Text, TextLink } from '@/components/primitives'
import { CAPABILITIES, ENGAGEMENTS, SERVICES } from '@/lib/content'
import EngagementCard from '@/components/pricing/EngagementCard'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb, servicesGraph, faqPage } from '@/lib/schema'
import {
  serviceIconMap,
  WebsiteDesignIcon,
  PerformanceIcon,
  AccessibilityIcon,
  SEOIcon,
  ProductionReactIcon,
} from '@/components/primitives'

export const metadata: Metadata = pageMeta(
  'Website Design & Development Services in India',
  'Website design and build, rebuilds and rescues, and three clear packages from ₹9,999. Production Next.js sites you own — repository and deployment handed to you at launch.',
  '/services',
)

/** Industries: a quiet line, not nine icon cards. */
const INDUSTRIES = [
  'Cafes',
  'Restaurants',
  'Dental practices',
  'Clinics',
  'Gyms',
  'Salons and spas',
]

/** Service FAQs — real questions from prospective clients, answered honestly. */
const SERVICE_FAQS = [
  {
    q: 'How long does a website design and build take?',
    a: 'Local Launch targets 2–3 weeks and Business Growth 3–4 weeks after we receive the required content and access. Custom Studio is quoted after we review the project. We give a realistic timeline, not an optimistic one to win the work.',
  },
  {
    q: 'What if I need changes after I see the finished site?',
    a: 'Each package includes two consolidated revision rounds within the agreed scope: two sets of changes gathered together and applied during review. Work outside that scope is quoted separately.',
  },
  {
    q: 'Do you use WordPress or a page builder?',
    a: 'No. We build production React applications with Next.js and TypeScript. You get a repository, not a subscription to somebody else\'s editor. Nothing about the site depends on us staying in the picture.',
  },
  {
    q: 'What happens if the site breaks after launch?',
    a: 'You own the repository and the deployment. We hand over every credential. If something breaks, you can fix it yourself, hire us back, or hire anyone who knows React/Next.js. There is no proprietary lock-in.',
  },
  {
    q: 'Can you rebuild my existing site without losing search rankings?',
    a: 'Yes. Content and URL migration without losing search positions is a core part of our rebuilds and rescues service. We audit the current build, map every URL, and implement redirects before the new site goes live.',
  },
  {
    q: 'What is included in Local Launch and Business Growth?',
    a: 'Local Launch (₹9,999) covers up to 5 pages, personalized design on our proven template system, mobile-first build, business content, click-to-call/WhatsApp/map links, basic on-page SEO and Google Business Profile setup assistance. Business Growth (₹19,999) covers up to 8 pages, more extensive customization, business-specific sections, lead capture, FAQs, local SEO foundations and appropriate structured data, plus GA4 and Search Console setup when you provide access. Both include two consolidated revision rounds. Domain, paid hosting and other third-party costs are paid directly by you.',
  },
  {
    q: 'Do you provide ongoing maintenance or support?',
    a: 'We don\'t do mandatory retainers. The repository is yours at handover. If you want ongoing support, we can discuss a separate arrangement, but it is never a condition of the original engagement.',
  },
  {
    q: 'What do you need from me to get started?',
    a: 'A few sentences about the business and what the site has to do is enough for a realistic figure. We\'ll ask for content (text, images, logo) once we agree on scope. No call required to get a quote.',
  },
] as const

function ServiceCard({ service, index }: { service: typeof SERVICES[number]; index: number }) {
  const Icon = serviceIconMap[service.title] || WebsiteDesignIcon
  return (
    <Reveal key={service.title} index={index} className="s-lift bg-paper p-8 md:p-12">
      <div className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="flex items-start gap-4">
            <div className="s-glass p-4 shrink-0" aria-hidden="true">
              <Icon size={28} className="text-accent" />
            </div>
            <Heading level={2} size="m" className="mt-1">
              {service.title}
            </Heading>
          </div>
          <p className="measure mt-5 text-body text-ink-body">{service.body}</p>
        </div>
        <ul className="md:col-span-6 md:col-start-7">
          {service.detail.map((item) => (
            <li key={item} className="border-t border-rule py-4 text-body text-ink-body first:border-t-0 first:pt-0 flex gap-3">
              <span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  )
}

export default function ServicesPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Services', '/services')} />
      <JsonLd data={servicesGraph(SERVICES)} />
      <PageHeader
        eyebrow="Services"
        heading="Three kinds of work, and what each one actually involves."
        lead="We do a narrow set of things properly rather than a broad set adequately. Packages start at ₹9,999, with clear page limits, revision limits and delivery estimates. If what you need is not here, we will say so rather than learn it on your budget."
      />

      <Section>
        <div className="space-y-px overflow-clip rounded-md border border-rule bg-rule">
          {SERVICES.map((service, i) => (
            <ServiceCard key={service.title} service={service} index={i} />
          ))}
        </div>
      </Section>

      <Section>
        <Eyebrow>Website packages</Eyebrow>
        <Heading level={2} className="mt-5">
          Choose the package that fits the work.
        </Heading>
        <Text className="mt-6">
          Local Launch and Business Growth are template-based packages with a fixed scope. Custom
          Studio is a bespoke project quoted after review. Every package includes two consolidated
          revision rounds within the agreed scope.
        </Text>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {ENGAGEMENTS.map((tier) => (
            <EngagementCard key={tier.id} tier={tier} />
          ))}
        </div>
        <div className="mt-8">
          <TextLink href="/pricing">Compare every package detail</TextLink>
        </div>
      </Section>

      <Section tone="sunken">
        <Eyebrow>True of all of it</Eyebrow>
        <Heading level={2} className="mt-5">
          The standards don’t change with the price.
        </Heading>
        <Text size="lead" className="mt-6">
          A template-based package and a Custom Studio project differ in scope and in how much is
          custom. They do not differ in whether the thing is fast, accessible, or yours.
        </Text>

        <div className="mt-14 grid gap-px overflow-clip rounded-md border border-rule bg-rule md:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map((item, i) => {
            const capabilityIcons = [
              ProductionReactIcon,
              PerformanceIcon,
              AccessibilityIcon,
              SEOIcon,
            ]
            const Icon = capabilityIcons[i] || ProductionReactIcon
            return (
              <Reveal key={item.title} index={i} className="s-lift bg-paper p-8 md:p-10">
                <div className="flex items-start gap-4">
                  <div className="s-glass p-3 shrink-0" aria-hidden="true">
                    <Icon size={26} className="text-accent" />
                  </div>
                  <div>
                    <h3 className="font-display text-display-m text-ink">{item.title}</h3>
                    <p className="measure mt-4 text-body text-ink-body">{item.body}</p>
                  </div>
                </div>
              </Reveal>
            )
          })}
        </div>
      </Section>

      <Section>
        <Eyebrow>Where we have built before</Eyebrow>
        <Heading level={2} size="m" className="mt-5">
          Mostly local, service-led businesses.
        </Heading>
        <Text className="mt-6">
          {INDUSTRIES.join(' · ')}. Not a restriction — it is simply where the work has been
          so far, and what our template system already covers well.
        </Text>
        <div className="mt-8 flex flex-wrap gap-4">
          <TextLink href="/pricing">Compare all three packages</TextLink>
          <TextLink href="/work">See the demonstration sites</TextLink>
        </div>
      </Section>

      {/* Service FAQs — common questions answered for each service type. */}
      <Section>
        <Eyebrow>Common questions</Eyebrow>
        <Heading level={2} className="mt-5">
          What people ask before they start.
        </Heading>
        <JsonLd data={faqPage(SERVICE_FAQS)} />
        <dl className="mt-12 space-y-8">
          {SERVICE_FAQS.map((faq, i) => (
            <Reveal key={faq.q} index={i} className="bg-paper p-6 md:p-8 rounded-md border border-rule">
              <dt className="font-display text-display-m text-ink">{faq.q}</dt>
              <dd className="mt-4 text-body text-ink-body">{faq.a}</dd>
            </Reveal>
          ))}
        </dl>
      </Section>

      <CTABlock ctaId="services_cta" />
    </>
  )
}
