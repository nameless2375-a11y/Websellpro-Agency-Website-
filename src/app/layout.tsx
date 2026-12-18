import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import './studio.css'
import { siteConfig } from '@/lib/site'
import RootChrome from '@/components/layout/RootChrome'
import { siteGraph } from '@/lib/schema'

/*
 * Fonts are self-hosted (files in ./fonts, subset to the Latin + punctuation +
 * currency + arrows the site uses). next/font/google fetches its CSS from
 * fonts.googleapis.com at build time, and its loader crashes on any returned URL
 * without a known font-file extension (`/\.(woff|woff2|eot|ttf|otf)$/.exec(url)[1]`)
 * — which is what broke the Vercel Preview builds. Local files keep the exact
 * typefaces with no network dependency at build time.
 */

const inter = localFont({
  src: './fonts/inter-var.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
})

/** Labels, URLs and step numbers on the dark studio home page. Small, so only the used weights load. */
const geistMono = localFont({
  src: [
    { path: './fonts/geist-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/geist-mono-500.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-geist-mono',
  display: 'swap',
})

const instrumentSerif = localFont({
  src: './fonts/instrument-serif-400.woff2',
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
      <head>
        {/* Preload LCP hero images for faster LCP on homepage */}
        <link rel="preload" href="/3d/kettle-and-kiln-d-lite.webp" as="image" type="image/webp" />
        <link rel="preload" href="/3d/kettle-and-kiln-m-lite.webp" as="image" type="image/webp" />
      </head>
      <body className="bg-paper font-sans text-ink-body antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-6 focus:top-6 focus:z-[100] focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <RootChrome schema={siteGraph()}>{children}</RootChrome>
      </body>
    </html>
  )
}
