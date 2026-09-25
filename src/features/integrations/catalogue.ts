// Static catalogue metadata for third-party integrations. Connection state lives in the `integrations` table.

export type IntegrationCategory = 'CRM' | 'Calendar' | 'Team chat' | 'Automation' | 'Payments' | 'Commerce'
export type AuthKind = 'oauth' | 'api_key'

export interface ConfigField {
  key: string
  label: string
  type: 'select' | 'text' | 'switch'
  options?: { value: string; label: string }[]
  placeholder?: string
  hint?: string
  default: string | boolean
}

export interface IntegrationDef {
  provider: string
  name: string
  category: IntegrationCategory
  description: string
  colour: string
  /** Text colour on the brand tile (#393939 on light/orange/blue fills per brand rules). */
  onColour: string
  monogram: string
  auth: AuthKind
  /** Label for the API key / token field when auth is api_key. */
  keyLabel?: string
  keyPlaceholder?: string
  scopes: string[]
  fields: ConfigField[]
  docsHint: string
}

const bool = (key: string, label: string, def: boolean, hint?: string): ConfigField => ({ key, label, type: 'switch', default: def, hint })

export const INTEGRATIONS: IntegrationDef[] = [
  {
    provider: 'hubspot', name: 'HubSpot', category: 'CRM', colour: '#FF7A59', onColour: '#393939', monogram: 'Hs', auth: 'oauth',
    description: 'Sync contacts, lead status and conversation timelines with HubSpot CRM.',
    scopes: ['Read and write contacts', 'Create timeline events', 'Read and write deals'],
    fields: [
      { key: 'sync_direction', label: 'Sync direction', type: 'select', default: 'two-way', options: [{ value: 'two-way', label: 'Two-way sync' }, { value: 'to-hubspot', label: 'AmarSocialChat → HubSpot' }, { value: 'from-hubspot', label: 'HubSpot → AmarSocialChat' }] },
      bool('sync_conversations', 'Log conversations to the contact timeline', true),
      bool('create_deals', 'Create a deal when a lead is qualified', false),
    ],
    docsHint: 'Contacts are matched by email, then phone number.',
  },
  {
    provider: 'zoho', name: 'Zoho CRM', category: 'CRM', colour: '#E42527', onColour: '#FFFFFF', monogram: 'Z', auth: 'oauth',
    description: 'Push qualified leads and notes into Zoho CRM modules.',
    scopes: ['Read and write Leads and Contacts', 'Create notes'],
    fields: [
      { key: 'module', label: 'Create new leads as', type: 'select', default: 'Leads', options: [{ value: 'Leads', label: 'Leads' }, { value: 'Contacts', label: 'Contacts' }] },
      { key: 'data_centre', label: 'Data centre', type: 'select', default: 'au', options: [{ value: 'au', label: 'Australia (zoho.com.au)' }, { value: 'com', label: 'United States (zoho.com)' }, { value: 'eu', label: 'Europe (zoho.eu)' }] },
    ],
    docsHint: 'Use the data centre your Zoho organisation was created in.',
  },
  {
    provider: 'gohighlevel', name: 'GoHighLevel', category: 'CRM', colour: '#188BF6', onColour: '#393939', monogram: 'GH', auth: 'api_key', keyLabel: 'Location API key', keyPlaceholder: 'eyJhbGciOi…',
    description: 'Sync contacts and opportunities with a GoHighLevel sub-account.',
    scopes: ['Contacts', 'Opportunities', 'Calendars'],
    fields: [
      { key: 'location_id', label: 'Location ID', type: 'text', default: '', placeholder: 'e.g. ve9EPM428h8vShlRW1KT' },
      { key: 'pipeline', label: 'Opportunity pipeline', type: 'text', default: 'Sales pipeline' },
    ],
    docsHint: 'Find the key under Settings → Business profile in your sub-account.',
  },
  {
    provider: 'salesforce', name: 'Salesforce', category: 'CRM', colour: '#00A1E0', onColour: '#393939', monogram: 'Sf', auth: 'oauth',
    description: 'Create leads, log activities and keep owners in sync with Salesforce.',
    scopes: ['Access and manage your data (api)', 'Perform requests at any time (refresh_token)'],
    fields: [
      { key: 'object', label: 'Create records as', type: 'select', default: 'Lead', options: [{ value: 'Lead', label: 'Lead' }, { value: 'Contact', label: 'Contact' }] },
      bool('log_activities', 'Log conversations as activities', true),
    ],
    docsHint: 'Requires Salesforce Professional edition or higher with API access.',
  },
  {
    provider: 'google_calendar', name: 'Google Calendar', category: 'Calendar', colour: '#4285F4', onColour: '#393939', monogram: 'GC', auth: 'oauth',
    description: 'Let AI agents check availability and book appointments into your calendar.',
    scopes: ['View your calendars', 'Create and edit events'],
    fields: [
      { key: 'calendar', label: 'Booking calendar', type: 'select', default: 'primary', options: [{ value: 'primary', label: 'Primary calendar' }, { value: 'appointments', label: 'Appointments' }, { value: 'team', label: 'Team schedule' }] },
      { key: 'buffer', label: 'Buffer between bookings', type: 'select', default: '15', options: [{ value: '0', label: 'None' }, { value: '15', label: '15 minutes' }, { value: '30', label: '30 minutes' }] },
    ],
    docsHint: 'Only free/busy information is shared with AI agents.',
  },
  {
    provider: 'calendly', name: 'Calendly', category: 'Calendar', colour: '#006BFF', onColour: '#FFFFFF', monogram: 'C', auth: 'oauth',
    description: 'Share booking links in chats and log scheduled meetings on the contact.',
    scopes: ['Read event types', 'Receive booking webhooks'],
    fields: [{ key: 'event_type', label: 'Default event type', type: 'select', default: '30min', options: [{ value: '15min', label: '15 minute chat' }, { value: '30min', label: '30 minute consult' }, { value: '60min', label: '60 minute assessment' }] }],
    docsHint: 'Bookings made through shared links are matched to the conversation.',
  },
  {
    provider: 'slack', name: 'Slack', category: 'Team chat', colour: '#4A154B', onColour: '#FFFFFF', monogram: 'Sl', auth: 'oauth',
    description: 'Get handoff alerts, new leads and failed posts in a Slack channel.',
    scopes: ['Post messages to channels', 'View basic channel information'],
    fields: [
      { key: 'channel', label: 'Slack channel', type: 'text', default: '#leads', placeholder: '#leads' },
      bool('notify_handoffs', 'Handoffs to a human', true),
      bool('notify_leads', 'New leads', true),
      bool('notify_failures', 'Failed posts and ad alerts', false),
    ],
    docsHint: 'Invite the AmarSocialChat app to private channels first.',
  },
  {
    provider: 'zapier', name: 'Zapier', category: 'Automation', colour: '#FF4F00', onColour: '#393939', monogram: 'Zp', auth: 'api_key', keyLabel: 'Zapier API key', keyPlaceholder: 'Paste the key shown in Zapier',
    description: 'Trigger Zaps from new leads, messages and handoffs across 6,000+ apps.',
    scopes: ['Triggers: new lead, new message, handoff', 'Actions: create contact, send message'],
    fields: [bool('include_transcript', 'Include the conversation transcript in triggers', false)],
    docsHint: 'Generate a key under Integrations → API keys, then paste it into Zapier.',
  },
  {
    provider: 'make', name: 'Make', category: 'Automation', colour: '#6D00CC', onColour: '#FFFFFF', monogram: 'M', auth: 'api_key', keyLabel: 'Make connection token', keyPlaceholder: 'mk_…',
    description: 'Build visual scenarios with AmarSocialChat triggers and actions.',
    scopes: ['Webhooks for workspace events', 'Create contacts and messages'],
    fields: [{ key: 'region', label: 'Make region', type: 'select', default: 'eu1', options: [{ value: 'eu1', label: 'EU1' }, { value: 'us1', label: 'US1' }] }],
    docsHint: 'Uses the same events as Webhooks, with retries handled by Make.',
  },
  {
    provider: 'n8n', name: 'n8n', category: 'Automation', colour: '#EA4B71', onColour: '#393939', monogram: 'n8', auth: 'api_key', keyLabel: 'n8n instance URL', keyPlaceholder: 'https://n8n.example.com.au',
    description: 'Self-hosted workflow automation using AmarSocialChat nodes.',
    scopes: ['Webhooks for workspace events', 'REST API access with an API key'],
    fields: [{ key: 'instance_url', label: 'Instance URL', type: 'text', default: '', placeholder: 'https://n8n.example.com.au' }],
    docsHint: 'Your instance must be reachable over HTTPS.',
  },
  {
    provider: 'stripe', name: 'Stripe', category: 'Payments', colour: '#635BFF', onColour: '#FFFFFF', monogram: 'St', auth: 'oauth',
    description: 'Send payment links in chats and see customer lifetime value on contacts.',
    scopes: ['Create payment links', 'Read customers and charges'],
    fields: [
      bool('payment_links', 'Allow agents to send payment links', true),
      bool('show_ltv', 'Show lifetime value on contact profiles', true),
    ],
    docsHint: 'Payments are processed by Stripe; card details never touch AmarSocialChat.',
  },
  {
    provider: 'shopify', name: 'Shopify', category: 'Commerce', colour: '#95BF47', onColour: '#393939', monogram: 'Sh', auth: 'oauth',
    description: 'Look up orders in the inbox and recover abandoned carts over chat.',
    scopes: ['Read orders and customers', 'Read products'],
    fields: [
      { key: 'store', label: 'Store domain', type: 'text', default: '', placeholder: 'your-store.myshopify.com' },
      bool('sync_orders', 'Show recent orders in the inbox sidebar', true),
    ],
    docsHint: 'Works with any Shopify plan.',
  },
]

