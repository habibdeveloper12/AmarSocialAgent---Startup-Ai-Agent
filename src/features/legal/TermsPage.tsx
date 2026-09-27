import { Link } from 'react-router-dom'
import { COMPANY } from './company'
import { LegalLayout, List, Mail, Section } from './LegalLayout'

export default function TermsPage() {
  const P = COMPANY.product
  const link = 'font-medium text-[#2b6cb0] hover:underline dark:text-accent'
  return (
    <LegalLayout
      title="Terms of Service"
      intro={<p>These terms are an agreement between you (the business or person using {P}) and {COMPANY.entity}. By creating an account or using {P}, you agree to them. If you use {P} for a business, you confirm you are authorised to accept these terms for it.</p>}
    >
      <Section title="1. The service">
        <p>{P} lets you connect social media and messaging accounts, manage conversations and comments, publish posts, run AI chat and voice agents, and manage advertising. Features depend on your plan and on what each connected platform allows.</p>
      </Section>

      <Section title="2. Your account">
        <List items={[
          'Give accurate details and keep your password secure. You are responsible for activity under your account and your workspace.',
          'Workspace owners and admins control who has access and which role each person has.',
          'Tell us promptly at the email below if you suspect unauthorised access.',
        ]} />
      </Section>

      <Section title="3. Free trial, plans and payment">
        <List items={[
          'New workspaces start on the free Starter plan. No payment details are needed to start.',
          'Paid plans are billed in advance, monthly or yearly, in Australian dollars. Prices are shown excluding GST, and GST is added where it applies.',
          'Plans include allowances (for example channels, team seats, AI conversations and voice minutes). If you go over, we may ask you to upgrade or limit usage until the next period.',
          'You can cancel at any time; your plan stays active until the end of the paid period. Except where the law requires, payments are not refundable for partial periods.',
          'We may change prices with at least 30 days’ notice by email. Changes apply from your next billing period.',
        ]} />
      </Section>

      <Section title="4. Connected platforms">
        <p>
          When you connect a platform such as Facebook, Instagram, WhatsApp, Google or TikTok, you must follow that platform’s terms and policies — for example WhatsApp’s messaging rules and 24-hour reply window, and advertising policies.
          Platforms can change or withdraw features, and we are not responsible for their outages or decisions (such as suspending an account). You can disconnect a platform at any time.
        </p>
      </Section>

      <Section title="5. Acceptable use">
        <p>You must not use {P} to:</p>
        <List items={[
          'send spam or messages people have not agreed to receive, or break the Spam Act 2003 (Cth) or the Do Not Call Register Act 2006 (Cth);',
          'place automated or AI calls without the consent and disclosures the law requires;',
          'mislead or deceive people, including by pretending an AI agent is a human when asked;',
          'harass, threaten or discriminate against anyone, or share illegal or harmful content;',
          'collect sensitive information without consent, or break privacy laws;',
          'break into, overload, reverse-engineer or resell the service without our written permission.',
        ]} />
        <p>We may suspend or close accounts that break these rules, and will usually give notice first unless there is a risk of harm.</p>
      </Section>

      <Section title="6. AI features">
        <List items={[
          'AI agents generate replies from your knowledge base and settings. AI can make mistakes, so check important information and use the human hand-off settings for sensitive topics.',
          'You are responsible for the content your AI agents and team send, and for keeping your knowledge base accurate.',
          'We do not use your data to train our own AI models. AI providers process the content we send them under their own terms, as described in our Privacy Policy.',
        ]} />
      </Section>

      <Section title="7. Your content and data">
        <p>
          You own the content and data you bring into {P}. You give us permission to host, process and transmit it only as needed to provide the service. Our{' '}
          <Link to="/privacy" className={link}>Privacy Policy</Link> explains how we handle personal information. You are responsible for having the right to use the data you upload, including your customers’ personal information.
        </p>
        <p>You can export your data and delete your workspace at any time; see <Link to="/data-deletion" className={link}>Data deletion</Link>.</p>
      </Section>

      <Section title="8. Availability and changes">
        <p>We work to keep {P} available and secure, but we do not promise it will be uninterrupted or error-free. We may improve, change or remove features; if we remove a major paid feature, we will tell you in advance.</p>
      </Section>

      <Section title="9. Australian Consumer Law">
        <p>Nothing in these terms excludes, restricts or modifies any consumer guarantee, right or remedy you have under the Australian Consumer Law or other laws that cannot be excluded.</p>
      </Section>

      <Section title="10. Liability">
        <p>
          To the extent the law allows: we are not liable for indirect or consequential loss (such as lost profits, revenue or data), and our total liability to you in any 12-month period is limited to the fees you paid us in that period.
          Where our liability for a failure to meet a consumer guarantee can be limited, it is limited to supplying the services again or paying the cost of having them supplied again.
        </p>
      </Section>

      <Section title="11. Ending the agreement">
        <p>You can stop using {P} and delete your workspace at any time. We may end these terms with 30 days’ notice, or immediately for a serious breach. After closure we delete your data as described in our Privacy Policy.</p>
      </Section>

      <Section title="12. General">
        <p>These terms are governed by the laws of {COMPANY.jurisdiction}, and you agree to the non-exclusive jurisdiction of its courts. If part of these terms is unenforceable, the rest still applies. We may update these terms and will notify workspace owners of significant changes.</p>
      </Section>

      <Section title="13. Contact">
        <p>{COMPANY.entity}{COMPANY.abn ? ` (ABN ${COMPANY.abn})` : ''} · <Mail /></p>
      </Section>
    </LegalLayout>
  )
}
