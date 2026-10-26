// Picks MOCK or REAL adapters per provider family from environment secrets:
//   ADAPTER_MODE=mock|real (default for all), overridable with ADAPTER_MODE_LLM, _CHANNELS, _ADS, _TELEPHONY, _EMBEDDINGS.
//   LLM_PROVIDER=gemini|anthropic picks the primary LLM; the other is used as a fallback when its key is set.
// Real LLM and embedding adapters are wrapped in the response cache (./cache.ts).

import { createMockAdapters } from '../core/adapters/mock.ts'
import type { Adapters, AdsAdapter, ChannelAdapter, LlmAdapter, TelephonyAdapter } from '../core/adapters/types.ts'
import { CHANNELS } from '../core/channels.ts'
import { cachedEmbeddings, cachedLlm } from './cache.ts'
import { voyageEmbeddings, VOYAGE_MODEL } from './real/embeddings-voyage.ts'
import { anthropicLlm, ANTHROPIC_MODEL } from './real/llm-anthropic.ts'
import { geminiLlm, GEMINI_MODEL } from './real/llm-gemini.ts'
import { metaConfigured } from '../meta.ts'
import { REAL_CHANNEL_TYPES, realAds, realChannel, realTelephony } from './real/stubs.ts'

const mode = (family: string) => (Deno.env.get(`ADAPTER_MODE_${family}`) ?? Deno.env.get('ADAPTER_MODE') ?? 'mock') === 'real'
/** Demo/test backends set ALLOW_SIMULATE=true to keep mock providers. Production gets a clear "coming soon" error instead of fake data. */
export const ALLOW_SIMULATE = Deno.env.get('ALLOW_SIMULATE') === 'true'

function comingSoon<T extends object>(what: string, fields: Record<string, unknown> = {}): T {
  return new Proxy(fields, {
    get: (target, prop) => {
      if (prop in target) return target[prop as string]
      if (prop === 'then' || typeof prop === 'symbol') return undefined // not a thenable
      return async () => { throw new Error(`${what} isn’t available yet — it’s coming soon.`) }
    },
  }) as T
}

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
    channel: (type) =>
      type === 'email' || type === 'whatsapp' || (metaConfigured() && REAL_CHANNEL_TYPES.has(type)) || mode('CHANNELS') ? realChannel(type)
      : ALLOW_SIMULATE ? mock.channel(type)
      : comingSoon<ChannelAdapter>(`Connecting ${CHANNELS[type]?.label ?? type}`, { type }),
    ads: mode('ADS') ? realAds : ALLOW_SIMULATE ? mock.ads : (platform) => comingSoon<AdsAdapter>('Ads Manager', { platform }),
    llm: mode('LLM') ? realLlm() : mock.llm,
    embeddings: mode('EMBEDDINGS') ? cachedEmbeddings(voyageEmbeddings, `voyage:${VOYAGE_MODEL}`) : mock.embeddings,
    telephony: mode('TELEPHONY') ? realTelephony : ALLOW_SIMULATE ? mock.telephony : comingSoon<TelephonyAdapter>('The calling and SMS feature'),
  }
}
