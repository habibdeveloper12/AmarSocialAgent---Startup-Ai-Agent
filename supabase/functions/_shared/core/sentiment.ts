import type { Sentiment } from './types.ts'

const LEAD = /\b(how much|price|pricing|quote|cost|book|dm me|interested|keen|call me|sign up|enquire|appointment)\b/i
const NEG = /\b(bad|worst|terrible|rude|disappoint|not happy|waited|mess|expensive|scam|never again|still waiting|awful|slow)\b/i
const POS = /\b(love|great|amazing|best|awesome|recommend|thank|perfect|lovely|happy|brilliant|fantastic)\b|❤️|🧡|🙌|👏|😍/i

/** Lightweight keyword classifier used by the mock pipeline (the real adapter can use the LLM). */
export function classifySentiment(text: string): Sentiment {
  if (LEAD.test(text)) return 'lead'
  if (NEG.test(text)) return 'negative'
  if (text.includes('?')) return 'question'
  if (POS.test(text)) return 'positive'
  return 'neutral'
}
