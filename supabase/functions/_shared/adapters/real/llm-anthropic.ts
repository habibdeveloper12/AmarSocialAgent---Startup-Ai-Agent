// REAL LLM adapter: Claude via the official Anthropic SDK. Selected when ADAPTER_MODE_LLM=real.
// Secrets: ANTHROPIC_API_KEY (required), LLM_MODEL (optional, defaults to claude-opus-5-5).

import Anthropic from 'npm:@anthropic-ai/sdk'
import type { LlmAdapter } from '../../core/adapters/types.ts'

const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
const MODEL = Deno.env.get('LLM_MODEL') ?? 'claude-opus-5-5'

// Structured output guarantees a parseable { reply, confidence } for sales-agent answers.
const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'The message to send to the customer' },
    confidence: { type: 'number', description: '0 to 1: how well the knowledge base supports this answer' },
  },
  required: ['reply', 'confidence'],
  additionalProperties: false,
}

export const anthropicLlm: LlmAdapter = {
  async complete({ system, messages, maxTokens, context }) {
    const wantsJson = !!context // agent replies carry knowledge context; writing helpers return plain text
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens ?? 16000,
      system: wantsJson
        ? `${system}\n\nAlso rate your confidence from 0 to 1 that the knowledge provided fully supports your reply. Use a low score when you had to say you would check with the team.`
        : system,
      messages,
      // Chat replies are short and latency-sensitive.
      output_config: { effort: 'low', ...(wantsJson ? { format: { type: 'json_schema', schema: REPLY_SCHEMA } } : {}) },
      // On a policy decline, the API re-runs the request on a suitable fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    } as any)

    if (response.stop_reason === 'refusal') {
      return { text: 'Thanks for your message — a member of our team will get back to you shortly.', confidence: 0 }
    }
    const text = response.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
    if (!wantsJson) return { text, confidence: 1 }
    try {
      const parsed = JSON.parse(text) as { reply: string; confidence: number }
      return { text: parsed.reply, confidence: Math.max(0, Math.min(1, parsed.confidence)) }
    } catch {
      return { text, confidence: 0.5 }
    }
  },
}