export const CATEGORIES: IntegrationCategory[] = ['CRM', 'Calendar', 'Team chat', 'Automation', 'Payments', 'Commerce']

export function defaultConfig(def: IntegrationDef): Record<string, string | boolean> {
  return Object.fromEntries(def.fields.map((f) => [f.key, f.default]))
}

export const WEBHOOK_EVENTS: { value: string; label: string; group: string }[] = [
  { value: 'message.received', label: 'Message received', group: 'Inbox' },
  { value: 'conversation.created', label: 'Conversation started', group: 'Inbox' },
  { value: 'conversation.handoff', label: 'Handed off to a human', group: 'Inbox' },
  { value: 'conversation.closed', label: 'Conversation closed', group: 'Inbox' },
  { value: 'contact.created', label: 'Contact created', group: 'CRM' },
  { value: 'lead.created', label: 'Lead created', group: 'CRM' },
  { value: 'lead.submitted', label: 'Lead form submitted', group: 'CRM' },
  { value: 'post.published', label: 'Post published', group: 'Publishing' },
  { value: 'call.completed', label: 'Call completed', group: 'Voice' },
]

export const eventLabel = (v: string) => WEBHOOK_EVENTS.find((e) => e.value === v)?.label ?? v

/** Local contact fields that can be mapped to CRM properties. */
export const CRM_LOCAL_FIELDS: { value: string; label: string }[] = [
  { value: 'name', label: 'Full name' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'company', label: 'Company' },
  { value: 'city', label: 'City' },
  { value: 'lead_status', label: 'Lead status' },
  { value: 'lead_score', label: 'Lead score' },
  { value: 'deal_value', label: 'Deal value (AUD)' },
  { value: 'source', label: 'Source' },
  { value: 'tags', label: 'Tags' },
]

