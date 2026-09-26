import { Link } from 'react-router-dom'
import { COMPANY } from './company'
import { LegalLayout, List, Mail, Section } from './LegalLayout'

// Public data deletion instructions — the "Data Deletion Instructions URL" required by Meta app review.
export default function DataDeletionPage() {
  const P = COMPANY.product
  return (
    <LegalLayout title="Data deletion" intro={<p>How to remove your data, or data a connected platform shared with {P}.</p>}>
      <Section title="Disconnect a social or messaging account">
        <List items={[
          <>Log in to {P} and open <strong>Channels</strong>.</>,
          <>Open the connected account and choose <strong>Disconnect</strong>. We immediately stop receiving its data and delete the stored access token.</>,
          <>You can also remove {P} from the platform itself — for example in Facebook: <em>Settings &amp; privacy → Settings → Business integrations → {P} → Remove</em>.</>,
        ]} />
      </Section>

      <Section title="Delete your workspace or account">
        <p>
          A workspace owner can ask us to delete the whole workspace — including conversations, contacts, posts, call recordings, knowledge base and connected account data — by emailing <Mail /> from the owner’s email address with the subject <strong>“Delete my data”</strong>.
          Team members can ask for their own account to be deleted the same way.
        </p>
        <p>We confirm the request within 2 business days, delete the data from our live systems within 30 days, and from backups within a further 30 days. We keep only what the law requires, such as tax invoices.</p>
      </Section>

      <Section title="If you messaged a business that uses AmarSocialChat">
        <p>
          Businesses control the conversations in their own workspace. Please ask the business to delete your information. If you can’t reach them, email <Mail /> with the business name and the account or number you contacted from, and we will pass on and help action your request.
        </p>
      </Section>

      <Section title="Requests from Facebook or Instagram users">
        <p>
          If you use Facebook Login or connected a Meta account and want your data removed, follow the steps above or email <Mail /> with the subject “Delete my data”. We will delete all data we received from Meta for your account and send you a confirmation.
        </p>
      </Section>

      <p className="text-sm text-muted-foreground">More about how we handle data in our <Link to="/privacy" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Privacy Policy</Link>.</p>
    </LegalLayout>
  )
}
