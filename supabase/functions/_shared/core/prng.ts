// Deterministic PRNG (mulberry32) so seed data is identical across runs and runtimes.

export class Rng {
  private s: number
  constructor(seed: number) {
    this.s = seed >>> 0
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min
  }
  float(min: number, max: number, dp = 2): number {
    const v = this.next() * (max - min) + min
    const m = 10 ** dp
    return Math.round(v * m) / m
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)]
  }
  pickN<T>(arr: readonly T[], n: number): T[] {
    const copy = [...arr]
    const out: T[] = []
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(this.next() * copy.length), 1)[0])
    return out
  }
  chance(p: number): boolean {
    return this.next() < p
  }
  weighted<T>(items: readonly [T, number][]): T {
    const total = items.reduce((s, [, w]) => s + w, 0)
    let r = this.next() * total
    for (const [v, w] of items) {
      if ((r -= w) <= 0) return v
    }
    return items[items.length - 1][0]
  }
  uuid(): string {
    const h = () => Math.floor(this.next() * 16).toString(16)
    const y = () => ['8', '9', 'a', 'b'][Math.floor(this.next() * 4)]
    let s = ''
    for (const ch of 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx') s += ch === 'x' ? h() : ch === 'y' ? y() : ch
    return s
  }
}
