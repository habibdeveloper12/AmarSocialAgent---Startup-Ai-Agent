import { Bot, CalendarCheck, Clock, Flag, GitBranch, HelpCircle, ListChecks, MessageSquareText, Play, Tag, UserRoundCog, UsersRound } from 'lucide-react'
import type { Catalogue, SelectOpt } from './types'

const truncate = (s: string | undefined, n = 70) => (s ? (s.length > n ? `${s.slice(0, n)}…` : s) : '')

export const BASE_CONTACT_PROPERTIES: SelectOpt[] = [
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'company', label: 'Company' },
  { value: 'city', label: 'City / suburb' },
  { value: 'lead_status', label: 'Lead status' },
]

const OPERATORS: Record<string, string> = { contains: 'contains', not_contains: 'doesn’t contain', equals: 'is exactly', gte: '≥', lte: '≤', eq: '=' }

/** Node catalogue for the AI sales agent (types match handlers/flow.ts SalesNodeType). */
export function salesCatalogue(opts: { properties: SelectOpt[]; teams: SelectOpt[] }): Catalogue {
  const props = [...BASE_CONTACT_PROPERTIES, ...opts.properties.filter((p) => !BASE_CONTACT_PROPERTIES.some((b) => b.value === p.value))]
  return [
    {
      type: 'start', label: 'Start', description: 'Where every conversation begins', category: 'trigger', icon: Play, isStart: true, target: false,
      defaults: { label: 'Conversation starts' },
      summary: (d) => d.label || 'Conversation starts',
      fields: [{ key: 'label', label: 'Label', kind: 'text' }],
    },
    {
      type: 'message', label: 'Message', description: 'Send a message and continue', category: 'message', icon: MessageSquareText,
      defaults: { text: 'Thanks for reaching out! 👋' },
      summary: (d) => truncate(d.text),
      fields: [{ key: 'text', label: 'Message', kind: 'textarea', hint: 'Sent as-is. Keep it short and friendly.' }],
    },
    {
      type: 'question', label: 'Question', description: 'Ask and save the answer to a contact property', category: 'message', icon: HelpCircle,
      defaults: { text: 'What’s the best email to reach you on?', property: 'email' },
      summary: (d) => `${truncate(d.text, 50)}${d.property ? ` → ${d.property}` : ''}`,
      fields: [
        { key: 'text', label: 'Question', kind: 'textarea' },
        { key: 'property', label: 'Save answer to', kind: 'select', options: props, hint: 'The reply is stored on the contact record.' },
      ],
    },
    {
      type: 'buttons', label: 'Quick replies', description: 'Offer buttons; each option can branch', category: 'message', icon: ListChecks,
      defaults: { text: 'What can I help you with?', options: ['Book an appointment', 'Pricing', 'Something else'] },
      outputs: (d) => ((d.options as string[]) ?? []).map((o, i) => ({ id: `opt-${i}`, label: o || `Option ${i + 1}` })),
      listHandles: { key: 'options', prefix: 'opt-' },
      summary: (d) => truncate(d.text, 60),
      fields: [
        { key: 'text', label: 'Prompt', kind: 'textarea' },
        { key: 'options', label: 'Options', kind: 'list', max: 6, min: 1, placeholder: 'Add a quick reply', hint: 'Each option gets its own branch on the canvas.' },
      ],
    },
    {
      type: 'condition', label: 'Condition', description: 'Branch on the message or lead score', category: 'logic', icon: GitBranch, requireAllOutputs: true,
      defaults: { label: 'Mentions pricing?', field: 'message', operator: 'contains', value: 'price, cost, how much' },
      outputs: () => [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }],
      summary: (d) => d.label || `${d.field === 'lead_score' ? 'Lead score' : 'Message'} ${OPERATORS[d.operator] ?? d.operator} ${truncate(String(d.value ?? ''), 30)}`,
      fields: [
        { key: 'label', label: 'Label', kind: 'text', placeholder: 'e.g. Emergency?' },
        { key: 'field', label: 'Check', kind: 'select', options: [{ value: 'message', label: 'Contact’s message' }, { value: 'lead_score', label: 'Lead score' }] },
        { key: 'operator', label: 'Operator', kind: 'select', options: [
          { value: 'contains', label: 'Contains any of' }, { value: 'not_contains', label: 'Doesn’t contain' }, { value: 'equals', label: 'Is exactly' },
          { value: 'gte', label: 'Is at least (score)' }, { value: 'lte', label: 'Is at most (score)' },
        ] },
        { key: 'value', label: 'Value', kind: 'text', hint: 'Separate keywords with commas. For lead score use a number.' },
      ],
    },
    {
      type: 'ai_answer', label: 'AI answer', description: 'Answer from the knowledge base', category: 'ai', icon: Bot, allowDeadEnd: true,
      defaults: { label: 'Answer from knowledge base', fallback: 'Let me check with the team and get back to you.' },
      outputs: () => [{ id: null, label: 'On booking intent' }],
      summary: (d) => d.label || 'Answer from knowledge base',
      fields: [
        { key: 'label', label: 'Label', kind: 'text' },
        { key: 'fallback', label: 'Fallback when unsure', kind: 'textarea', hint: 'Low-confidence answers follow your handoff rules.' },
      ],
    },
    {
      type: 'book_meeting', label: 'Book meeting', description: 'Share a booking link', category: 'action', icon: CalendarCheck,
      defaults: { text: 'You can pick a time that suits here:', link: 'https://cal.amarsocial.chat/book', duration: 30 },
      summary: (d) => `${d.duration ?? 30} min · ${truncate(d.link, 36)}`,
      fields: [
        { key: 'text', label: 'Message', kind: 'textarea' },
        { key: 'link', label: 'Booking link', kind: 'text' },
        { key: 'duration', label: 'Duration (minutes)', kind: 'number' },
      ],
    },
    {
      type: 'update_crm', label: 'Update CRM', description: 'Set a contact property', category: 'action', icon: UserRoundCog,
      defaults: { property: 'lead_status', value: 'contacted' },
      summary: (d) => `${d.property ?? '—'} = ${d.value ?? ''}`,
      fields: [
        { key: 'property', label: 'Property', kind: 'select', options: props },
        { key: 'value', label: 'Value', kind: 'text' },
      ],
    },
    {
      type: 'tag_contact', label: 'Tag contact', description: 'Add a tag to the contact', category: 'action', icon: Tag,
      defaults: { tag: 'lead' },
      summary: (d) => (d.tag ? `#${d.tag}` : ''),
      fields: [{ key: 'tag', label: 'Tag', kind: 'text' }],
    },
    {
      type: 'handoff', label: 'Handoff to human', description: 'Route to your team', category: 'handoff', icon: UsersRound,
      defaults: { team: opts.teams[0]?.label ?? 'Reception', message: 'I’m bringing in a member of our team — they’ll reply shortly.' },
      outputs: () => [],
      summary: (d) => `→ ${d.team || 'Team'}`,
      fields: [
        { key: 'team', label: 'Team', kind: 'select', options: opts.teams.map((t) => ({ value: t.label, label: t.label })) },
        { key: 'message', label: 'Holding message', kind: 'textarea' },
      ],
    },
    {
      type: 'wait', label: 'Wait', description: 'Pause before the next step', category: 'logic', icon: Clock,
      defaults: { seconds: 3 },
      summary: (d) => `Wait ${d.seconds ?? 0}s`,
      fields: [{ key: 'seconds', label: 'Seconds', kind: 'number', hint: 'Adds a natural typing pause.' }],
    },
    {
      type: 'end', label: 'End', description: 'Finish the conversation', category: 'end', icon: Flag,
      defaults: { text: 'Thanks for chatting! 😊' },
      outputs: () => [],
      summary: (d) => truncate(d.text) || 'End',
      fields: [{ key: 'text', label: 'Closing message (optional)', kind: 'textarea' }],
    },
  ]
}
