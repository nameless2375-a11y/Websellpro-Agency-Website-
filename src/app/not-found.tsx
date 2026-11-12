import type { Metadata } from 'next'
import { Button, Eyebrow, Heading, Text } from '@/components/primitives'

// A 404 must not inherit the root layout's `index, follow` + home title: give it its
// own title and tell crawlers to skip it (Next also sets the 404 status code itself).
export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <section className="section-v2 bg-paper">
      <div className="container-v2">
        <Eyebrow>404</Eyebrow>
        <Heading level={1} size="l" className="mt-6">
          That page isn&rsquo;t here.
        </Heading>
        <Text size="lead" className="mt-6">
          It may have moved when we rebuilt the site. The work, services, approach and pricing
          pages all still exist — start from one of those.
        </Text>
        <div className="mt-10">
          <Button href="/">Back to the homepage</Button>
        </div>
      </div>
    </section>
  )
}
