import { stampOf, unstamped } from './fresh'
import { openStories, type Story } from './news'
import type { Provider } from './net'
import type { Platform } from './platform'
import { trust, trustText } from './trust'
import { searchAll, words } from './web'

export const latin = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d)[,٬](?=\d{3})/g, '$1')
export const numbers = (s: string) => [...new Set(latin(s).match(/\d+(?:\.\d+)?/g) ?? [])]
/** Figures of an answer that nothing it was made from gives, not even rounded or in thousands and millions. Small counts and this year are left out. */
export function strayNumbers(out: string, from: string, now = new Date()) {
  const has = numbers(from).map(Number), all = has.flatMap(n => [n, n * 1e3, n * 1e6, n * 1e9]).sort((a, b) => a - b)
  const near = (n: number) => { let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m] < n * 0.99) lo = m + 1; else hi = m } return lo < all.length && all[lo] <= n * 1.01 }
  const year = (n: number) => n >= 1900 && n <= 2100, exact = new Set(has)
  return numbers(out.replace(/https?:\/\/\S+/g, ' ').replace(/```[\s\S]*?```/g, ' ')).filter(s => { const n = +s; return year(n) ? n !== now.getFullYear() && !exact.has(n) : (n >= 100 || s.includes('.')) && ![1, 1e3, 1e6, 1e9].some(k => near(n * k)) }).slice(0, 8)
}
/** Links of an answer that came from no tool and not from the person. */
export const strayLinks = (out: string, from: string) => [...new Set(out.match(/https?:\/\/[^\s)\]>"،]+/g) ?? [])].map(u => u.replace(/[.,;:!?]+$/, '')).filter(u => /^https?:\/\/[^/]+\/./.test(u) && !from.includes(u.replace(/\/$/, ''))).slice(0, 5)
/** The passage of a text that says the same as the claim: most of its words and every number of it. */
export function says(claim: string, text: string) {
  const want = [...new Set(words(claim).filter(w => !/^\d+$/.test(w)))], nums = numbers(claim), lines = latin(text).split(/(?<=[.!؟?])\s+|\n+/).map(l => l.trim()).filter(Boolean)
  if (!want.length) return null
  let best: { score: number; text: string } | null = null
  for (let i = 0; i < lines.length; i++) {
    const part = lines.slice(i, i + 2).join(' '), has = new Set(words(part)), score = want.filter(w => has.has(w) || (w.length > 4 && [...has].some(h => h.startsWith(w.slice(0, -1))))).length / want.length
    if (score > (best?.score ?? 0)) best = { score, text: part }
    if (score >= 0.6) { const n = numbers(part); if (nums.every(x => n.includes(x))) return { ok: true, text: part.slice(0, 350) } }
  }
  return best && best.score >= 0.5 ? { ok: false, text: best.text.slice(0, 350) } : null
}
/** Papers that print the same agency text are one source. */
const copy = (a: string, b: string) => { const x = new Set(words(a)), y = new Set(words(b)), n = Math.min(x.size, y.size); return n >= 6 && [...x].filter(w => y.has(w)).length / n >= 0.95 }

export type Claim = { claim: string; also?: string }
/** Counts here, not in a model, how many separate sites say the same thing. */
export async function checkFacts(p: Platform, claims: Claim[], tavily: string | undefined, providers: Provider[], keep: (s: string) => void) {
  const one = async (c: Claim) => {
    const forms = [c.claim, c.also ?? ''].filter(Boolean), found = await searchAll(p, forms, tavily, providers), hosts = new Set<string>(), list: Story[] = []
    keep(found)
    for (const block of found.split('\n\n')) {
      const m = block.match(/^(.+)\n(https?:\/\/\S+)\n?([\s\S]*)$/m), host = m && m[2].match(/^https?:\/\/(?:www\.)?([^/?#:]+)/)?.[1]
      if (m && host && !hosts.has(host) && list.length < 6) { hosts.add(host); list.push({ title: m[1], url: m[2], note: unstamped(m[3]), at: 0, from: host }) }
    }
    const yes: { from: string; url: string; text: string }[] = [], other: typeof yes = []
    for (const s of await openStories(p, list)) {
      const hit = forms.map(f => says(f, `${s.title}\n${s.note}\n${unstamped(s.body ?? '')}`)).sort((a, b) => Number(b?.ok ?? 0) - Number(a?.ok ?? 0) || Number(!!b) - Number(!!a))[0]
      if (hit && !(hit.ok && yes.some(y => copy(y.text, hit.text)))) (hit.ok ? yes : other).push({ from: s.from, url: `${s.url} ${stampOf(s.body ?? '')}`.trim(), text: hit.text })
    }
    // Forums and personal pages repeat each other, so alone they confirm nothing.
    yes.sort((a, b) => trust(b.url) - trust(a.url)); const firm = yes.filter(y => trust(y.url) > 0)
    const verdict = firm.length > 1 ? `مؤكد من ${firm.length} مصادر منفصلة` : firm.length ? 'مصدر واحد بس' : yes.length ? 'غير مؤكد: كلام أشخاص بس، من غير مصدر معروف' : 'غير مؤكد: مالقيتش مصدر بيقول نفس الكلام'
    return `## ${c.claim}\nالحكم: ${verdict}\n${[...yes.slice(0, 3).map(y => `- ${y.from}${trustText(y.url) && ` (${trustText(y.url)})`} ${y.url}\n  "${y.text}"`), ...other.slice(0, 2).map(y => `- قريب بس مش نفس الأرقام أو التفاصيل: ${y.from} ${y.url}\n  "${y.text}"`)].join('\n')}`
  }
  const got = await Promise.allSettled(claims.slice(0, 4).map(one)), good = got.flatMap(g => (g.status === 'fulfilled' ? [g.value] : []))
  if (!good.length) throw (got[0] as PromiseRejectedResult).reason
  return `${good.join('\n\n')}\n\nاكتب الحكم جنب كل معلومة زي ما هو. لو مصدر قال رقم مختلف اذكر الرقمين ومصدر كل واحد.`
}
