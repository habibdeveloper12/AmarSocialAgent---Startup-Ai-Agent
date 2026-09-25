// Mock embedding: a deterministic bag-of-words hashing vector. Similar text → similar vectors,
// which is enough for realistic-feeling retrieval in demo mode. The real adapter swaps in a
// hosted embedding model with the same dimension.

export const EMBEDDING_DIM = 1024

const STOP = new Set('a an and are as at be by do does for from has have how i in is it me my of on or our so that the this to we what when where which who why will with you your can'.split(' '))

export function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9$\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(ing|ed|es|s)$/, ''))
}

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mockEmbed(text: string): number[] {
  const v = new Array(EMBEDDING_DIM).fill(0)
  const toks = tokenise(text)
  for (let i = 0; i < toks.length; i++) {
    v[hash(toks[i]) % EMBEDDING_DIM] += 1
    if (i > 0) v[hash(toks[i - 1] + '_' + toks[i]) % EMBEDDING_DIM] += 0.5
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
  return v.map((x) => Math.round((x / norm) * 1e4) / 1e4)
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}
