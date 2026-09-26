import { Link } from 'react-router-dom'
import { COMPANY, SUBPROCESSORS } from './company'
import { LegalLayout, List, Mail, Section } from './LegalLayout'

export default function PrivacyPage() {
  const P = COMPANY.product
  return (
    <LegalLayout
      title="Privacy Policy"
      intro={
        <p>
          {COMPANY.entity} (“we”, “us”) operates {P}, a platform businesses use to manage social media, customer messages, AI assistants, calls and advertising in one place.
          This policy explains how we handle personal information in line with the <em>Privacy Act 1988</em> (Cth) and the Australian Privacy Principles (APPs).
        </p>
      }
    >
      <Section title="1. Who this policy covers">
        <List items={[
          <><strong>Customers and their team members</strong> — people who create an account or are invited to a workspace.</>,
          <><strong>End customers</strong> — people who message, comment on, call or submit a form to a business that uses {P}. For this information the business is responsible for its own privacy obligations, and we process it on the business’s behalf and according to its instructions.</>,
        ]} />
      </Section>

      <Section title="2. Information we collect">
        <List items={[
          <><strong>Account information:</strong> name, email address, password (stored only as a secure hash), job title, workspace and role.</>,
          <><strong>Business information:</strong> business name, industry, time zone, business hours, billing plan and invoices.</>,
          <><strong>Connected account data:</strong> when you connect a social or messaging account (for example a Facebook Page, Instagram business account or WhatsApp number), we receive the data the platform shares with your permission — page or account details, messages, comments, posts, reviews, lead form submissions and performance insights. Access tokens are encrypted and never shown in the app.</>,
          <><strong>Customer conversations and contacts:</strong> names, handles, phone numbers, email addresses, message content, attachments, notes, tags and deal information that you or your channels bring into {P}.</>,
          <><strong>Calls:</strong> for AI voice features, call recordings, transcripts and AI-generated summaries.</>,
          <><strong>Knowledge base content:</strong> documents and text you add so AI agents can answer questions.</>,
          <><strong>Technical data:</strong> log-in times, device and browser type, IP address and error reports, used to keep the service secure and working.</>,
        ]} />
        <p>We do not knowingly collect sensitive information (such as health information) unless a business chooses to handle it in its conversations. Businesses should not use {P} to collect sensitive information without the person’s consent.</p>
      </Section>

      <Section title="3. How we use information">
        <List items={[
          'To provide the service: show your inbox, publish your posts, run your AI agents and calls, and report on performance.',
          'To generate AI replies, summaries and writing suggestions using the content in your workspace and knowledge base.',
          'To send account emails such as confirmations, password resets, invitations and important service notices.',
          'To bill you and manage your subscription.',
          'To keep the service secure, prevent abuse and fix errors.',
          'To comply with the law and respond to lawful requests.',
        ]} />
        <p>
          We do not sell personal information, and we do not use your workspace data or your end customers’ messages to train our own AI models.
          To generate AI replies we send the relevant conversation and knowledge base content to the AI providers listed below; each provider handles it under its own terms, which for some service tiers allow the provider to use submitted content to improve its services.
        </p>
      </Section>

      <Section title="4. Data from social platforms">
        <p>
          We use data received from Meta (Facebook, Instagram, WhatsApp), Google and other platforms only to provide the features you have switched on, and in line with each platform’s terms and developer policies.
          We do not transfer that data to data brokers or use it for advertising profiles.
        </p>
        <p>
          <strong>Google user data:</strong> {P}’s use and transfer of information received from Google APIs adheres to the{' '}
          <a className="font-medium text-[#2b6cb0] hover:underline dark:text-accent" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.
        </p>
      </Section>

      <Section title="5. Who we share information with">
        <p>We share personal information only with service providers that help us run {P}, with the social platforms you connect (to send your replies and posts), and where the law requires it. Our service providers are:</p>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-130 text-left text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-3 py-2 font-semibold">Provider</th><th className="px-3 py-2 font-semibold">Purpose</th><th className="px-3 py-2 font-semibold">Location</th></tr>
            </thead>
            <tbody>
              {SUBPROCESSORS.map((s) => (
                <tr key={s.name} className="border-t border-border align-top">
                  <td className="px-3 py-2 font-medium">{s.name}</td><td className="px-3 py-2">{s.purpose}</td><td className="px-3 py-2 text-muted-foreground">{s.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="6. Overseas disclosure">
        <p>
          Our main database is currently hosted in {COMPANY.dataRegion}, and some service providers above are located in the United States and the European Union.
          By using {P} you acknowledge that personal information may be stored and processed outside Australia. We take reasonable steps, including contractual commitments from our providers, to ensure overseas recipients handle it consistently with the APPs.
        </p>
      </Section>

      <Section title="7. Security">
        <List items={[
          'Data is encrypted in transit (HTTPS) and at rest.',
          'Each business’s data is isolated with database-level access rules, and team roles limit what each person can see and do.',
          'Access tokens for connected accounts are encrypted with AES-256.',
          'API keys for our AI and email providers are kept on our servers and never sent to your browser.',
        ]} />
        <p>No system is perfectly secure. If a data breach is likely to cause serious harm, we will notify affected people and the Office of the Australian Information Commissioner (OAIC) as required by the Notifiable Data Breaches scheme.</p>
      </Section>

      <Section title="8. How long we keep information">
        <p>
          We keep workspace data while your account is active. When a workspace is deleted, its data is removed from our live systems within 30 days, and from backups within a further 30 days, unless we must keep it longer by law (for example tax records for invoices).
          See <Link to="/data-deletion" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Data deletion</Link> for how to request deletion.
        </p>
      </Section>

      <Section title="9. Access, correction and complaints">
        <p>You can view and update most of your information in the app. You can also ask us for access to, or correction of, the personal information we hold about you by emailing <Mail to={COMPANY.privacyEmail} />. We will respond within 30 days.</p>
        <p>If you are an end customer of a business that uses {P}, please contact that business first; we will help them respond to your request.</p>
        <p>
          If you have a privacy complaint, email us and we will investigate and reply within 30 days. If you are not satisfied, you can contact the{' '}
          <a className="font-medium text-[#2b6cb0] hover:underline dark:text-accent" href="https://www.oaic.gov.au" target="_blank" rel="noreferrer">Office of the Australian Information Commissioner</a>.
        </p>
      </Section>

      <Section title="10. Cookies">
        <p>We use only the browser storage needed to keep you logged in and remember preferences such as light or dark mode. We do not use advertising cookies.</p>
      </Section>

      <Section title="11. Changes to this policy">
        <p>We may update this policy as {P} changes. We will post the new version here and, for significant changes, email workspace owners.</p>
      </Section>

      <Section title="12. Contact us">
        <p>{COMPANY.entity}{COMPANY.abn ? ` (ABN ${COMPANY.abn})` : ''} · <Mail to={COMPANY.privacyEmail} /></p>
      </Section>
    </LegalLayout>
  )
}
