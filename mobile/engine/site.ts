import { parse } from 'node-html-parser'
import { tool } from './desk'
import type { Platform } from './platform'
import type { Tool } from './tools'
import { stamp, stampOf } from './fresh'
import { calmly, closedSite, drawn, pageText, plain, refusal, textOf, wanted, wasSeen, words } from './web'
import { passages } from './wide'

// One site read page after page: a forum thread to its end, a public Telegram channel backwards, or the pages of a site that speak of a subject.
/** What the site itself says automatic readers may not open, by the usual rules of robots.txt. The longest rule wins. */
export function allowedBy(robots: string, path: string) {
  let mine = false, open = false; const rules: { ok: boolean; at: string }[] = []
  for (const raw of robots.split('\n')) {
    const m = raw.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if (!m) continue
    const k = m[1].toLowerCase()
    if (k === 'user-agent') { if (!open) mine = false; open = true; if (m[2] === '*' || /^wakeel/i.test(m[2])) mine = true; continue }
    open = false; if (mine && m[2]) rules.push({ ok: k === 'allow', at: m[2] })
  }
  const hit = rules.filter(r => new RegExp(`^${r.at.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`).test(path)).sort((a, b) => b.at.length - a.at.length || Number(b.ok) - Number(a.ok))[0]
  return hit?.ok ?? true
}
/** The public page of a Telegram channel, which shows its newest posts to everybody. */
export const channelOf = (url: string) => { const m = url.match(/^https?:\/\/(?:www\.)?t(?:elegram)?\.me\/(?:s\/)?([a-z]\w{3,31})(?:[/?#].*)?$/i); return m && !/^(joinchat|share|addstickers|proxy|login)$/i.test(m[1]) ? `https://t.me/s/${m[1]}` : null }
const clean = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim(), full = (href: string, at: string) => { try { const u = new URL(href.replace(/&amp;/g, '&'), at); u.hash = ''; return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.replace(/^http:/, 'https:') : null } catch { return null } }
/** The posts of a channel page with their days, newest last, and the address of the older ones. */
export function channelText(html: string, at: string) {
  const d = parse(html), l = d.querySelectorAll('.tgme_widget_message').flatMap(m => { const body = m.querySelector('.tgme_widget_message_text')?.structuredText.trim(), day = Date.parse(m.querySelector('time')?.getAttribute('datetime') ?? ''); return body ? [`${day ? stamp(day) : ''} https://t.me/${m.getAttribute('data-post') ?? ''}\n${body}`] : [] })
  const older = d.querySelector('a.tme_messages_more[data-before]')?.getAttribute('data-before') ?? d.querySelector('link[rel=prev]')?.getAttribute('href')?.match(/before=(\d+)/)?.[1]
  return { title: clean(d.querySelector('.tgme_channel_info_header_title')?.text), text: l.reverse().join('\n\n'), next: older ? `${at.split('?')[0]}?before=${older}` : null }
}
const NEXT = /^(?:التالي[ةه]?|الصفحة التالية|الصفحه التاليه|next(?: page)?|older(?: posts)?|[›»>]|›|→)\s*[›»>→]*$/i
/** The page after this one, in a thread or a list. */
export function nextOf(html: string, at: string) {
  const d = parse(html), here = new URL(at)
  const a = d.querySelector('link[rel=next]') ?? d.querySelector('a[rel~=next]') ?? d.querySelectorAll('a').find(x => NEXT.test(clean(x.text)) || NEXT.test(clean(x.getAttribute('title') ?? x.getAttribute('aria-label'))))
  const u = a && full(a.getAttribute('href') ?? '', at); return u && new URL(u).hostname === here.hostname && plain(u) !== plain(at) ? u : null
}
/** Pages of the same site that a page links to, those whose words speak of the subject first. */
export function insideLinks(html: string, at: string, want: string[]) {
  const host = new URL(at).hostname.replace(/^www\./, ''), seen = new Set([plain(at)])
  return parse(html).querySelectorAll('a').flatMap(a => { const url = full(a.getAttribute('href') ?? '', at), name = clean(a.text); if (!url || name.length < 4 || new URL(url).hostname.replace(/^www\./, '') !== host || /\.(jpe?g|png|gif|zip|mp[34]|css|js)$|\/(login|signin|register|cart|account|tag|share)\b/i.test(url) || seen.has(plain(url))) return []; seen.add(plain(url)); const has = new Set(words(`${name} ${decodeURIComponent(url).replace(/[-_/]/g, ' ')}`)); return [{ url, score: want.filter(w => has.has(w)).length }] }).filter(l => l.score || !want.length).sort((a, b) => b.score - a.score)
}
export type Sheaf = { url: string; text: string }[]
export async function readSite(p: Platform, url: string, about: string, most: number, opened?: (n: number, all: number) => void): Promise<{ pages: Sheaf; why?: string }> {
  url = url.replace(/^http:/, 'https:'); const channel = channelOf(url), shut = channel ? null : closedSite(url); if (shut) throw new Error(shut)
  const first = channel ?? url, host = new URL(first).origin, r = await calmly(p, `${host}/robots.txt`, { timeout: 10_000, max: 500_000 }).catch(() => null), robots = r?.status === 200 && !/<html/i.test(textOf(r).slice(0, 500)) ? textOf(r) : ''
  const may = (u: string) => { const x = new URL(u); return allowedBy(robots, x.pathname + x.search) }
  const want = about ? wanted(about) : [], pages: Sheaf = [], done = new Set<string>(), queue: string[] = [first], until = Date.now() + 75_000; let why = '', chain = true
  while (queue.length && pages.length < most && Date.now() < until) {
    const u = queue.shift()!; if (done.has(plain(u))) continue; done.add(plain(u))
    // The page that the person named is opened as a browser would. Going on by itself is up to the site.
    if (pages.length && !may(u)) { why = 'الموقع طالب إن البرامج ماتفتحش باقي الصفحات دي لوحدها'; continue }
    opened?.(pages.length, most)
    try {
      const x = await calmly(p, u, { timeout: 25_000, max: 8_000_000 }); if (x.status !== 200) throw new Error(refusal(x.status))
      const type = x.headers['content-type'] ?? ''; if (type.includes('pdf')) { pages.push({ url: u, text: await p.pdfText(x.body) }); continue } if (!/html|text/.test(type)) continue
      const html = textOf(x)
      if (channel) { const c = channelText(html, u); if (!c.text) { if (!pages.length) throw new Error('القناة دي خاصة أو قافلة العرض على الويب، فمحدش يشوف رسايلها غير أعضائها'); break } pages.push({ url: u, text: pages.length ? c.text : `${c.title}\n${c.text}` }); if (c.next) queue.push(c.next); continue }
      let body: string; try { body = pageText(html, 60_000, u) } catch (e) { const s = await drawn(p, u); if (!s) throw e; body = s }
      pages.push({ url: u, text: body }); const next = chain ? nextOf(html, u) : null
      if (next) queue.unshift(next); else if (pages.length === 1) { chain = false; queue.push(...insideLinks(html, u, want).slice(0, most * 2).map(l => l.url)) }
    } catch (e) { if (!pages.length) throw e; why ||= (e as Error).message }
  }
  return { pages, ...(why ? { why } : {}) }
}
export const siteText = (s: Awaited<ReturnType<typeof readSite>>, about: string, room = 14_000) => {
  const want = about ? wanted(about) : [], each = Math.max(700, Math.floor(room / s.pages.length))
  return `قريت ${s.pages.length} صفحة${s.why ? `. ${s.why}` : ''}.\n\n${s.pages.map(x => { const t = x.text.length <= each ? x.text : (want.length ? passages(x.text, want, each) : '') || x.text.slice(0, each); return `## ${x.url}\n${stampOf(x.text.slice(0, 2000)) ? '' : '[تاريخ: مش مكتوب]\n'}${t}` }).join('\n\n')}`.slice(0, room + 800)
}
export const siteTool: Tool = tool('قراية موقع', 'read_site', 'Read many pages of one site in one step: a whole forum thread page after page, a public Telegram channel (t.me/name), or the pages of a site about a subject. Give the address and what to look for. The address must come from the user, a search result or a page already read. To find threads first: web_search with site: or the words منتدى / forum. For one page read_page is enough.', { url: { type: 'string', description: 'full address' }, about: { type: 'string', description: 'what the user wants from it, in search words' }, pages: { type: 'integer', description: '2 to 20, 8 by default' } }, ['url'], async (a, x) => {
  let url = String(a.url).trim(); if (!/^https?:\/\//.test(url)) url = `https://${url}`
  if (!wasSeen(url, x.seen)) throw new Error('افتح فقط عناوين ذكرها المستخدم أو ظهرت في نتائج البحث. ابحث عنها أولاً.')
  const about = String(a.about ?? '').slice(0, 300), n = Math.min(20, Math.max(2, Number(a.pages) || 8))
  return siteText(await readSite(x.p, url, about, n, (i, all) => x.tick?.(`بيقرا الموقع: صفحة ${i + 1}`, i, all)), about)
}, { web: true })
