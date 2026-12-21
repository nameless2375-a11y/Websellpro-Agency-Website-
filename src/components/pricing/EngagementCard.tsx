import { Button } from '@/components/primitives'
import { cn } from '@/lib/utils'
import type { ENGAGEMENTS } from '@/lib/content'

type Tier = (typeof ENGAGEMENTS)[number]

/**
 * One engagement model. The primary tier states its price as the largest
 * thing on the card and nothing else competes with it: no strike-through, no
 * badge, no urgency. A price this plain reads as confidence, not promotion.
 *
 * `full` adds the inclusions list and the action (pricing page). The
 * homepage excerpt is the price, the sentence behind it, and — for the primary
 * tier only — the inclusions, so the price is never shown without its contents.
 */
export default function EngagementCard({
  tier,
  full = false,
  level = 2,
}: {
  tier: Tier
  full?: boolean
  level?: 2 | 3
}) {
  const Heading = `h${level}` as 'h2' | 'h3'

  return (
    <div
      className={cn(
        'price-card relative flex h-full flex-col overflow-clip rounded-md border bg-paper-raised p-8 md:p-10',
        tier.primary ? 'border-accent/40 hover:border-accent' : 'border-rule hover:border-rule-strong',
      )}
    >
      {tier.primary && (
        <span aria-hidden="true" className="price-rule absolute inset-x-0 top-0 h-0.5 bg-accent" />
      )}

      <p className="text-label font-medium uppercase text-ink-muted">{tier.forWho}</p>
      <Heading className="mt-4 font-display text-display-m text-ink">{tier.kind}</Heading>

      <p className={cn('mt-8 font-display leading-none text-ink', full ? 'text-display-l' : 'text-display-m')}>
        {tier.price}
      </p>
      <p className="mt-3 text-small text-ink-muted">{tier.priceNote}</p>

      <p className="measure mt-6 flex-1 text-body text-ink-body">{tier.body}</p>

      {full && (
        <dl className="mt-8 border-y border-rule">
          {[
            ['Pages', tier.pageLimit],
            ['Target delivery', tier.delivery],
            ['Revisions', tier.revisions],
          ].map(([label, value]) => (
            <div key={label} className="grid gap-1 border-b border-rule py-3 last:border-b-0">
              <dt className="text-label font-medium uppercase text-ink-muted">{label}</dt>
              <dd className="text-small text-ink-body">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {full && (
        <ul className="mt-8">
          {tier.includes.map((item, itemIndex) => (
            <li
              key={item}
              data-motion="up"
                data-motion-index={itemIndex}
                className="flex gap-3 border-t border-rule py-3 text-small text-ink-body first:border-t-0 first:pt-0"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="mt-[0.3em] size-3.5 shrink-0 text-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 8.5l3.2 3.2L13 4.8" />
              </svg>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      {tier.extras && <p className="mt-4 text-small text-ink-muted">{tier.extras}</p>}

      {full && (
        <div className="mt-8">
          <Button href={`/contact?package=${tier.id}`} variant="solid">
            {tier.ctaLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
