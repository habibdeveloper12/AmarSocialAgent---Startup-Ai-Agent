import { Bot, CalendarCheck, GitBranch, HelpCircle, MessageSquareText, PhoneForwarded, PhoneOff, Voicemail, Volume2 } from 'lucide-react'
import type { Catalogue, SelectOpt } from '@/features/ai-agents/flow'

const truncate = (s: string | undefined, n = 70) => (s ? (s.length > n ? `${s.slice(0, n)}…` : s) : '')

/** Node catalogue for the AI voice call agent (types match the seeded voice_flows). */
export function voiceCatalogue(opts: { teams: SelectOpt[]; extraTargets?: string[] }): Catalogue {
  const names = [...new Set([...opts.teams.map((t) => t.label), ...(opts.extraTargets ?? []).filter(Boolean), 'External number'])]
  const targets: SelectOpt[] = names.map((n) => ({ value: n, label: n }))
  return [
    {
      type: 'greeting', label: 'Greeting', description: 'What the agent says when it answers', category: 'trigger', icon: Volume2, isStart: true, target: false,
      defaults: { text: 'Hi, thanks for calling! How can I help today?' },
      summary: (d) => truncate(d.text) || 'Answers the call',
      fields: [{ key: 'text', label: 'Greeting', kind: 'textarea', hint: 'Spoken as soon as the call connects. Keep it under 15 words.' }],
    },
    {
      type: 'ask_question', label: 'Ask question', description: 'Ask and remember the answer', category: 'message', icon: HelpCircle,
      defaults: { text: 'What’s the best number to reach you on?', variable: 'phone' },
      summary: (d) => `${truncate(d.text, 50)}${d.variable ? ` → {${d.variable}}` : ''}`,
      fields: [
        { key: 'text', label: 'Question', kind: 'textarea' },
        { key: 'variable', label: 'Save answer as', kind: 'text', placeholder: 'e.g. intent', hint: 'Use it later in conditions and messages as {variable}.' },
      ],
    },
    {
      type: 'ai_conversation', label: 'AI conversation', description: 'Free-flowing talk using the knowledge base', category: 'ai', icon: Bot, allowDeadEnd: true,
      defaults: { goal: 'Answer questions and offer a booking', max_turns: 12 },
      outputs: () => [{ id: null, label: 'Goal reached' }, { id: 'fallback', label: 'No answer' }],
      summary: (d) => `${truncate(d.goal, 50) || 'Talk with the caller'} · max ${d.max_turns ?? 12} turns`,
      fields: [
        { key: 'goal', label: 'Goal', kind: 'textarea', hint: 'The agent steers the conversation towards this outcome.' },
        { key: 'max_turns', label: 'Maximum turns', kind: 'number', hint: 'After this many exchanges the call moves on.' },
      ],
    },
    {
      type: 'condition', label: 'Condition', description: 'Branch on what the caller said', category: 'logic', icon: GitBranch, requireAllOutputs: true,
      defaults: { label: 'Wants to book?', value: 'book, appointment, available' },
      outputs: () => [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }],
      summary: (d) => d.label || `Mentions ${truncate(String(d.value ?? ''), 40)}`,
      fields: [
        { key: 'label', label: 'Label', kind: 'text', placeholder: 'e.g. Emergency?' },
        { key: 'value', label: 'Caller mentions any of', kind: 'text', hint: 'Separate keywords with commas.' },
      ],
    },
    {
      type: 'transfer', label: 'Transfer to human', description: 'Warm-transfer to your team', category: 'handoff', icon: PhoneForwarded, allowDeadEnd: true,
      defaults: { target: targets[0]?.value ?? 'Reception team', number: '', whisper: 'Caller needs help from the team.' },
      outputs: () => [{ id: 'no_answer', label: 'No one answers' }],
      summary: (d) => `→ ${d.target || 'Team'}${d.number ? ` · ${d.number}` : ''}`,
      fields: [
        { key: 'target', label: 'Transfer to', kind: 'select', options: targets },
        { key: 'number', label: 'Phone number', kind: 'text', placeholder: '+61 2 9000 0000', hint: 'Used for external numbers, or when the team is offline.' },
        { key: 'whisper', label: 'Whisper to your team', kind: 'textarea', hint: 'Heard only by the person picking up, before the caller is connected.' },
      ],
    },
    {
      type: 'book_appointment', label: 'Book appointment', description: 'Check availability and book', category: 'action', icon: CalendarCheck,
      defaults: { calendar: 'Main calendar', duration: 30 },
      summary: (d) => `${d.duration ?? 30} min · ${truncate(d.calendar, 36)}`,
      fields: [
        { key: 'calendar', label: 'Calendar', kind: 'text' },
        { key: 'duration', label: 'Duration (minutes)', kind: 'number' },
      ],
    },
    {
      type: 'send_sms', label: 'Send SMS', description: 'Text the caller a confirmation or link', category: 'message', icon: MessageSquareText,
      defaults: { text: 'Thanks for calling! Here’s the link we mentioned:' },
      summary: (d) => truncate(d.text),
      fields: [{ key: 'text', label: 'Message', kind: 'textarea', hint: 'Only sent to contacts who have consented to SMS.' }],
    },
    {
      type: 'voicemail', label: 'Voicemail', description: 'Record a message', category: 'action', icon: Voicemail,
      defaults: { text: 'Sorry we missed you — please leave your name and number after the tone.', transcribe: true },
      summary: (d) => truncate(d.text),
      fields: [
        { key: 'text', label: 'Prompt', kind: 'textarea' },
        { key: 'transcribe', label: 'Transcribe and summarise the message', kind: 'switch' },
      ],
    },
    {
      type: 'end_call', label: 'End call', description: 'Say goodbye and hang up', category: 'end', icon: PhoneOff,
      defaults: { text: 'Thanks for calling — have a lovely day!' },
      outputs: () => [],
      summary: (d) => truncate(d.text) || 'Hang up',
      fields: [{ key: 'text', label: 'Closing line (optional)', kind: 'textarea' }],
    },
  ]
}
