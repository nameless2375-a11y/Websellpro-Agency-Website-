import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import LegalPage from '@/components/primitives/LegalPage'
import { siteConfig } from '@/lib/site'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

export const metadata: Metadata = pageMeta(
  'Privacy',
  'What personal data we collect when you contact us or connect Instagram, why we use it, cookies and analytics, retention, and your rights to access or delete it.',
  '/privacy',
)

export default function PrivacyPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Privacy', '/privacy')} />
      <LegalPage
        title="Privacy"
        lead="Short, because we collect very little. If you have a question this does not answer, email us and you will get a real reply."
        updated="09 December 2026 (privacy-2026-12-09)"
        clauses={[
        {
          heading: 'What we collect',
          body: 'What you give us: your name, email address, optional phone number, business name, type of business, optional budget range and package interest, and your message, when you use the enquiry form or write to us directly. Package and budget guidance is added to your message so we can reply accurately; it is not sent to analytics. With the form we also keep a reference number, the page you first arrived on, the website that sent you (its host name only) and any campaign tags in the link you followed, so we know which of our channels is working. There is no account to create. We ask you to tick a box agreeing to us using these details to reply; that agreement is stored with the enquiry.',
        },
        {
          heading: 'Why we use it',
          body: 'To reply to you and to carry out work you have asked us to do. We do not add you to a marketing list, and we do not sell or share your details with anyone for their own purposes.',
        },
        {
          heading: 'Where it goes',
          body: 'Form submissions are delivered to our own systems and to a spreadsheet we control. Our site is hosted on Vercel, which processes standard request data under its own privacy terms. To stop spam, the form briefly holds the sending IP address in memory (minutes, never stored) to limit repeat submissions. If you connect Instagram (see below), the integration calls Meta’s Graph API and stores data in the Neon database that powers the dashboard — neither is your enquiry data.',
        },
        {
          heading: 'Instagram account connection',
          body: 'Connecting your Instagram professional account to our dashboard is optional. You authorise us through Meta’s OAuth flow so we can access your account on your behalf. Meta issues an access token, which we store encrypted in our database. The token is decrypted only on our server, immediately before a call to Meta’s Graph API, and is never shown in the dashboard, sent in a reply or message, or committed to the repository. You can disconnect at any time from the Instagram settings page; disconnecting deletes the stored token from our database (see “How long we keep it” and “Disconnecting and deletion”).',
        },
        {
          heading: 'Information we access from Instagram',
          body: 'With your authorisation we read, through Meta’s Graph API: your Instagram account ID, username, name, biography, profile picture, website, and follower and media counts; your media items (captions, media type, permalinks, timestamps, like and comment counts); and account- and media-level insights (reach, views, likes, comments, shares, saves and similar metrics). We read this to show your connection overview and analytics snapshot in the dashboard. We do not download or store your photos or videos themselves.',
        },
        {
          heading: 'Information we store from Instagram',
          body: 'We store the encrypted access token so the connection can be reused, plus daily analytics snapshots (metric values such as followers, reach and engagement) and a record of each sync run. If a webhook subscription is active, we also store normalised webhook events — for example comments and mentions on your media, and messages received — including the raw payload Meta sends, which may contain comment text and usernames. We store only what the integration needs to display, and we do not store Instagram content for any other purpose.',
        },
        {
          heading: 'Comments and messaging data',
          body: 'Where the integration processes them, comments and messages arrive through Meta webhooks and are normalised and stored so they can be viewed in the dashboard. Public comment replies and outbound messages are disabled unless explicitly enabled by the account holder; the dashboard never sends a direct message, publishes a post, or replies to a comment without that separate approval.',
        },
        {
          heading: 'Webhook events',
          body: 'When a webhook subscription is active, Meta delivers event notifications (comments, mentions, messages) to our webhook endpoint. We verify each delivery’s signature before accepting it, normalise the event, and store it with a deduplication key so the same event is not processed twice. The raw event payload is stored exactly as Meta sent it.',
        },
        {
          heading: 'Cookies and analytics',
          body: process.env.NEXT_PUBLIC_GA_ID
            ? 'We use Google Analytics 4 (GA4) to understand how visitors use this site — which pages are viewed, how visitors move between pages, and which channels bring people here. This helps us improve the site and our services. No advertising cookies are set, and no data is sold or shared for advertising.'
            : 'This site sets no tracking or advertising cookies and runs no analytics. If we add analytics later, this page will be updated before it goes live, not after.',
        },
        {
          heading: 'What analytics measures (when you accept)',
          body: process.env.NEXT_PUBLIC_GA_ID
            ? 'If you accept the consent banner, GA4 records: pages viewed and the order they are visited; clicks on contact links (WhatsApp, email, phone) and primary call-to-action buttons (labelled internally, e.g. "hero_primary", "hero_secondary", "nav_cta", "services_cta", "work_cta"); the first interaction with the contact form; and a successful form submission (counted as a lead). IP addresses are anonymised. No names, email addresses, phone numbers, message content, or any other personal data is ever sent to analytics.'
            : 'Not applicable — analytics is not configured.',
        },
        {
          heading: 'Your analytics choice',
          body: process.env.NEXT_PUBLIC_GA_ID
            ? 'Analytics is optional. The consent banner appears on your first visit. Choose "Accept" to enable measurement, or "Decline" to disable it — in that case nothing is loaded and no events are sent. Your choice is saved in your browser (localStorage) and respected on every visit. To change your decision later, clear this site\'s data in your browser settings and the banner will reappear. You can also visit this page at any time to review the policy.'
            : 'Not applicable — analytics is not configured.',
        },
        {
          heading: 'How long we keep it',
          body: 'Enquiries that do not become projects are kept while they are still useful to answer, and deleted on request. Project records are kept for as long as we have a working relationship and a reasonable period afterwards. For Instagram, the access token and its analytics snapshots and webhook events are kept until you disconnect your account. There is no automatic deletion of this data; to have it deleted, email us and we will remove it manually (see “Disconnecting and deletion”).',
        },
        {
          heading: 'Disconnecting and deletion',
          body: 'To disconnect Instagram, open the Instagram settings page in the dashboard and choose Disconnect. This deletes the stored encrypted token from our database. It is a local action only: we do not send a revocation request to Meta, so your token may still be valid on Meta’s side until you remove our app’s permission in your Instagram or Meta settings. To request deletion of the personal data we hold — an enquiry, your Instagram token, or associated analytics or webhook data — email us at hello@websellpro.si and say what you want deleted. You do not need to give a reason. Include your Instagram account ID or username so we can identify the right records. There is no automated deletion callback; we act on deletion requests manually and as soon as practicable, and we will reply to tell you when it is done. Some records may be kept briefly where required for a legal obligation or to prevent abuse.',
        },
        {
          heading: 'Your rights',
          body: `Ask us for a copy of what we hold, a correction, or deletion, and we will do it. Email ${siteConfig.contact.email} and say what you want; you do not need to give a reason.`,
        },
        {
          heading: 'Third-party service providers',
          body: 'The services involved in this site and the Instagram integration are: Vercel (site hosting), Neon (database for the Instagram dashboard), and Meta (Facebook Graph API, which issues access tokens and receives our API calls). Each operates under its own privacy terms. We do not share your data with any other third party.',
        },
      ]}
      />
    </>
  )
}
