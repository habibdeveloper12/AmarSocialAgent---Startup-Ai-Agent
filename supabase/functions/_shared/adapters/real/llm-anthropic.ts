// REAL LLM adapter: Claude via the official Anthropic SDK. Selected when LLM_PROVIDER=anthropic.
// Secrets: ANTHROPIC_API_KEY (required), LLM_MODEL (optional, defaults to the low-cost claude-haiku-4-5).

import Anthropic from 'npm:@anthropic-ai/sdk'
import type { LlmAdapter } from '../../core/adapters/types.ts'
import { REFUSAL_REPLY, REPLY_SCHEMA, confidenceHint, parseReply } from './llm-shared.ts'

const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
export const ANTHROPIC_MODEL = Deno.env.get('LLM_MODEL') ?? 'claude-haiku-4-5'
const isHaiku = ANTHROPIC_MODEL.startsWith('claude-haiku')

export const anthropicLlm: LlmAdapter = {
  async complete({ system, messages, maxTokens, context }) {
    const wantsJson = !!context // agent replies carry knowledge context; writing helpers return plain text
    const response = await client.messages.create({
      model: ANTHROPIC_MODEL,
      max_tokens: maxTokens ?? 1024,
      system: wantsJson ? `${system}\n\n${confidenceHint}` : system,
      messages,
      // Caches the stable prefix (system prompt + knowledge) when it is long enough to qualify
      // (4096+ tokens on Haiku 4.5); shorter prompts are simply sent uncached.
      cache_control: { type: 'ephemeral' },
      output_config: {
        // Haiku 4.5 does not accept `effort`; newer models do (chat replies are short and latency-sensitive).
        ...(isHaiku ? {} : { effort: 'low' }),
        ...(wantsJson ? { format: { type: 'json_schema', schema: REPLY_SCHEMA } } : {}),
      },
    } as any)

    if (response.stop_reason === 'refusal') return { text: REFUSAL_REPLY, confidence: 0 }
    const text = response.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
    return wantsJson ? parseReply(text) : { text, confidence: 1 }
  },
}
