// Picks MOCK or REAL adapters per provider family from environment secrets:
//   ADAPTER_MODE=mock|real (default for all), overridable with ADAPTER_MODE_LLM, _CHANNELS, _ADS, _TELEPHONY, _EMBEDDINGS.

import { createMockAdapters } from '../core/adapters/mock.ts'
import type { Adapters } from '../core/adapters/types.ts'
import { anthropicLlm } from './real/llm-anthropic.ts'
import { realAds, realChannel, realEmbeddings, realTelephony } from './real/stubs.ts'

const mode = (family: string) => (Deno.env.get(`ADAPTER_MODE_${family}`) ?? Deno.env.get('ADAPTER_MODE') ?? 'mock') === 'real'

export function createAdapters(): Adapters {
  const mock = createMockAdapters()
  return {
    channel: mode('CHANNELS') ? realChannel : mock.channel,
    ads: mode('ADS') ? realAds : mock.ads,
    llm: mode('LLM') ? anthropicLlm : mock.llm,
    embeddings: mode('EMBEDDINGS') ? realEmbeddings : mock.embeddings,
    telephony: mode('TELEPHONY') ? realTelephony : mock.telephony,
  }
}
