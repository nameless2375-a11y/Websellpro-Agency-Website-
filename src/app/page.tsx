import Link from 'next/link'
import EnquiryJourney from '@/components/studio/EnquiryJourney'
import HeroStudio, { type StudioDemo } from '@/components/studio/HeroStudio'
import PortfolioStudio, { type StudioProject } from '@/components/studio/PortfolioStudio'
import ProcessStudio from '@/components/studio/ProcessStudio'
import ServicesStudio from '@/components/studio/ServicesStudio'
import WhyStudio from '@/components/studio/WhyStudio'
import { DEMOS, PROCESS, SERVICES } from '@/lib/content'
import { siteConfig } from '@/lib/site'

/** Organization structured data. Only facts that exist in siteConfig (unchanged from the previous home page). */
const organizationLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: siteConfig.name,
  url: siteConfig.url,
  email: siteConfig.contact.email,
  telephone: siteConfig.contact.phone,
  address: {
    '@type': 'PostalAddress',
    addressRegion: 'Gujarat',
    addressCountry: 'IN',
  },
  sameAs: [siteConfig.links.instagram],
}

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

/**
 * The home page, as one continuous dark "studio" with three interactive 3D scenes:
 * 1 Hero (windows into live sites) · 2 Services · 3 Process · 4 The work · 5 Why WebSellPro ·
 * 6 Start your project (WhatsApp-first enquiry).
 *
 * Every scene is progressive enhancement over plain HTML that already carries the full content, so
 * search engines, screen readers, reduced-motion visitors and devices without WebGL get the same
 * information. Organization structured data lives in the root layout's @graph (lib/schema.ts).
 */
export default function Home() {
  return (
    <div className="studio" data-studio-page>
      <script
        type="application/ld+json"
        // `<` escaped so no string value can close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd).replace(/</g, '\\u003c') }}
      />
      <HeroStudio items={HERO_DEMOS} />
      <ServicesStudio services={SERVICES} />
      <ProcessStudio steps={PROCESS} />
      <PortfolioStudio projects={PROJECTS} />
      <WhyStudio />

      <section id="start" aria-labelledby="start-title" className="hero-room relative border-t border-void-line py-20 md:py-28">
        <div className="container-v2 relative grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-5">
            <p className="s-label">Start your project</p>
            <h2 id="start-title" className="s-h2 mt-4">
              Tell us what the site <span className="s-em">has to do.</span>
            </h2>
            <p className="s-muted mt-6 max-w-md text-[1.05rem] leading-relaxed">
              Four short steps and we prepare the message for you. It opens in WhatsApp, where you read it, change it if you like, and press Send yourself. We reply in our own words, usually within a working day.
            </p>
            <ul className="mt-8 grid gap-3 text-[0.95rem]">
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />No call needed to get a quote.</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />You see the working site before you are invoiced.</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />Rather not use WhatsApp? Email or phone are one tap away at the last step.</li>
            </ul>
            <p className="s-muted mt-8 text-sm">
              Prefer the written form? <Link href="/contact#form" className="inline-flex min-h-11 items-center text-studio-ink underline underline-offset-4">Use the contact form</Link>.
            </p>
          </div>
          <div className="min-w-0 lg:col-span-7">
            <EnquiryJourney contact={{ whatsappNumber: siteConfig.contact.whatsappNumber, email: siteConfig.contact.email, phone: siteConfig.contact.phone, phoneHref: siteConfig.contact.phoneHref }} />
          </div>
        </div>
      </section>
    </div>
  )
}
