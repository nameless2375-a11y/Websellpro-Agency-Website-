'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import Navigation from '@/components/layout/Navigation'
import Footer from '@/components/layout/Footer'
import Analytics from '@/components/layout/Analytics'
import JsonLd from '@/components/layout/JsonLd'
import MotionController from '@/components/motion/MotionController'

/**
 * Keeps the agency chrome identical on existing routes while allowing the
 * Fit Theories prospect demo to own its navigation, footer and metadata.
 * This is the only shared-layout branch; no agency routes were migrated.
 */
export default function RootChrome({
  children,
  schema,
}: {
  children: ReactNode
  schema: object
}) {
  const pathname = usePathname()
  const isProspectDemo =
    pathname === '/fit-theories-demo' || pathname.startsWith('/fit-theories-demo/')
  // The founder-only Instagram dashboard ships its own shell.
  const isInstagramDashboard = pathname === '/instagram' || pathname.startsWith('/instagram/')

  if (isProspectDemo || isInstagramDashboard) return children

  return (
    <>
      <Navigation />
      <main id="main">{children}</main>
      <Footer />
      <Analytics />
      <MotionController />
      <JsonLd data={schema} />
    </>
  )
}
