// REAL LLM adapter: Google Gemini (REST generateContent). Selected when LLM_PROVIDER=gemini.
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, defaults to the low-cost gemini-3.5-flash-lite).

import type { LlmAdapter } from '../../core/adapters/types.ts'
import { REFUSAL_REPLY, confidenceHint, parseReply } from './llm-shared.ts'

export const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite'
const KEY = Deno.env.get('GEMINI_API_KEY') ?? ''

// Gemini's responseSchema uses an OpenAPI subset (no additionalProperties).
const GEMINI_REPLY_SCHEMA = {
  type: 'OBJECT',
  properties: { reply: { type: 'STRING' }, confidence: { type: 'NUMBER' } },
  required: ['reply', 'confidence'],
}

export const geminiLlm: LlmAdapter = {
  async complete({ system, messages, maxTokens, context }) {
    const wantsJson = !!context
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      // Key in a header, not the URL, so it never lands in request logs.
      headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: wantsJson ? `${system}\n\n${confidenceHint}` : system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: {
          maxOutputTokens: maxTokens ?? 1024,
          temperature: 0.3,
          ...(wantsJson ? { responseMimeType: 'application/json', responseSchema: GEMINI_REPLY_SCHEMA } : {}),
        },
      }),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? 'request failed'}`)
    const candidate = json.candidates?.[0]
    if (!candidate || candidate.finishReason === 'SAFETY' || json.promptFeedback?.blockReason) return { text: REFUSAL_REPLY, confidence: 0 }
    const text = (candidate.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
    return wantsJson ? parseReply(text) : { text, confidence: 1 }
  },
}
