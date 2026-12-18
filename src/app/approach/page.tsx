import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import CTABlock from '@/components/primitives/CTABlock'
import PageHeader from '@/components/primitives/PageHeader'
import Reveal from '@/components/primitives/Reveal'
import { Eyebrow, Heading, Section, Text, TextLink } from '@/components/primitives'
import { EXCLUSIONS, MECHANISM, PROCESS } from '@/lib/content'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'
import { processIconMap, StepUnderstandIcon, StepBuildIcon, StepReviewIcon, StepLaunchIcon } from '@/components/primitives'

export const metadata: Metadata = pageMeta(
  'About WebSellPro',
  'A small web studio based in Gujarat, India. We build your site first and show it to you before any invoice — you own the repository and every credential at handover.',
  '/approach',
)

function ProcessStepCard({ step, index, total }: { step: typeof PROCESS[number]; index: number; total: number }) {
  const Icon = processIconMap[step.title] || StepUnderstandIcon
  const isLast = index === total - 1

  return (
    <Reveal as="li" key={step.n} index={index} className="relative">
      <div className="flex gap-6 relative">
        {/* Connecting line */}
        {!isLast && (
          <span aria-hidden="true" className="track absolute left-[22px] top-[48px] bottom-0 w-px bg-rule md:block" />
        )}
        <div className="flex gap-4 relative z-10">
          <div className="s-glass p-4 shrink-0" aria-hidden="true">
            <Icon size={28} className="text-accent" />
          </div>
          <div>
            <span className="font-display text-display-m leading-none text-accent">{step.n}</span>
            <h3 className="mt-2 font-display text-display-m text-ink">{step.title}</h3>
            <p className="measure mt-3 text-body text-ink-body">{step.body}</p>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

function ProcessStepDetail({ step }: { step: typeof PROCESS[number] }) {
  const stepDetails: Record<string, { icon: React.ComponentType<{ size?: number; className?: string }>; items: string[]; output: string }> = {
    'Understand': {
      icon: StepUnderstandIcon,
      items: [
        'What does the business actually sell, and to whom?',
        'What does the site have to make happen — calls, bookings, visits, trust?',
        'What content exists, what needs writing, what needs photographing?',
        'What are the technical constraints — existing domain, hosting, integrations?',
        'What is the timeline and budget reality?',
      ],
      output: 'Output: a one-page scope document you approve before we write a line of code.',
    },
    'Build': {
      icon: StepBuildIcon,
      items: [
        'Information architecture and page structure in code, not slides.',
        'Visual design system — type, colour, spacing, motion — built as real CSS.',
        'Front-end build in Next.js and TypeScript, component by component.',
        'Content entry as we go, so the live URL is always current.',
        'You see progress on a live URL, not in a status email.',
      ],
      output: 'Output: a working website on a staging URL, feature-complete and ready for your review.',
    },
    'Review': {
      icon: StepReviewIcon,
      items: [
        'A staging URL you can open on any device, any browser.',
        'A structured feedback form — not an open-ended "thoughts?".',
        'A revision round included in the engagement (not a variation order).',
        'A clear timeline for revisions — usually 5–10 working days.',
      ],
      output: 'If it is not right, say so and we revise it, or walk away owing nothing.',
    },
    'Launch and hand over': {
      icon: StepLaunchIcon,
      items: [
        'Deploy to your domain, configure SSL, verify everything works.',
        'Google Analytics / Search Console setup if you want it.',
        'Hand over the repository, deployment access, every credential — in your name.',
        'Documentation: how to update content, how to deploy, who to call if something breaks.',
      ],
      output: 'There is no proprietary editor you can only reach through us and no retainer required to keep the site online.',
    },
  }

  const detail = stepDetails[step.title]

  return (
    <Section key={step.n}>
      <Eyebrow>Step {step.n} — {step.title}</Eyebrow>
      <Heading level={2} className="mt-5">
        {step.title === 'Understand' && 'We learn what the business does, who it is for, and what the site has to make happen.'}
        {step.title === 'Build' && 'Design and development as one pass, on the real stack.'}
        {step.title === 'Review' && 'You open the finished site and tell us what is wrong with it.'}
        {step.title === 'Launch and hand over' && 'Domain, hosting, SSL, analytics if you want it. Then the keys.'}
      </Heading>
      <Text className="mt-6">
        {step.title === 'Understand' && 'No discovery theatre. No 50-page briefs you pay us to write. We ask focused questions:'}
        {step.title === 'Build' && "We don’t design in Figma and throw it over the wall. We design in the browser, on the real stack:"}
        {step.title === 'Review' && 'This is where the work is judged — before money changes hands. We give you:'}
        {step.title === 'Launch and hand over' && "We don’t hold your site hostage. On approval:"}
      </Text>
      <ul className="mt-6 space-y-4">
        {detail?.items.map((item, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />
            {item}
          </li>
        ))}
      </ul>
      <Text className="mt-6">
        {detail?.output}
      </Text>
    </Section>
  )
}

export default function ApproachPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Approach', '/approach')} />
      <PageHeader
        eyebrow="Approach"
        heading="We would rather prove it than promise it."
        lead={
          <>Nearly every studio asks for money against a deck and a timeline. That is a reasonable way to run a business and a terrible way to be a customer. So we inverted it: we <span className="font-medium">build before you buy</span> — you open the working site on your own phone before any invoice. See our <TextLink href="/work" className="font-medium underline underline-offset-2 hover:text-accent">web design process</TextLink> in action across ten live demo sites.</>
        }
      />

      {/* The mechanism — the peak beat of this page. */}
      <Section tone="sunken">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <Eyebrow>{MECHANISM.eyebrow}</Eyebrow>
            <Heading level={2} className="mt-5">
              {MECHANISM.heading}
            </Heading>
            <Text size="lead" className="mt-6">
              {MECHANISM.lead}
            </Text>
          </div>

          <div className="relative lg:col-span-6 lg:col-start-7">
            <span aria-hidden="true" className="track absolute left-[22px] top-0 bottom-0 w-px bg-accent md:block" />
            <ol className="md:pl-10 space-y-2">
              {MECHANISM.steps.map((step, i) => (
                <Reveal
                  as="li"
                  key={step.n}
                  index={i}
                  className="border-l-2 border-accent pl-6 py-6 first:pt-0"
                >
                  <div className="flex gap-4">
                    <div className="s-glass p-3 shrink-0" aria-hidden="true">
                      <StepUnderstandIcon size={24} className="text-accent" />
                    </div>
                    <div>
                      <h3 className="font-display text-display-m text-ink">{step.title}</h3>
                      <p className="measure mt-2 text-body text-ink-body">{step.body}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      <Section>
        <Eyebrow>How an engagement runs</Eyebrow>
        <Heading level={2} className="mt-5">
          Four steps.
        </Heading>
        <Text size="lead" className="mt-6">
          Short, specific, and the same every time. You always know which step you are in and
          what the next one requires from you.
        </Text>

        <ol className="mt-14 space-y-4" role="list" aria-label="Engagement process steps">
          {PROCESS.map((step, i) => (
            <ProcessStepCard key={step.n} step={step} index={i} total={PROCESS.length} />
          ))}
        </ol>
      </Section>

      {/* Deep dive into each step — what actually happens, who does what, and what you can expect. */}
      <Section>
        <Eyebrow>What each step looks like in practice</Eyebrow>
        <Heading level={2} className="mt-5">
          The four steps, expanded.
        </Heading>
        <Text size="lead" className="mt-6">
          The mechanism is simple. The detail is where it matters. Here is what each step actually involves.
        </Text>
      </Section>

      {PROCESS.map((step) => (
        <ProcessStepDetail key={step.n} step={step} />
      ))}

      {/* Who we are — honest, no invented team or history. */}
      <Section tone="sunken">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <Eyebrow>Who you are dealing with</Eyebrow>
            <Heading level={2} className="mt-5">
              A small studio, based in Gujarat.
            </Heading>
          </div>
          <div className="lg:col-span-6 lg:col-start-7">
            <Text size="lead">
              We are new. We have built a working delivery system and dozens of complete sites
              with it, and we are early in the business of being paid for them.
            </Text>
            <Text className="mt-6">
              That is worth saying plainly, because it is the thing you would find out anyway
              and it changes what you should expect. You will not be passed to an account
              manager, because there isn’t one. The person who designs your site is the
              person who builds it and the person who answers your message.
            </Text>
            <Text className="mt-6">
              The trade is straightforward: you take a chance on a studio without a long
              client list, and in exchange you carry none of the usual risk — the site exists
              and works before you are asked for anything.
            </Text>
          </div>
        </div>
      </Section>

      <Section>
        <Eyebrow>Where the limits are</Eyebrow>
        <Heading level={2} className="mt-5">
          What we won’t do.
        </Heading>

        <dl className="mt-14">
          {EXCLUSIONS.map((item, i) => (
            <Reveal
              key={item.title}
              index={i}
              className="grid gap-4 border-t border-rule py-8 md:grid-cols-12 md:gap-8"
            >
              <dt className="font-display text-display-m text-ink md:col-span-5">
                {item.title}
              </dt>
              <dd className="text-body text-ink-body md:col-span-7">{item.body}</dd>
            </Reveal>
          ))}
        </dl>
      </Section>

      <Section>
        <Eyebrow>What we build</Eyebrow>
        <Heading level={2} size="m" className="mt-5">
          Three kinds of work, scoped for different needs.
        </Heading>
        <Text className="mt-6">
          A fixed-price local business site, a custom studio engagement, or a rebuild of an
          existing site. Each follows the same four-step mechanism. See the <TextLink href="/work" className="underline underline-offset-2 hover:text-accent">proof in our portfolio</TextLink> — ten live sites across ten categories.
        </Text>
        <p className="mt-8">
          <TextLink href="/services">See the services</TextLink>
        </p>
      </Section>

      <CTABlock ctaId="services_cta" />
    </>
  )
}
