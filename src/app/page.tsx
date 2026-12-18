import type { Metadata } from 'next'
import Link from 'next/link'
import { pageMeta } from '@/lib/meta'
import HeroStudio, { type StudioDemo } from '@/components/studio/HeroStudio'
import PortfolioStudio, { type StudioProject } from '@/components/studio/PortfolioStudio'
import ProcessStudio from '@/components/studio/ProcessStudio'
import ServicesStudio from '@/components/studio/ServicesStudio'
import WhyStudio from '@/components/studio/WhyStudio'
import { DEMOS, ENGAGEMENTS, PROCESS, SERVICES } from '@/lib/content'

/** The windows in the hero scene: four of the ten live demo sites, in their composition order. */
const HERO_DEMOS: StudioDemo[] = ['kettle-and-kiln', 'thali-house', 'sahaj-clinic', 'rep-house'].map((slug) => {
  const d = DEMOS.find((demo) => demo.slug === slug)!
  return { slug, name: d.name, category: d.category, kind: d.kind, url: d.url, host: new URL(d.url).host }
})

/** All ten approved demonstration sites for the gallery. Nothing added, nothing renamed. */
const PROJECTS: StudioProject[] = DEMOS.map((d) => ({
  slug: d.slug,
  name: d.name,
  category: d.category,
  kind: d.kind,
  url: d.url,
  host: new URL(d.url).host,
  direction: d.direction,
  notes: d.notes,
}))

export const metadata: Metadata = pageMeta(
  'Website Design in Gujarat, India',
  'WebSellPro designs and builds production websites for small businesses in Gujarat, India. Three fixed-price packages start at ₹9,999 — we build the working site and show it to you before any invoice.',
  '/',
)

/**
 * The home page, as one continuous dark "studio" with four WebGL scenes:
 * 1 Hero (windows into live sites) · 2 Services · 3 Process · 4 The work · 5 Why WebSellPro ·
 * 6 A clear start with separate written and WhatsApp routes.
 *
 * Every scene is progressive enhancement over plain HTML that already carries the full content, so
 * search engines, screen readers, reduced-motion visitors and devices without WebGL get the same
 * information. Organization structured data lives in the root layout's @graph (lib/schema.ts).
 */
export default function Home() {
  return (
    <div className="studio" data-studio-page>
      <HeroStudio items={HERO_DEMOS} />
      <ServicesStudio services={SERVICES} />
      <ProcessStudio steps={PROCESS} />
      <PortfolioStudio projects={PROJECTS} />
      <WhyStudio />

      <section id="start" aria-labelledby="start-title" className="hero-room relative border-t border-void-line py-16 md:py-24">
        <div className="container-v2 relative grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-5" data-motion="up">
            <p className="s-label">Start your project</p>
            <h2 id="start-title" className="s-h2 mt-4">
              Choose how you’d like to <span className="s-em">begin.</span>
            </h2>
            <p className="s-muted mt-6 max-w-md text-[1.05rem] leading-relaxed">
              Packages start at {ENGAGEMENTS[0].price}. We agree the package and scope first, then
              prepare a tailored preview for you to open on your own phone. You decide after you
              have seen the working site.
            </p>
            <ol className="mt-8 grid gap-3 text-[0.95rem]">
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />Choose a package or send a short enquiry.</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />We confirm the scope and price before demo work.</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />Review the working preview and decide.</li>
            </ol>
            <p className="s-muted mt-6 text-sm">
              See <Link href="/pricing" className="text-studio-ink underline underline-offset-4">all three packages</Link> before you write.
            </p>
          </div>

          <div className="grid min-w-0 content-start gap-4 lg:col-span-7 sm:grid-cols-2" data-motion="media">
            <Link href="/contact" className="s-glass s-lift flex min-h-56 flex-col justify-between p-7 md:p-9">
              <div>
                <p className="s-label">Written enquiry</p>
                <h3 className="mt-4 font-display text-[1.8rem] leading-tight text-studio-ink">Tell us what the site needs to do.</h3>
                <p className="s-muted mt-3 text-[0.95rem]">A few sentences is enough. No WhatsApp step and no call needed.</p>
              </div>
              <span className="s-label mt-8 inline-flex items-center gap-2 underline underline-offset-4">Open the enquiry form <span aria-hidden="true">→</span></span>
            </Link>
            <Link href="/whatsapp" className="s-glass s-lift flex min-h-56 flex-col justify-between p-7 md:p-9">
              <div>
                <p className="s-label">WhatsApp</p>
                <h3 className="mt-4 font-display text-[1.8rem] leading-tight text-studio-ink">Prepare a message in a few steps.</h3>
                <p className="s-muted mt-3 text-[0.95rem]">A separate page with the guided WhatsApp journey. You press Send yourself.</p>
              </div>
              <span className="s-label mt-8 inline-flex items-center gap-2 underline underline-offset-4">Go to WhatsApp page <span aria-hidden="true">→</span></span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
