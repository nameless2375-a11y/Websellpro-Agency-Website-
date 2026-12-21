import type { Metadata } from 'next'
import { pageMeta } from '@/lib/meta'
import LegalPage from '@/components/primitives/LegalPage'
import { siteConfig } from '@/lib/site'
import JsonLd from '@/components/layout/JsonLd'
import { breadcrumb } from '@/lib/schema'

export const metadata: Metadata = pageMeta(
  'Data Deletion Instructions',
  'How to disconnect Instagram, delete the personal data we hold — including WhatsApp message records — and what happens after you ask. Send requests to hello@websellpro.si.',
  '/data-deletion',
)

const email = siteConfig.contact.email

/** The deletion address as a working mailto link. */
function ContactLink() {
  return (
    <a href={`mailto:${email}`} className="text-accent underline underline-offset-4">
      {email}
    </a>
  )
}

export default function DataDeletionPage() {
  return (
    <>
      <JsonLd data={breadcrumb('Data deletion', '/data-deletion')} />
      <LegalPage
        title="Data deletion"
        lead="You can disconnect Instagram at any time and ask us to delete the personal data we hold about you. There is no automated deletion; requests are handled by a real person. Email hello@websellpro.si."
        updated="20 December 2026 (data-deletion-2026-12-20)"
        clauses={[
        {
          heading: 'Who can ask',
          body: 'Anyone whose personal data we hold: someone who sent us a website enquiry, and someone whose Instagram account is connected to our dashboard. If we hold WhatsApp message records involving a number, the person behind that number can ask about those records too.',
        },
        {
          heading: 'What information may be processed',
          body: 'If you connect your Instagram professional account to our dashboard, the integration may process: your Instagram account ID, username, name, biography, profile picture, website, and follower and media counts; your media items (captions, media type, permalinks, timestamps, like and comment counts); and account- and media-level insights such as reach, views, likes, comments, shares and saves. If a webhook subscription is active, it may also process comments, mentions and messages on your media, including the text and usernames Meta sends. We store the access token encrypted, plus analytics snapshots and webhook events. Your photos and videos themselves are not downloaded or stored by us. Website enquiries (name, email, phone, message) are covered by the Privacy Policy.',
        },
        {
          heading: 'How to disconnect Instagram',
          body: 'Open the Instagram settings page in the dashboard and choose Disconnect. This deletes the stored encrypted access token from our database. Disconnecting is a local action: we do not tell Meta to revoke the token, so it may remain valid on Meta’s side. To fully remove Meta’s access, also go to your Instagram or Meta settings and remove our app’s permission. You can reconnect to our dashboard at any time afterwards.',
        },
        {
          heading: 'How to request deletion of your data',
          body: (
            <>
              Email us at <ContactLink /> and say which data you want deleted — for example your
              website enquiry, your Instagram access token, your Instagram analytics snapshots and
              webhook events, or WhatsApp message records involving your number. There is no
              automated deletion and no self-service delete button; a real person will carry out the
              request manually.
            </>
          ),
        },
        {
          heading: 'What to include in your request',
          body: 'Include your email address (for enquiries), your Instagram account ID or username (for Instagram data), or the phone number you messaged from (for WhatsApp records), and say clearly what you want deleted. You do not need to give a reason. Because deletion removes access to real accounts and records, we may need to satisfy ourselves that the request comes from you — or from someone you authorise — over the account in question. If you are not sure what we hold, you can ask for a copy first; we will reply with what we have before anything is deleted.',
        },
        {
          heading: 'Where to send the request',
          body: (
            <>
              Email <ContactLink />. This is the same address used for enquiries and for privacy
              requests, and it is answered by a real person.
            </>
          ),
        },
        {
          heading: 'What happens after your request',
          body: 'We will confirm receipt, then delete the records you asked for from our database. Deleting your Instagram token removes the connection so the dashboard can no longer read your account; deleting analytics snapshots or webhook events removes those records. We will reply when the deletion is done. Because there is no automated process, deletion takes however long it takes a person to carry it out — we do not promise a fixed timeframe, and we will not claim one.',
        },
        {
          heading: 'Revoking access in Meta is not the same as deletion',
          body: 'Removing our app’s permission in your Instagram or Meta settings stops future access, but it does not delete data we already stored, and it does not remove records from the spreadsheet or database. Conversely, disconnecting from our dashboard deletes the stored token but may leave it valid on Meta’s side. To be thorough, do both — and then send the deletion request above.',
        },
        {
          heading: 'Data we may need to keep',
          body: 'We do not keep your data longer than needed for the purpose it was collected. We may keep a record briefly where required by a legal obligation or to prevent abuse, but we will not use it for anything else once you have asked for it to be deleted.',
        },
      ]}
      />
    </>
  )
}