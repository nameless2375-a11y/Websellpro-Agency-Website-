import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import Image from 'next/image'
import CTABlock from '@/components/primitives/CTABlock'
import PageHeader from '@/components/primitives/PageHeader'
import Reveal from '@/components/primitives/Reveal'
import BeforeAfter from '@/components/work/BeforeAfter'
import DemoViewer from '@/components/work/DemoViewer'
import { Button, Eyebrow, Heading, Section, Text, TextLink } from '@/components/primitives'
import { DEMOS, EVIDENCE, PRODUCTION_RECORD } from '@/lib/content'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

export const metadata: Metadata = pageMeta(
  'Work',
  'Ten working websites, one for each kind of local business — café, restaurant, gym, clinic, dentist, salon, bakery, real estate, interior design and yoga. Each has its own design system and is live to click through. Studio demonstrations for fictional businesses, honestly labelled.',
  '/work',
)

export default function WorkPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Work', '/work')} />
      <PageHeader
        eyebrow="Work"
        heading="A different site for each kind of business."
        lead="We are a new studio, so instead of a wall of borrowed logos this page shows the thing itself: ten complete websites, each live, each with its own design system — open any of them and click around."
      />

      {/* The honest label, once, before anything is shown. */}
      <section className="bg-paper pb-4">
        <div className="container-v2">
          <p className="measure rounded-md border border-rule bg-paper-sunken px-5 py-4 text-small text-ink-muted">
            Every site below is a real, working website we built for a made-up business, so the
            design is the thing you are looking at. Each one says so in a bar across the top, shows
            no phone number, and its forms don&rsquo;t send. These are demonstrations of range, not
            client projects. No real business, name, phone number or address appears on them.
          </p>
        </div>
      </section>

      {/* The premise, shown once: what a business with only a listing has, against
          what we build. Fictional business, both halves — see BeforeAfter. */}
      <Section>
        <Eyebrow>The difference</Eyebrow>
        <Heading level={2} size="m" className="mt-5">
          From a listing to a website.
        </Heading>
        <Text size="lead" className="mt-6">
          Drag across the frame. On the left, a business that only exists as a map listing; on the
          right, the site we built for it before anyone asked for money.
        </Text>
        <div className="reveal-media mt-12">
          <BeforeAfter
            name={DEMOS[0].name}
            afterDesktop={DEMOS[0].desktop}
            afterMobile={DEMOS[0].mobile}
            afterAlt="The finished Kettle & Kiln café website: a large ink-brown serif headline with one word in tomato red, beside a close-up photograph of roasted coffee beans"
          />
        </div>
        <p className="measure mt-4 text-small text-ink-muted">
          Illustrative: a fictional café, not a client. The left half is a plain mock-up of a
          listing-only presence, not a screenshot of any real business.
        </p>
      </Section>

      {/* The range at a glance: one card per category, each linking to its
          detail row. The breadth is the point, so it comes before the depth. */}
      <Section>
        <Eyebrow>The range</Eyebrow>
        <Heading level={2} size="m" className="mt-5">
          Ten kinds of business, ten different designs.
        </Heading>
        <ul className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2">
          {DEMOS.map((demo, i) => (
            <Reveal as="li" key={demo.slug} index={i % 2}>
              <a href={`#${demo.slug}`} className="range-card group block">
                <div className="media-frame relative aspect-[16/10] rounded-md bg-paper-sunken">
                  <Image
                    src={demo.desktop}
                    alt=""
                    fill
                    priority={i < 2}
                    sizes="(max-width: 640px) 100vw, 50vw"
                    className="object-cover object-top"
                  />
                </div>
                <span className="mt-5 flex items-baseline justify-between gap-4">
                  <span className="range-title font-display text-display-m text-ink">
                    {demo.category}
                  </span>
                  <span className="text-small text-ink-muted">
                    {demo.name}{' '}
                    <span aria-hidden="true" className="range-arrow inline-block">
                      ↓
                    </span>
                  </span>
                </span>
                <span className="mt-2 block text-small text-ink-muted">{demo.kind}</span>
              </a>
              <TextLink href={demo.url} className="mt-1">
                Open the live site ↗
              </TextLink>
            </Reveal>
          ))}
        </ul>
      </Section>

      {DEMOS.map((demo, i) => (
        <Section key={demo.slug} id={demo.slug} tone={i % 2 === 0 ? 'sunken' : 'paper'}>
          <div className="group grid gap-10 lg:grid-cols-12 lg:gap-16">
            {/* Alternate which side the copy sits on — the page should not
                settle into a single rhythm across consecutive demos.
                The motion follows the layout: a column on the right enters
                from the right, so the movement reinforces the alternation
                instead of pulling every row the same way. */}
            <div
              className={
                i % 2 === 0
                  ? 'reveal-side lg:col-span-4'
                  : 'reveal-side-right lg:col-span-4 lg:order-2 lg:col-start-9'
              }
            >
              <Eyebrow tone={i % 2 === 0 ? 'sunken' : 'paper'}>
                {String(i + 1).padStart(2, '0')} · {demo.category} · {demo.kind}
              </Eyebrow>
              <Heading level={2} size="l" className="mt-5">
                {demo.name}
              </Heading>
              <p className="measure media-caption mt-6 text-body text-ink-body">
                {demo.direction}
              </p>

              <dl className="mt-8">
                {demo.notes.map((note) => (
                  <div key={note.label} className="border-t border-rule py-4">
                    <dt className="text-label font-medium uppercase text-ink-muted">
                      {note.label}
                    </dt>
                    <dd className="mt-2 text-small text-ink-body">{note.value}</dd>
                  </div>
                ))}
              </dl>

              <Button href={demo.url} site={demo.slug} className="mt-8">
                Open the live site
              </Button>
              <p className="mt-3 break-all text-small text-ink-muted">{demo.url.replace('https://', '')}</p>
            </div>

            <div
              className={
                i % 2 === 0
                  ? 'reveal-media lg:col-span-7 lg:col-start-6'
                  : 'reveal-media lg:order-1 lg:col-span-7'
              }
            >
              <DemoViewer
                slug={demo.slug}
                label={`${demo.category} — ${demo.name}`}
                views={[
                  { src: demo.desktop, label: 'Desktop', ratio: 'wide' },
                  { src: demo.inner, label: demo.innerLabel, ratio: 'wide' },
                  { src: demo.mobile, label: 'Mobile', ratio: 'tall' },
                ]}
              />
              <p className="mt-4 text-small text-ink-muted">
                Same site, three views — switch between them, or open the live site and use it.
                The mobile view is the site as it appears on a phone, not a scaled-down desktop.
              </p>
            </div>
          </div>
        </Section>
      ))}

      {/* Capability proof — measured figures only. */}
      <Section tone="peak">
        <Eyebrow tone="peak">What has actually been built</Eyebrow>
        <Heading level={2} tone="peak" className="mt-5">
          The record, in numbers we can show you.
        </Heading>
        <Text tone="peak" muted size="lead" className="mt-6">
          Each of these has a stored record behind it — a directory of projects that build, or a
          validation run on this site. None of them are about clients, revenue or results,
          because we do not have those figures.
        </Text>

        <dl className="mt-16 grid gap-px overflow-clip rounded-md border border-peak-rule bg-peak-rule sm:grid-cols-2 lg:grid-cols-4">
          {EVIDENCE.map((item, i) => (
            <Reveal key={item.label} index={i} className="bg-peak p-8">
              <dt className="sr-only">{item.label}</dt>
              <dd>
                <p className="font-display text-display-l leading-none text-peak-ink">
                  {item.figure}
                </p>
                <p className="mt-4 text-small font-medium text-peak-ink">{item.label}</p>
                <p className="mt-2 text-small text-peak-muted">{item.detail}</p>
              </dd>
            </Reveal>
          ))}
        </dl>

        <p className="measure mt-10 text-small text-peak-muted">
          {PRODUCTION_RECORD.note} We build them unprompted, for real local businesses we find
          without a website, to prove the delivery system works end to end — and we do not
          publish those businesses&rsquo; names or screenshots without their permission.
        </p>
      </Section>

      <Section>
        <Eyebrow>Not on this page</Eyebrow>
        <Heading level={2} size="m" className="mt-5">
          No logo strip. No case-study metrics. No testimonials.
        </Heading>
        <Text className="mt-6">
          Not as a design choice — because we have not earned them yet. Inventing them would be
          the single fastest way to tell you exactly how much the rest of this site can be
          trusted.
        </Text>
      </Section>

      <CTABlock
        eyebrow="Be the first named"
        heading="Your site could be the one with a name on it."
        body="Early clients get founder-level attention and the same build-before-you-buy terms as everyone else. Tell us what you need and we will show you the working site before any invoice."
      />
    </>
  )
}