/** Remote CRM properties per provider, in the same order as CRM_LOCAL_FIELDS (default mapping). */
export const CRM_REMOTE_FIELDS: Record<string, string[]> = {
  hubspot: ['fullname', 'email', 'phone', 'company', 'city', 'hs_lead_status', 'hubspotscore', 'amount', 'hs_analytics_source', 'tags'],
  zoho: ['Full_Name', 'Email', 'Phone', 'Company', 'City', 'Lead_Status', 'Rating', 'Annual_Revenue', 'Lead_Source', 'Tag'],
  gohighlevel: ['name', 'email', 'phone', 'companyName', 'city', 'status', 'score', 'monetaryValue', 'source', 'tags'],
  salesforce: ['Name', 'Email', 'Phone', 'Company', 'City', 'Status', 'Rating', 'AnnualRevenue', 'LeadSource', 'Description'],
}

export const API_SCOPES: { value: string; label: string }[] = [
  { value: 'contacts:read', label: 'Read contacts' },
  { value: 'contacts:write', label: 'Create and update contacts' },
  { value: 'conversations:read', label: 'Read conversations' },
  { value: 'messages:write', label: 'Send messages' },
  { value: 'posts:write', label: 'Create and schedule posts' },
  { value: 'leads:read', label: 'Read leads' },
]
