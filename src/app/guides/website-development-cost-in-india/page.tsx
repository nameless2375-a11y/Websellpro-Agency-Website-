import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import CTABlock from '@/components/primitives/CTABlock'
import PageHeader from '@/components/primitives/PageHeader'
import { Heading, Section, Text, TextLink } from '@/components/primitives'
import JsonLd from '@/components/layout/JsonLd'
import { article, breadcrumb, faqPage } from '@/lib/schema'

const PATH = '/guides/website-development-cost-in-india'

export const metadata: Metadata = pageMeta(
  'Website Development Cost in India',
  'What drives website cost in India for a small business: pages, design, content, forms, integrations, domain, hosting and upkeep. A practical budget guide.',
  PATH,
)

/* Visible content. The FAQ answers are the same strings used in the FAQPage
   markup, so the structured data can never describe something the page does
   not say. */
const FAQS = [
  {
    q: 'How much does a website cost in India?',
    a: 'There is no single market price. It depends on page count, design, content, forms, integrations, domain, hosting and upkeep. WebSellPro publishes three packages: Local Launch at ₹9,999, Business Growth at ₹19,999 and Custom Studio from ₹34,999. Domain, paid hosting and other third-party costs are paid separately. Custom Studio and custom web applications are quoted after scope is understood.',
  },
  {
    q: 'Do the package prices include domain and hosting?',
    a: 'No. The published prices are build prices. Domain registration, paid hosting, premium licenses, photography and other external services are excluded unless explicitly quoted, and you pay third-party costs directly. We tell you what they will cost before they are incurred.',
  },
  {
    q: 'What is Build Before You Buy?',
    a: 'We build the working site first and show it to you on a live URL. You open every page on your own phone, then decide. If it is not right, we revise it or you walk away owing nothing. We invoice only after you have seen what you are buying.',
  },
  {
    q: 'Why do two agencies quote very different prices for the same brief?',
    a: 'Quotes differ because scopes differ. One may be a template with stock images and no content help; another may be custom design, copywriting, photography, integrations and a year of support. Ask for an itemised scope, compare what is included and what recurs annually, and treat the cheapest headline as the least complete quote until proven otherwise.',
  },
  {
    q: 'What ongoing costs should I budget for?',
    a: 'Plan for domain renewal, hosting, business email if you want it, paid tools such as booking or email marketing, and maintenance or content updates. These are usually annual or monthly, and they continue after the build. Ask each provider for current prices; we do not quote them as if they were ours.',
  },
  {
    q: 'Can I start small and upgrade later?',
    a: 'Usually yes, but upgrades are not always cheap. Adding pages to a well-built site is straightforward; moving from a template to a custom system can mean a rebuild. Ask what the path from today’s site to tomorrow’s looks like, and whether the content and structure will survive it.',
  },
  {
    q: 'How long does a website take?',
    a: 'Local Launch targets 2–3 weeks and Business Growth 3–4 weeks after we receive required content and access. Custom Studio is quoted after review, and custom applications depend on what the software must do. The biggest delays are usually content, feedback rounds and third-party approvals, so plan for those.',
  },
  {
    q: 'Who owns the website when it is finished?',
    a: 'With WebSellPro, you do: the repository, deployment, domain and every credential, in your name at handover. That matters for cost because ownership decides what you pay later. If an agency holds the domain or the code, you may be paying rent forever, whatever the first invoice said.',
  },
] as const

function H2({ children }: { children: React.ReactNode }) {
  return (
    <Heading level={2} size="m" className="mt-14">
      {children}
    </Heading>
  )
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-8 font-display text-[1.35rem] leading-snug text-ink">{children}</h3>
}

function P({ children }: { children: React.ReactNode }) {
  return (
    <Text className="mt-5">
      {children}
    </Text>
  )
}

function Bullets({ items }: { items: readonly React.ReactNode[] }) {
  return (
    <ul className="mt-5 space-y-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-body text-ink-body">
          <span aria-hidden="true" className="mt-[0.7em] h-px w-4 shrink-0 bg-mint" />
          <span className="measure">{item}</span>
        </li>
      ))}
    </ul>
  )
}

export default function WebsiteDevelopmentCostPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Website development cost in India', PATH)} />
      <JsonLd data={faqPage(FAQS)} />
      <JsonLd
        data={article({
          headline: 'Website Development Cost in India: A Practical Budget for Small Businesses',
          description:
            'What actually drives website cost in India for a small business: pages, design, content, forms, integrations, domain, hosting and upkeep.',
          path: PATH,
          datePublished: '2026-12-08',
          dateModified: '2026-12-09',
        })}
      />

      <PageHeader
        eyebrow="Guide"
        heading="Website Development Cost in India: A Practical Budget for Small Businesses"
        lead="A website price is not one number. It is a set of decisions about pages, design, content, integrations and what you keep paying afterwards. This guide shows what each decision costs you, so you can budget before you ask for quotes."
      />

      <Section>
        <article className="max-w-4xl">
          <p className="text-small text-ink-muted">
            By the WebSellPro studio team · WebSellPro is a web studio based in Gujarat, India ·
            December 2026
          </p>

          <P>
            If you search for “website development cost in India”, you will find a lot
            of round numbers and very few assumptions behind them. A quote is only useful when you
            know what it includes. This guide breaks a website budget into its real parts, explains
            the difference between a brochure site, a multi-page business site and a custom web
            application, and gives you the questions to ask before you pay anyone.
          </P>
          <P>
            One rule runs through all of it: we only state what we can stand behind. Our own fixed
            price is real. Market averages are not something we can verify, so we do not invent
            them.
          </P>

          <H2>What actually drives the cost of a website</H2>
          <P>
            Every quote is a sum of scope decisions. When two quotes for the “same”
            website differ wildly, one of these items is almost always the reason.
          </P>

          <H3>1. Page count</H3>
          <P>
            More pages means more structure, more copy, more design decisions and more to test on
            every screen size. A one-page site can be honest and complete for a service business.
            A site with separate pages for each service, location, team member and policy costs
            more because each page is its own piece of work, not because the number itself is
            expensive.
          </P>

          <H3>2. Design complexity</H3>
          <P>
            A proven template with your colours and content is the cheapest credible option. A
            custom design system — its own type, palette, layout rules and components —
            is real design work. Custom illustrations, a unique interaction or a new 3D scene add
            more. The question is not whether custom looks better. It is whether the site needs to
            look like nobody else to do its job.
          </P>

          <H3>3. Content</H3>
          <P>
            Who writes the words, takes the photographs, cleans up the logo and enters it all?
            Content is the most commonly underestimated line item. An agency that provides
            copywriting and photography is doing more work than one that asks you to send a
            Google Doc. A cheap quote that leaves you to produce everything is not necessarily
            cheaper — it just moves the cost to your time or to another vendor.
          </P>

          <H3>4. Forms and functionality</H3>
          <P>
            A contact form is modest work. A booking system, a donation flow, a member area, a
            multi-step enquiry wizard or a dashboard is software, and software is priced
            differently from pages. Be explicit about what the form must do: where the enquiry
            goes, what happens when delivery fails, and whether anyone needs to be notified.
          </P>

          <H3>5. Integrations</H3>
          <P>
            WhatsApp, Google Maps, payment gateways, calendars, email marketing, CRM, analytics
            and consent management all have setup work, and some have ongoing fees. Each
            integration is also a thing that can break later. List every service the site must
            talk to before you ask for a quote, not after.
          </P>

          <H3>6. Domain and 7. hosting</H3>
          <P>
            These are usually not the build price. A domain is registered and renewed through a
            registrar; hosting is a recurring plan from a host or platform. Prices vary by
            provider and by plan, so ask for the current figure rather than trusting a number in
            an article. What matters is who owns the accounts. They should be in your name.
          </P>

          <H3>8. Ongoing maintenance</H3>
          <P>
            Every site needs some upkeep: renewals, security updates, content changes, fixing
            something that breaks, and eventually a refresh. Some agencies include a period of
            support; some offer a retainer; some hand over the keys and step away. None of those
            is automatically wrong. The mistake is not knowing which one you bought.
          </P>

          <H2>Three kinds of website, three cost profiles</H2>
          <P>
            The label matters less than the shape of the work. Here is how the three common
            shapes differ.
          </P>

          <div
            className="mt-8 overflow-x-auto rounded-md border border-rule"
            role="region"
            aria-label="Comparison of the three common website types"
            tabIndex={0}
          >
            <table className="w-full min-w-[42rem] border-collapse text-left text-small">
              <thead className="bg-paper-sunken text-ink">
                <tr>
                  <th scope="col" className="border-b border-rule px-4 py-3 font-medium">
                    Type
                  </th>
                  <th scope="col" className="border-b border-rule px-4 py-3 font-medium">
                    What it is
                  </th>
                  <th scope="col" className="border-b border-rule px-4 py-3 font-medium">
                    What you are paying for
                  </th>
                  <th scope="col" className="border-b border-rule px-4 py-3 font-medium">
                    What it is not
                  </th>
                </tr>
              </thead>
              <tbody className="text-ink-body">
                <tr>
                  <th scope="row" className="border-b border-rule px-4 py-4 font-medium text-ink">
                    Basic brochure website
                  </th>
                  <td className="border-b border-rule px-4 py-4">
                    A credible presence: what you do, where you are, how to reach you.
                  </td>
                  <td className="border-b border-rule px-4 py-4">
                    A proven layout, a handful of pages, contact details and a map.
                  </td>
                  <td className="border-b border-rule px-4 py-4">
                    A lead engine, a booking system or a place to run your business.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="border-b border-rule px-4 py-4 font-medium text-ink">
                    Multi-page business website
                  </th>
                  <td className="border-b border-rule px-4 py-4">
                    A site organised around services, proof, people and enquiries.
                  </td>
                  <td className="border-b border-rule px-4 py-4">
                    Information architecture, more content, more design, working forms, search structure.
                  </td>
                  <td className="border-b border-rule px-4 py-4">
                    Custom software or a workflow your team logs into every day.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-4 py-4 font-medium text-ink">
                    Custom web application
                  </th>
                  <td className="px-4 py-4">
                    Software that happens to live in a browser: accounts, data, dashboards, payments, workflows.
                  </td>
                  <td className="px-4 py-4">
                    Product thinking, a data model, authentication, integrations, testing and long-term hosting.
                  </td>
                  <td className="px-4 py-4">
                    A marketing site with a login bolted on — or a fixed-scope starter build.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <P>
            We build the first two shapes as our core work: two fixed-scope packages on
            our proven template system, and Custom Studio for a bespoke project. See the{' '}
            <TextLink href="/pricing">three packages</TextLink>. If what you need is a custom web
            application, the honest starting point is a conversation about scope, not a starter
            price.
          </P>

          <H2>Transparent examples and assumptions</H2>
          <P>
            Examples are only honest when their assumptions are visible. Here are three. The first
            two have published prices because their scope is fixed in advance; the third is quoted
            after review.
          </P>

          <div className="mt-8 rounded-md border border-rule bg-paper-raised p-6 md:p-8">
            <H3>Example A — Local Launch and Business Growth</H3>
            <p className="mt-4 text-small font-medium uppercase tracking-wide text-ink-muted">
              Assumptions
            </p>
            <Bullets
              items={[
                'A small local business — a café, clinic, salon, shop or similar.',
                'A proven template system rather than a fully custom design.',
                'You provide the business details, text and images; we shape them into the site.',
                'No bespoke integrations beyond the usual call, WhatsApp, directions and enquiry paths.',
                'You buy the domain and hosting directly.',
              ]}
            />
            <p className="mt-4 text-small font-medium uppercase tracking-wide text-ink-muted">
              What it costs
            </p>
            <P>
              <strong className="text-ink">Local Launch is ₹9,999</strong> for up to 5 standard
              pages with an estimated 2–3 week delivery.{' '}
              <strong className="text-ink">Business Growth is ₹19,999</strong> for up to 8 pages,
              lead capture and an estimated 3–4 week delivery. Both include two consolidated
              revision rounds. Domain, paid hosting and other third-party costs are separate and
              paid directly by you. See the{' '}
              <TextLink href="/pricing">pricing page</TextLink> for the full scope.
            </P>
            <p className="mt-4 text-small font-medium uppercase tracking-wide text-ink-muted">
              What it is not
            </p>
            <P>
              It is not every possible custom feature. If you need a booking engine, a payment
              flow, a member area or a design built for one business from its structure up, that is
              a different scope and it is quoted separately.
            </P>
          </div>

          <div className="mt-6 rounded-md border border-rule bg-paper-raised p-6 md:p-8">
            <H3>Example B — Custom Studio, from ₹34,999</H3>
            <p className="mt-4 text-small font-medium uppercase tracking-wide text-ink-muted">
              Assumptions
            </p>
            <Bullets
              items={[
                'Custom design, structure and build for one business.',
                'Multiple pages, a real design system and a content hierarchy.',
                'You own the repository and deployment at handover.',
              ]}
            />
            <P>
              Custom Studio starts at ₹34,999. The final quote and timeline depend on how many
              pages, how much content, how custom the design must be and what the site has to
              connect to. We scope it after reviewing the project and quote it in writing.
            </P>
          </div>

          <div className="mt-6 rounded-md border border-rule bg-paper-raised p-6 md:p-8">
            <H3>Example C — Custom web application, quoted per project</H3>
            <p className="mt-4 text-small font-medium uppercase tracking-wide text-ink-muted">
              Assumptions
            </p>
            <Bullets
              items={[
                'Users, data and permissions — not just pages.',
                'A data model, authentication, dashboards and integrations.',
                'Testing, deployment and ongoing infrastructure.',
              ]}
            />
            <P>
              This is software development, so the cost is driven by the number of real workflows
              and the risk in each one, not by visual polish alone. Ongoing hosting and services
              are a separate recurring budget.
            </P>
          </div>

          <P>
            <strong className="text-ink">Why we do not publish a market-average price:</strong> we
            cannot verify one. Any guide that quotes a single average is either citing a survey you
            should ask to see, or guessing. You are better served by a scope checklist than by a
            number that will not match your project.
          </P>

          <H2>What to ask a website agency before you hire them</H2>
          <P>
            These questions turn a vague quote into something you can compare. Ask every agency
            the same list.
          </P>
          <ol className="mt-8 space-y-6">
            {[
              [
                'What exactly is included in this price?',
                'Pages, copywriting, photography, forms, domain, hosting, SSL, analytics, training and support. Get it itemised in writing.',
              ],
              [
                'Who writes the content?',
                'If you do, ask how much guidance you get. If they do, ask who is writing it and how many revisions are included.',
              ],
              [
                'Will I own the domain, hosting, code and accounts?',
                'Everything should be in your name. Ownership decides what you pay later and whether you can leave.',
              ],
              [
                'Is the design custom or a template?',
                'Neither answer is wrong. Not knowing which one you bought is the problem.',
              ],
              [
                'Can I see the working site before I pay?',
                'With us, yes — that is Build Before You Buy. Elsewhere, ask what you see before money moves.',
              ],
              [
                'What happens after launch?',
                'Warranty period, maintenance plan, hourly rate or nothing. Ask for the year-two cost, not just the first invoice.',
              ],
              [
                'How do revisions work?',
                'How many rounds, what counts as a revision, and what counts as new scope.',
              ],
              [
                'What is the timeline, and what depends on me?',
                'Content, approvals and third-party accounts are the usual delays. Know your part.',
              ],
              [
                'Who actually does the work?',
                'The person who sells may not be the person who builds. Ask who you will talk to.',
              ],
              [
                'What do I get if I cancel?',
                'Deposits, refunds, work in progress and access. Read the contract before you need it.',
              ],
            ].map(([question, why], i) => (
              <li key={question} className="grid gap-2 border-t border-rule pt-5 md:grid-cols-12 md:gap-8">
                <span className="font-display text-display-m text-ink md:col-span-5">
                  {String(i + 1).padStart(2, '0')}. {question}
                </span>
                <span className="text-body text-ink-body md:col-span-7">{why}</span>
              </li>
            ))}
          </ol>

          <H2>A practical cost-planning checklist</H2>
          <P>
            Work through this before you request quotes. It takes an hour and saves a lot of
            back-and-forth.
          </P>

          <H3>Before you ask for quotes</H3>
          <Bullets
            items={[
              'Name the one job the site must do: calls, bookings, sales, credibility or all of them, in priority order.',
              'List the pages you actually need. Start with the smallest set that does the job.',
              'Collect what exists: logo, photos, menu, services, hours, address, phone, WhatsApp number.',
              'List every integration you expect: maps, WhatsApp, payments, bookings, email, CRM.',
              'Decide who buys the domain and hosting, and check the current renewal prices.',
              'Set two numbers: what you can spend now, and what you can spend each year.',
            ]}
          />

          <H3>When you compare quotes</H3>
          <Bullets
            items={[
              'Compare the itemised scope, not the headline total.',
              'Separate one-time costs from recurring ones.',
              'Check whether content, photography and forms are included or extra.',
              'Check who owns the domain, hosting and code.',
              'Ask what a template version would cost, and what the custom version buys you.',
              'Ask for the year-two cost of each option.',
            ]}
          />

          <H3>Before you sign</H3>
          <Bullets
            items={[
              'The scope, revisions, timeline and payment schedule are in writing.',
              'Ownership and handover are explicit.',
              'Cancellation and refund terms are clear.',
              'You know what happens if the site breaks after launch.',
              'You have seen evidence of their work, not just a portfolio image.',
            ]}
          />

          <H3>After launch</H3>
          <Bullets
            items={[
              'Every account — domain, host, analytics, form destination — is in your name.',
              'Renewal dates and prices are in your calendar.',
              'You can edit the content or you have a documented way to ask for it.',
              'You know who to call when something breaks.',
            ]}
          />

          <H2>What this means for a small business in India</H2>
          <P>
            Most small businesses do not need custom software. They need a fast, credible, mobile
            site that makes it easy to call, message or find them — and they need to own it.
            That is exactly what Local Launch and Business Growth are for. If your business needs
            more, the honest move is to say so and quote the real Custom Studio scope, not to
            squeeze it into a starter price and surprise you later.
          </P>
          <P>
            If you are in Gujarat or anywhere else in India and you are not sure which shape you
            need, describe the business and what the site has to do. We will tell you what we
            think, including if the answer is the cheap one.
          </P>

          <H2>Frequently asked questions</H2>
          <dl className="mt-10">
            {FAQS.map((item) => (
              <div key={item.q} className="border-t border-rule py-7">
                <dt className="font-display text-display-m text-ink">{item.q}</dt>
                <dd className="mt-3 text-body text-ink-body">{item.a}</dd>
              </div>
            ))}
          </dl>

          <H2>The short version</H2>
          <P>
            Budget for three things, not one: the build, the third-party costs (domain, hosting,
            tools) and the upkeep. Choose the smallest site that does the job. Compare itemised
            scopes rather than totals. Make sure you own everything at the end. And ask any agency
            to show you the working thing before you pay — if they will not, that is
            information too.
          </P>
          <P>
            Ready to scope yours? See the <TextLink href="/services">services</TextLink>, the{' '}
            <TextLink href="/pricing">pricing</TextLink>, or{' '}
            <TextLink href="/contact">tell us what the site has to do</TextLink>. You can also see{' '}
            <TextLink href="/work">ten working demonstration sites</TextLink> before you decide.
          </P>
        </article>
      </Section>

      <CTABlock ctaId="services_cta" />
    </>
  )
}
