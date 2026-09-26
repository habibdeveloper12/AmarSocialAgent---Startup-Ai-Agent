// Business details used across the legal pages. Update here (e.g. add the ABN) and every page follows.
export const COMPANY = {
  product: 'AmarSocialChat',
  /** Legal entity that operates the service. */
  entity: 'AmarSocial',
  abn: '' as string, // e.g. '12 345 678 901' — shown once filled in
  email: 'mail@eoncodigital.com',
  privacyEmail: 'mail@eoncodigital.com',
  jurisdiction: 'New South Wales, Australia',
  website: 'https://eoncodigital.com',
  appUrl: 'https://app.eoncodigital.com',
  /** Where the primary database is hosted (Supabase region). */
  dataRegion: 'India (Mumbai)',
  lastUpdated: '26 September 2026',
}

/** Service providers that process personal information for us (Privacy Policy, APP 8 overseas disclosure). */
export const SUBPROCESSORS = [
  { name: 'Supabase', purpose: 'Database, authentication, file storage and server functions', location: `${COMPANY.dataRegion}; company in the United States` },
  { name: 'Google (Gemini API)', purpose: 'Generating AI replies and writing suggestions', location: 'United States and other Google regions' },
  { name: 'Anthropic (Claude API)', purpose: 'Backup AI reply generation', location: 'United States' },
  { name: 'Voyage AI', purpose: 'Indexing knowledge base content for AI search', location: 'United States' },
  { name: 'ElevenLabs', purpose: 'Text-to-speech for AI voice agents', location: 'United States and European Union' },
  { name: 'Brevo', purpose: 'Sending account emails (confirmations, password resets, invitations)', location: 'European Union (France)' },
  { name: 'Sentry', purpose: 'Error monitoring to find and fix bugs', location: 'United States' },
  { name: 'Vercel', purpose: 'Hosting the web application', location: 'Global edge network; company in the United States' },
]
