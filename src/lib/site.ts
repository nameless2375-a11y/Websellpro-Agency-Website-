/**
 * Canonical site facts. Everything here must be verifiable.
 *
 * `url` never claims an unverified domain: it is NEXT_PUBLIC_SITE_URL when
 * set, else the host Vercel itself reports for this project, else localhost.
 * Claiming a domain that does not resolve puts a wrong value in every OG tag,
 * canonical link and sitemap entry. Set NEXT_PUBLIC_SITE_URL once the custom
 * domain resolves.
 */
/** Canonical host: www serves the site, and the apex 308-redirects to it (verified 2026-10-31). */
const PRODUCTION_URL = 'https://www.websellpro.si'
/**
 * The one published business number. The site already offers it for WhatsApp (thank-you page,
 * contact fallback), so the click-to-chat number is derived from it, never typed twice.
 * Digits only, country code first, as wa.me requires. Empty string = WhatsApp unavailable;
 * the enquiry journey then shows its "not configured" state instead of a dead link.
 */
const PHONE_HREF = 'tel:+919104641180'
export const siteConfig = {
  name: 'WebSellPro',
  tagline: 'A web studio for businesses that have outgrown a template',
  description:
    'We design and build production websites, and we show you the working site before you pay. Studio engagements for businesses that need more than a template, plus a fixed-price entry tier for local businesses.',
  url:
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.NODE_ENV === 'production' ? PRODUCTION_URL : 'http://localhost:3000'),
  contact: {
    email: 'hello@websellpro.si',
    phone: '+91 91046 41180',
    phoneHref: PHONE_HREF,
    whatsappNumber: PHONE_HREF.replace(/\D/g, ''),
    location: 'Gujarat, India',
  },
  // Only accounts that exist and are active belong here.
  links: {
    instagram: 'https://www.instagram.com/websellpro.si/',
    instagramHandle: '@websellpro.si',
  },
} as const

export type SiteConfig = typeof siteConfig
