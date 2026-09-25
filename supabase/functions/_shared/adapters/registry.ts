// Picks MOCK or REAL adapters per provider family from environment secrets:
//   ADAPTER_MODE=mock|real (default for all), overridable with ADAPTER_MODE_LLM, _CHANNELS, _ADS, _TELEPHONY, _EMBEDDINGS.
//   LLM_PROVIDER=gemini|anthropic picks the primary LLM; the other is used as a fallback when its key is set.
// Real LLM and embedding adapters are wrapped in the response cache (./cache.ts).

import { createMockAdapters } from '../core/adapters/mock.ts'
import type { Adapters, LlmAdapter } from '../core/adapters/types.ts'
import { cachedEmbeddings, cachedLlm } from './cache.ts'
import { voyageEmbeddings, VOYAGE_MODEL } from './real/embeddings-voyage.ts'
import { anthropicLlm, ANTHROPIC_MODEL } from './real/llm-anthropic.ts'
import { geminiLlm, GEMINI_MODEL } from './real/llm-gemini.ts'
import { realAds, realChannel, realTelephony } from './real/stubs.ts'

const mode = (family: string) => (Deno.env.get(`ADAPTER_MODE_${family}`) ?? Deno.env.get('ADAPTER_MODE') ?? 'mock') === 'real'

const PROVIDERS: Record<string, { llm: LlmAdapter; model: string; key: string }> = {
  anthropic: { llm: anthropicLlm, model: ANTHROPIC_MODEL, key: 'ANTHROPIC_API_KEY' },
  gemini: { llm: geminiLlm, model: GEMINI_MODEL, key: 'GEMINI_API_KEY' },
}

function realLlm(): LlmAdapter {
  const primaryName = Deno.env.get('LLM_PROVIDER') === 'anthropic' ? 'anthropic' : 'gemini'
  const primary = PROVIDERS[primaryName]
  const backup = Object.entries(PROVIDERS).find(([name, p]) => name !== primaryName && Deno.env.get(p.key))?.[1]
  const withFallback: LlmAdapter = {
    async complete(input) {
      try {
        return await primary.llm.complete(input)
      } catch (e) {
        if (!backup) throw e
        console.warn(`LLM ${primaryName} failed, using fallback:`, e instanceof Error ? e.message : e)
        return backup.llm.complete(input)
      }
    },
  }
  return cachedLlm(withFallback, `${primaryName}:${primary.model}`)
}

export function createAdapters(): Adapters {
  const mock = createMockAdapters()
  return {
    channel: mode('CHANNELS') ? realChannel : mock.channel,
    ads: mode('ADS') ? realAds : mock.ads,
    llm: mode('LLM') ? realLlm() : mock.llm,
    embeddings: mode('EMBEDDINGS') ? cachedEmbeddings(voyageEmbeddings, `voyage:${VOYAGE_MODEL}`) : mock.embeddings,
    telephony: mode('TELEPHONY') ? realTelephony : mock.telephony,
  }
}
