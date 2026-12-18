import type { ReactNode } from 'react'
import { Eyebrow, Heading } from '@/components/primitives'

/** Every route opens the same way: kicker, one h1, one lead paragraph. */
export default function PageHeader({
  eyebrow,
  heading,
  lead,
}: {
  eyebrow: string
  heading: ReactNode
  lead: ReactNode
}) {
  return (
    <section className="bg-paper pb-8 pt-12 md:pb-8 md:pt-16">
      <div className="container-v2">
        <Eyebrow data-motion="enter">{eyebrow}</Eyebrow>
        <Heading level={1} size="xl" className="mt-6 max-w-4xl" data-motion="enter" data-motion-delay={90}>
          {heading}
        </Heading>
        <p className="measure mt-8 text-body-l text-ink-body" data-motion="enter" data-motion-delay={180}>{lead}</p>
      </div>
    </section>
  )
}
