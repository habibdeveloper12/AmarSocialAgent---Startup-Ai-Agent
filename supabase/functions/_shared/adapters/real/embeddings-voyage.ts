// REAL embeddings adapter: Voyage AI. Selected when ADAPTER_MODE_EMBEDDINGS=real.
// Secrets: VOYAGE_API_KEY (required), VOYAGE_MODEL (optional, defaults to the low-cost voyage-3.5-lite).

import { EMBEDDING_DIM } from '../../core/embedding.ts'
import type { EmbeddingAdapter } from '../../core/adapters/types.ts'

export const VOYAGE_MODEL = Deno.env.get('VOYAGE_MODEL') ?? 'voyage-3.5-lite'

export const voyageEmbeddings: EmbeddingAdapter = {
  async embed(text, kind) {
    const res = await fetch('https://api.voyageai.com/v1/embeddings', {
      method: 'POST',
      headers: { authorization: `Bearer ${Deno.env.get('VOYAGE_API_KEY')}`, 'content-type': 'application/json' },
      // input_type tunes the vector for search queries vs stored documents; dimension matches knowledge_items.embedding.
      body: JSON.stringify({ input: [text.slice(0, 30000)], model: VOYAGE_MODEL, output_dimension: EMBEDDING_DIM, ...(kind ? { input_type: kind } : {}) }),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(`Voyage ${res.status}: ${json.detail ?? 'embedding failed'}`)
    return json.data[0].embedding as number[]
  },
}
