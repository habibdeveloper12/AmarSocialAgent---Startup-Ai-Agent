// Shared bits for the real LLM adapters (Claude, Gemini): the reply schema and parsing.

// Structured output guarantees a parseable { reply, confidence } for sales-agent answers.
export const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'The message to send to the customer' },
    confidence: { type: 'number', description: '0 to 1: how well the knowledge base supports this answer' },
  },
  required: ['reply', 'confidence'],
  additionalProperties: false,
}

export const confidenceHint =
  'Also rate your confidence from 0 to 1 that the knowledge provided fully supports your reply. Use a low score when you had to say you would check with the team.'

export const REFUSAL_REPLY = 'Thanks for your message — a member of our team will get back to you shortly.'

export function parseReply(text: string): { text: string; confidence: number } {
  try {
    const parsed = JSON.parse(text) as { reply: string; confidence: number }
    return { text: parsed.reply, confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)) }
  } catch {
    return { text, confidence: 0.5 }
  }
}
