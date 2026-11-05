import Link from 'next/link'
import { AFTER_HELLO, CAPABILITIES, ENGAGEMENTS, EXCLUSIONS, HOME_QUESTIONS, MECHANISM, PRODUCTION_RECORD } from '@/lib/content'

/**
 * Why WebSellPro: capabilities, the build-before-you-buy mechanism, what we will not claim, the two
 * engagement models and the questions that come up first. Every word comes from lib/content.ts,
 * the same source the inner pages use, so nothing here can drift from /pricing or /approach.
 * Server component: it ships no JavaScript.
 */
export default function WhyStudio() {
  return (
    <section id="why" aria-labelledby="why-title" className="relative border-t border-void-line bg-void py-20 md:py-28">
      <div className="container-v2">
        <p className="s-label">Why WebSellPro</p>
        <h2 id="why-title" className="s-h2 mt-4 max-w-3xl">
          A real site, <span className="s-em">on a foundation you own.</span>
        </h2>
        <p className="s-muted mt-6 max-w-2xl text-[1.05rem] leading-relaxed">
          Four things are true of everything that leaves here. None of them are optional extras, and none of them are upsells.
        </p>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {CAPABILITIES.map((item, i) => (
            <article key={item.title} className="s-glass s-lift p-7 md:p-9">
              <p className="s-label">0{i + 1}</p>
              <h3 className="mt-3 font-display text-[clamp(1.5rem,2.3vw,2rem)] leading-tight text-studio-ink">{item.title}</h3>
              <p className="s-muted mt-3 leading-relaxed">{item.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-20 grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-5">
            <p className="s-label">{MECHANISM.eyebrow}</p>
            <h3 className="s-h2 mt-4 !text-[clamp(1.9rem,3.6vw,3rem)]">{MECHANISM.heading}</h3>
            <p className="s-muted mt-5 leading-relaxed">{MECHANISM.lead}</p>
          </div>
          <ol className="lg:col-span-6 lg:col-start-7">
            {MECHANISM.steps.map((step) => (
              <li key={step.n} className="flex gap-6 border-t border-void-line py-7 first:border-t-0 first:pt-0">
                <span className="font-display text-[2.4rem] leading-none text-mint">{step.n}</span>
                <div>
                  <h4 className="font-display text-[1.6rem] leading-tight text-studio-ink">{step.title}</h4>
                  <p className="s-muted mt-2 leading-relaxed">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <p className="s-muted mt-16 max-w-3xl border-t border-void-line pt-8 text-sm">
          <span className="font-display text-2xl text-studio-ink">{PRODUCTION_RECORD.sites} sites</span> built across {PRODUCTION_RECORD.categories} business categories from {PRODUCTION_RECORD.templates} templates.{' '}
          {PRODUCTION_RECORD.note}
        </p>

        <div className="mt-20">
          <p className="s-label">What we don&rsquo;t do</p>
          <h3 className="s-h2 mt-4 max-w-3xl !text-[clamp(1.9rem,3.6vw,3rem)]">The things we won&rsquo;t claim.</h3>
          <p className="s-muted mt-5 max-w-2xl leading-relaxed">An agency site is mostly assertions. Here is what is missing from ours, and why.</p>
          <dl className="mt-10 grid gap-x-12 md:grid-cols-2">
            {EXCLUSIONS.map((item) => (
              <div key={item.title} className="border-t border-void-line py-6">
                <dt className="font-display text-[1.45rem] leading-tight text-studio-ink">{item.title}</dt>
                <dd className="s-muted mt-2 leading-relaxed">{item.body}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-20">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="s-label">Engagement models</p>
              <h3 className="s-h2 mt-4 !text-[clamp(1.9rem,3.6vw,3rem)]">Two different products.</h3>
            </div>
            <Link href="/pricing" className="s-label inline-flex min-h-11 items-center underline underline-offset-4">
              What&rsquo;s included in each →
            </Link>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-12">
            {ENGAGEMENTS.map((tier) => (
              <article key={tier.kind} className={`s-glass p-7 md:p-9 ${tier.primary ? 'md:col-span-7' : 'md:col-span-5'}`} style={tier.primary ? { borderColor: 'rgba(79,216,160,0.45)' } : undefined}>
                <p className="s-label">{tier.forWho}</p>
                <h4 className="mt-3 font-display text-[1.9rem] leading-tight text-studio-ink">{tier.kind}</h4>
                <p className="mt-3 font-display text-[2.4rem] leading-none text-mint">{tier.price}</p>
                <p className="s-muted mt-2 text-sm">{tier.priceNote}</p>
                <p className="s-muted mt-5 leading-relaxed">{tier.body}</p>
                <ul className="mt-5 grid gap-2">
                  {tier.includes.map((line) => (
                    <li key={line} className="flex gap-3 text-[0.95rem] text-studio-ink">
                      <span aria-hidden="true" className="mt-[0.6em] h-px w-4 shrink-0 bg-mint" />
                      {line}
                    </li>
                  ))}
                </ul>
                {tier.extras && <p className="s-muted mt-5 text-sm">{tier.extras}</p>}
              </article>
            ))}
          </div>
        </div>

        <div className="mt-20 grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-4">
            <p className="s-label">Before you ask</p>
            <h3 className="s-h2 mt-4 !text-[clamp(1.9rem,3.6vw,3rem)]">The questions that come up first.</h3>
            <Link href="/pricing" className="s-label mt-6 inline-flex min-h-11 items-center underline underline-offset-4">
              All the questions →
            </Link>
          </div>
          <div className="border-b border-void-line lg:col-span-8">
            {HOME_QUESTIONS.map((item) => (
              <details key={item.q} className="group/faq border-t border-void-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-[1.45rem] leading-tight text-studio-ink [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="font-mono text-xl text-mint transition-transform duration-[160ms] group-open/faq:rotate-45 motion-reduce:transition-none">+</span>
                </summary>
                <p className="s-muted max-w-prose pb-7 leading-relaxed">{item.a}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="mt-20 grid gap-4 md:grid-cols-3">
          <h3 className="sr-only">{AFTER_HELLO.heading}</h3>
          {AFTER_HELLO.steps.map((step) => (
            <article key={step.n} className="s-glass p-7">
              <p className="s-label">{AFTER_HELLO.eyebrow} · {step.n}</p>
              <h4 className="mt-3 font-display text-[1.5rem] leading-tight text-studio-ink">{step.title}</h4>
              <p className="s-muted mt-2 text-[0.95rem]">{step.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
