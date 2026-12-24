import { collectNews, openStories, type Digest, type Story } from './news'
import { errorText, NetworkError, text, type Platform } from './platform'
import { closedSite, pageText, textOf, UA, wanted, words, youtubeFeed } from './web'

/** One subject of the daily follow-up. Each is gathered and written apart from the others. */
export type Topic = { id: string; topic: string; /** Whole sites, and single pages that are compared with their last visit. */ sites: string[]; /** Only the chosen addresses, not the rest of the web. */ only?: boolean; seen: string[]; /** The lines each page had last time, as short marks. */ pages?: Record<string, string> }
export type Follow = { topics: Topic[]; alert?: boolean; /** What the person said was wrong with earlier summaries. */ notes?: string[] }
/** What the agent may ask for in the person's name. */
export type FollowAsk = { action: 'list' | 'add' | 'change' | 'remove' | 'time'; topic?: string; new_topic?: string; links?: string[]; remove_links?: string[]; only?: boolean; time?: string }
/** Digests made before 3.10 had one subject. */
export const followOf = (json: string): Follow => { const d = JSON.parse(json) as Follow | Digest; return 'topics' in d ? d : { topics: [{ id: '1', topic: d.topic, sites: d.sites, seen: d.seen }], alert: d.alert } }
export const followNames = (l: { topic: string }[]) => (l.length === 1 ? { title: `أخبار: ${l[0].topic}`.slice(0, 200), prompt: `نشرة اليوم عن: ${l[0].topic}` } : { title: `ملخصي اليومي: ${l.map(x => x.topic.split(/[,،]/)[0].trim()).join('، ')}`.slice(0, 200), prompt: `ملخص اليوم، كل موضوع لوحده:\n${l.map(x => `- ${x.topic}`).join('\n')}` })
/** How many stories each subject gets, so many subjects do not eat the day's free requests. */
export const roomFor = (topics: number) => (topics === 1 ? 24 : Math.max(6, Math.floor(32 / topics)))

const isPage = (u: string) => new URL(u).pathname.length > 1 && !youtubeFeed(u)
const mark = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) }
/** Lines that change by themselves on every visit. */
const CLOCK = /^(منذ|قبل|آخر تحديث|اخر تحديث|updated|last updated)(?![\p{L}])|(?<![\p{L}])(ago|دقيقة|دقائق|ساعات)$/iu
export function newLines(body: string, was: string | undefined) {
  const lines = [...new Set(body.split(/\n+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 3 && !(s.length < 60 && CLOCK.test(s))))].slice(0, 800), old = new Set(was?.split(' '))
  return { fresh: was === undefined ? lines : lines.filter(s => !old.has(mark(s))), marks: lines.map(mark).join(' ') }
}
/** What a page says now that it did not say at the last visit. */
export async function visit(p: Platform, url: string, was: string | undefined) {
  const closed = closedSite(url); if (closed) throw new Error('محتاج تسجيل دخول أو بيمنع القراءة الآلية')
  const r = await p.fetch(url, { timeout: 25_000, max: 8_000_000, headers: UA }); if (r.status !== 200) throw new Error(r.status === 403 || r.status === 401 ? 'بيمنع البرامج من القراءة' : `رد بخطأ ${r.status}`)
  const [title, , ...rest] = pageText(textOf(r), 40_000).split('\n\nروابط:\n')[0].split('\n')
  return { title: title || new URL(url).hostname, first: was === undefined, ...newLines(rest.join('\n'), was) }
}
/** Everything new on one subject, read and ready to be written up. */
export async function gather(p: Platform, x: Topic, most: number, now = Date.now()) {
  const pages: Record<string, string> = {}, own: Story[] = [], missing: string[] = []; let off = 0
  const links = x.sites.filter(isPage), roots = x.sites.filter(s => !isPage(s))
  const n = x.only && !roots.length ? { stories: [], missing: [] } : await collectNews(p, { topic: x.topic, sites: roots, seen: x.seen, only: x.only }, now)
  await Promise.all(links.map(async url => {
    const host = new URL(url).hostname.replace(/^www\./, '')
    try {
      const v = await visit(p, url, x.pages?.[url]); pages[url] = v.marks
      if (v.fresh.length) own.push({ title: `${v.title.slice(0, 160)}: ${v.first ? 'الموجود دلوقتي' : 'الجديد في الصفحة'}`, url, note: v.fresh.slice(0, 3).join(' | ').slice(0, 300), at: now, from: host, body: v.fresh.join('\n').slice(0, 2500) })
    } catch (e) { if (e instanceof NetworkError) off++; missing.push(`${host} (${e instanceof NetworkError ? 'مردش' : errorText(e)})`) }
  }))
  if (x.only && !roots.length && links.length && off === links.length) throw new NetworkError('لا يوجد اتصال')
  const stories = n.stories.slice(0, Math.max(0, most - own.length)); await openStories(p, stories)
  return { stories: [...own, ...stories], missing: [...missing, ...n.missing], pages }
}
const PRICE = /\d[\d.,٬]*\s*(جنيه|ج\.م|ريال|درهم|دينار|دولار|يورو|egp|sar|aed|usd|eur|[$€£])|(egp|sar|aed|usd|[$€£])\s*\d/i
/** The change on a followed page that is worth a word before the summary: a price, or a line on the subject. */
export const worth = (fresh: string[], topic: string) => { const want = wanted(topic.replace(/[,،]/g, ' ')); return fresh.find(s => PRICE.test(s)) ?? fresh.find(s => { const has = words(s).join(' '); return want.some(w => has.includes(w)) }) }
