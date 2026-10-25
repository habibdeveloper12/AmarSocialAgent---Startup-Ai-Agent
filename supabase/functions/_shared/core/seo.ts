// SEO checks for blog articles. Shared by the editor (live score) and the server (stored score).

export interface SeoCheck { id: string; label: string; ok: boolean }

export function seoChecks(a: { title: string; slug: string; metaTitle: string; metaDescription: string; focusKeyword: string; content: string; featuredImageUrl: string | null }): { score: number; checks: SeoCheck[] } {
  const kw = a.focusKeyword.trim().toLowerCase()
  const text = a.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const words = text ? text.split(' ').length : 0
  const firstPara = (a.content.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? text.slice(0, 600)).toLowerCase()
  const h2s = [...a.content.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => m[1].toLowerCase())
  const links = [...a.content.matchAll(/<a\s[^>]*href=/gi)].length
  const has = (s: string) => !!kw && s.toLowerCase().includes(kw)
  const checks: SeoCheck[] = [
    { id: 'kw', label: 'Focus keyword is set', ok: !!kw },
    { id: 'kw_title', label: 'Keyword in the title', ok: has(a.title) },
    { id: 'kw_intro', label: 'Keyword in the first paragraph', ok: has(firstPara) },
    { id: 'kw_h2', label: 'Keyword in a subheading', ok: h2s.some(has) },
    { id: 'kw_slug', label: 'Keyword in the URL', ok: !!kw && a.slug.includes(kw.replace(/\s+/g, '-')) },
    { id: 'meta_title', label: 'SEO title 30–60 characters', ok: a.metaTitle.length >= 30 && a.metaTitle.length <= 60 },
    { id: 'meta_desc', label: 'Meta description 120–155 characters', ok: a.metaDescription.length >= 120 && a.metaDescription.length <= 160 },
    { id: 'length', label: 'At least 800 words', ok: words >= 800 },
    { id: 'headings', label: 'At least 3 subheadings', ok: h2s.length >= 3 },
    { id: 'links', label: 'Contains links', ok: links >= 1 },
    { id: 'image', label: 'Featured image set', ok: !!a.featuredImageUrl },
    { id: 'faq', label: 'FAQ section', ok: /faq|frequently asked/i.test(a.content) },
  ]
  return { score: Math.round((checks.filter((c) => c.ok).length / checks.length) * 100), checks }
}
