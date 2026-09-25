// REAL embeddings adapter: Voyage AI. Selected when ADAPTER_MODE_EMBEDDINGS=real.
// Secrets: VOYAGE_API_KEY (required), VOYAGE_MODEL (optional, defaults to the low-cost voyage-3.5-lite).

import { EMBEDDING_DIM } from '../../core/embedding.ts'
import type { EmbeddingAdapter } from '../../core/adapters/types.ts'

export const VOYAGE_MODEL = Deno.env.get('VOYAGE_MODEL') ?? 'voyage-3.5-lite'
const BATCH = 128 // Voyage accepts up to 1000 inputs per request; keep requests modest
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function request(texts: string[], kind?: 'query' | 'document'): Promise<number[][]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.voyageai.com/v1/embeddings', {
      method: 'POST',
      headers: { authorization: `Bearer ${Deno.env.get('VOYAGE_API_KEY')}`, 'content-type': 'application/json' },
      // input_type tunes the vector for search queries vs stored documents; dimension matches knowledge_items.embedding.
      body: JSON.stringify({ input: texts.map((t) => t.slice(0, 30000)), model: VOYAGE_MODEL, output_dimension: EMBEDDING_DIM, ...(kind ? { input_type: kind } : {}) }),
    })
    // Rate limited (e.g. 3 requests/min on accounts without a payment method): wait and retry.
    if (res.status === 429 && attempt < 3) {
      await sleep(Number(res.headers.get('retry-after') ?? 0) * 1000 || 21_000)
      continue
    }
    const json = await res.json()
    if (!res.ok) throw new Error(`Voyage ${res.status}: ${json.detail ?? 'embedding failed'}`)
    return (json.data as { index: number; embedding: number[] }[]).sort((a, b) => a.index - b.index).map((d) => d.embedding)
  }
}

export const voyageEmbeddings: EmbeddingAdapter = {
  async embed(text, kind) {
    return (await request([text], kind))[0]
  },
  async embedBatch(texts, kind) {
    const out: number[][] = []
    for (let i = 0; i < texts.length; i += BATCH) out.push(...(await request(texts.slice(i, i + BATCH), kind)))
    return out
  },
}
