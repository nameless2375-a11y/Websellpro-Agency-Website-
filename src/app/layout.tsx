import type { Metadata, Viewport } from 'next'
import { Inter, Instrument_Serif, Geist_Mono } from 'next/font/google'
import './globals.css'
import './studio.css'
import { siteConfig } from '@/lib/site'
import Navigation from '@/components/layout/Navigation'
import Footer from '@/components/layout/Footer'
import Analytics from '@/components/layout/Analytics'
import JsonLd from '@/components/layout/JsonLd'
import { siteGraph } from '@/lib/schema'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

/** Labels, URLs and step numbers on the dark studio home page. Small, so only the used weights load. */
const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-geist-mono',
  display: 'swap',
})

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-instrument-serif',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    // Kept under 60 characters so Google does not truncate the home title in results.
    default: `${siteConfig.name} — A web studio for businesses beyond templates`,
    template: `%s — ${siteConfig.name}`,
  },
  description: siteConfig.description,
  // './' resolves against metadataBase + each page's own path, so every route
  // gets its own absolute canonical from this one declaration.
  alternates: { canonical: './' },
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    url: siteConfig.url,
    siteName: siteConfig.name,
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: siteConfig.name,
    description: siteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
  },
  // Search Console "HTML tag" verification, only if the founder chooses it over the DNS TXT
  // record. The token is theirs to supply; nothing is rendered while the variable is unset.
  ...(process.env.NEXT_PUBLIC_GSC_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } }
    : {}),
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#090e0c',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${instrumentSerif.variable} ${geistMono.variable}`}>
      <body className="bg-paper font-sans text-ink-body antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-6 focus:top-6 focus:z-[100] focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <Navigation />
        <main id="main">{children}</main>
        <Footer />
        <Analytics />
        <JsonLd data={siteGraph()} />
      </body>
    </html>
  )
}
