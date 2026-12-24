import { NetworkError, type Platform } from './platform'
import type { Provider } from './net'
import { freshNote, hitDate, newFirst, stamp, stamped, stampOf, unstamped, youth } from './fresh'
import { trust, trustText } from './trust'
import { blocks, calmly, closedSite, drawn, findAll, pageText, plain, searchAll, textOf, wanted, words, type Hit } from './web'

export type Page = Hit & { from: string; body?: string; why?: string; /** How many words of the subject the page has. */ about: number }
export type Wide = { found: number; read: number; pages: Page[] }
/** Pages read in the last minutes, so another question on the subject does not open them again. In memory only, and gone on sign-out. */
const pagesRead = new Map<string, { at: number; body: string }>(), FRESH = 10 * 60_000
export const forgetPages = () => pagesRead.clear()
async function open(p: Platform, url: string) {
  const r = await calmly(p, url, { timeout: 12_000, max: 3_000_000 }), type = r.headers['content-type'] ?? ''
  if (r.status !== 200) throw new Error(String(r.status))
  let body = ''
  if (type.includes('pdf')) body = await p.pdfText(r.body); else if (!type || /text|xml/.test(type)) try { body = pageText(textOf(r), 60_000).split('\n\nروابط:\n')[0] } catch (e) { body = await drawn(p, url) ?? '' ; if (!body) throw e }
  if (body.includes('(المقال باشتراك مدفوع') || body.length < 80) throw new Error('مقفولة')
  pagesRead.delete(url); pagesRead.set(url, { at: Date.now(), body }); if (pagesRead.size > 120) pagesRead.delete(pagesRead.keys().next().value!)
  return body
}
/** The parts of a page that speak of the subject, in their order. A long page often mentions it far from its beginning. */
export function passages(body: string, want: string[], most: number) {
  if (body.length <= most) return body
  const parts = body.split(/\n+/).map(s => s.trim()).filter(s => s.length > 30).flatMap(s => s.match(/[\s\S]{1,600}(?:[.!؟?،\s]|$)/g) ?? [s])
  const list = parts.map((s, i) => { const has = words(s).join(' '); return { s, i, n: want.filter(w => has.includes(w)).length } }).sort((a, b) => b.n - a.n || a.i - b.i)
  let size = 0; const pick = list.filter(x => (size + x.s.length <= most ? (size += x.s.length + 2, true) : false)).sort((a, b) => a.i - b.i)
  return pick.length ? pick.map((x, k) => (k && x.i > pick[k - 1].i + 1 ? `… ${x.s}` : x.s)).join('\n') : body.slice(0, most)
}
/** Searches in every wording, several result pages deep, then opens the pages themselves and keeps those that speak of the subject. Asks no model. */
export async function readWide(p: Platform, queries: string[], tavily: string | undefined, providers: Provider[], most: number, budget = 60_000, opened?: (done: number, all: number) => void, past = false): Promise<Wide> {
  const all = [...new Set(queries.map(q => q.trim()).filter(Boolean))].slice(0, 4), wants = all.map(wanted), until = Date.now() + budget
  const lists = await Promise.all(all.map(q => findAll(p, q, tavily, past)))
  if (lists.reduce((n, l) => n + l.length, 0) < 3) lists.push(blocks(await searchAll(p, all, tavily, providers, past)))
  // The best of every wording first, and no site more than three times.
  const seen = new Set<string>(), hosts = new Map<string, number>(), pages: Page[] = []
  for (let i = 0; i < Math.max(...lists.map(l => l.length)); i++) for (const h of lists.flatMap(l => (l[i] ? [l[i]] : []))) {
    const k = plain(h.url), from = k.split(/[/?#:]/)[0].toLowerCase(), n = hosts.get(from) ?? 0
    if (!from || seen.has(k) || n >= 3) continue
    seen.add(k); hosts.set(from, n + 1); pages.push({ ...h, from, about: 0 })
  }
  const about = (s: string) => { const has = words(s).join(' '); return Math.max(0, ...wants.map(w => (w.length ? w.filter(z => has.includes(z)).length / w.length : 0))) }
  const queue: Page[] = [], /** One takes the place of a page that did not open. */ spare: Page[] = []; for (const x of past ? pages : newFirst(pages)) if (closedSite(x.url)) x.why = 'موقع بيمنع القراءة'; else if (queue.length < most) queue.push(x); else spare.push(x)
  const count = queue.length; let done = 0; opened?.(0, count)
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let x; Date.now() < until && (x = queue.shift());) try {
      const url = x.url.replace(/^http:/, 'https:'), had = pagesRead.get(url), body = had && had.at > Date.now() - FRESH ? had.body : await open(p, url)
      x.body = body; x.about = about(`${x.title} ${body}`); x.at = hitDate({ ...x, at: stamped(body) || x.at }) || undefined
    } catch (e) { x.why = e instanceof NetworkError ? 'ما ردش' : 'بتمنع القراءة أو مقفولة'; const next = spare.shift(); if (next) queue.push(next) } finally { opened?.(Math.min(++done, count), count) }
  }))
  const rank = (x: Page) => x.about + trust(x.url) * 0.15 + (past ? 0 : youth(x.at)), read = pages.filter(x => x.body), on = read.filter(x => x.about >= 0.5)
  return { found: pages.length, read: read.length, pages: [...(on.length ? on : read).sort((a, b) => rank(b) - rank(a)), ...pages.filter(x => !x.body)] }
}
/** The date of a page as it is shown: what the page says of itself, else what the search said. */
export const pageDay = (x: Page) => stampOf(x.body?.slice(0, 2000) ?? '') || (x.at ? stamp(x.at) : '[تاريخ: مش مكتوب]')
/** What the agent gets: the passages of every page that mentions the subject, longest for the best ones, then what could not be opened. */
export function wideText(w: Wide, queries: string[], room = 14_500, past = false) {
  const when = pageDay, want = [...new Set(queries.flatMap(wanted))], read = w.pages.filter(x => x.body), shut = w.pages.filter(x => !x.body).slice(0, 8)
  const head = `اتلاقى ${w.found} صفحة، واتفتح واتقرا منها ${w.read}، واللي بتتكلم عن الموضوع ${read.length}. اكتب نتيجة وافية تجمع كل اللي فيها مرتب ومن غير تكرار، وكل معلومة برابط صفحتها، واللي الصفحات مختلفة فيه قول الرأيين. وفي الآخر قول قريت كام صفحة. ${freshNote(Math.max(0, ...w.pages.map(x => x.at ?? 0)), past)}`
  const foot = shut.length ? `ما اتفتحتش (العنوان والملخص بس):\n${shut.map(x => `${x.title.slice(0, 120)}\n${x.url.slice(0, 300)}\n${when(x)} ${unstamped(x.note).slice(0, 160)}`).join('\n\n')}` : ''
  let left = room - head.length - foot.length; const out: string[] = []
  for (const [i, x] of read.entries()) {
    const top = `${x.title.slice(0, 150)}${trustText(x.url) && ` (${trustText(x.url)})`}\n${x.url}\n${when(x)}\n`, share = Math.min(left, Math.max(350, Math.round(left / Math.max(1, Math.min(read.length - i, 14)) * (i < 5 ? 1.6 : 1)))) - top.length - 2
    if (share < 150) continue
    const s = top + passages(unstamped(x.body!), want, share); out.push(s); left -= s.length + 2
  }
  return [head, ...out, foot].filter(Boolean).join('\n\n')
}
