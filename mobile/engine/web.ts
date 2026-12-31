import { parse, type HTMLElement } from 'node-html-parser'
import { dateOf, dayOr, freshNote, hitDate, newFirst, pageDates, stamp, stamped } from './fresh'
import { native } from './gemini'
import { decode } from './mail'
import { getJson, type Provider } from './net'
import { NetworkError, text, type Platform, type Res } from './platform'

/** Names this app, and the browser engine it is built on, so sites answer with a normal page. */
export const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Wakeel/4.7 Chrome/140.0.0.0 Safari/537.36', 'accept-language': 'ar,en;q=0.8', accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
/** The words of a page in the letters it was written in: older Arabic sites are not in UTF-8. */
export const textOf = (r: Pick<Res, 'body' | 'headers'>) => { const set = r.headers['content-type']?.match(/charset=["']?([\w-]+)/i)?.[1] ?? decode(r.body.subarray(0, 3000), '8859-1').match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? ''; return /1256|1252|8859-1/.test(set) ? decode(r.body, set.toLowerCase()) : text(r.body) }
/** One more try when a site is busy or the line drops for a moment. A refusal is an answer and stays one. */
export async function calmly(p: Platform, url: string, r: { timeout: number; max: number }, wait = 1200, more: Record<string, string> = {}): Promise<Res> {
  const go = () => p.fetch(url, { ...r, headers: { ...UA, ...more } }), busy = (n: number) => n === 408 || n === 425 || n === 429 || n >= 500, from = Date.now()
  try { const a = await go(); if (!busy(a.status)) return a } catch (e) { if (!(e instanceof NetworkError) || Date.now() - from > r.timeout / 2) throw e }
  await new Promise(ok => setTimeout(ok, wait)); return go()
}
/** A public page that only scripts can draw, read through a free reader that opens it like a browser. It gets the address and nothing else, so an address that may carry something private is not given to it. */
export async function drawn(p: Platform, url: string): Promise<string | null> {
  if (!/^https:\/\/[^/?#@]+(\/[^?#]*)?$/.test(url) || /[\w-]{40,}/.test(url.replace(/^https:\/\/[^/]+/, '').replace(/[a-z]+-|-[a-z]+/gi, ''))) return null
  const r = await p.fetch(`https://r.jina.ai/${url}`, { timeout: 30_000, max: 3_000_000, headers: { accept: 'text/plain', 'user-agent': UA['user-agent'] } }).catch(() => null), s = r?.status === 200 ? text(r.body) : '', at = s.indexOf('Markdown Content:')
  if (at < 0 || /^Warning: Target URL returned error/m.test(s.slice(0, at))) return null
  const day = Date.parse(s.match(/^Published Time: (.+)$/m)?.[1] ?? ''), body = s.slice(at + 17).replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim()
  return body.length > 200 ? `${s.match(/^Title: (.+)$/m)?.[1] ?? ''}\n${day ? stamp(day) : ''}\n\n${body}` : null
}
export type Hit = { title: string; url: string; note: string; /** When it was written, if known. */ at?: number }
const clean = (s = '') => s.replace(/\s+/g, ' ').trim()
const web = (u: string) => /^https?:\/\//.test(u)

export const parseDuck = (html: string): Hit[] => parse(html).querySelectorAll('.result').filter(r => !r.classList.contains('result--ad')).flatMap(r => {
  const a = r.querySelector('.result__a'), href = a?.getAttribute('href') ?? '', inner = href.match(/[?&]uddg=([^&]+)/)?.[1], url = inner ? decodeURIComponent(inner) : href
  return a && web(url) ? [{ title: clean(a.text), url, note: clean(r.querySelector('.result__snippet')?.text) }] : []
})
export const parseBing = (html: string): Hit[] => parse(html).querySelectorAll('li.b_algo').flatMap(r => {
  const a = r.querySelector('h2 a'), href = (a?.getAttribute('href') ?? '').replace(/&amp;/g, '&'), inner = href.match(/[?&]u=a1([\w-]+)/)?.[1]
  let url = href
  if (inner) try { url = text(Uint8Array.from(atob(inner.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) } catch { return [] }
  return a && web(url) && !/^https?:\/\/(www\.)?bing\.com\//.test(url) ? [{ title: clean(a.text), url, note: clean(r.querySelector('.b_caption p')?.text ?? r.querySelector('p')?.text) }] : []
})
/** Bing's own feed of the same results, which it still gives when its page asks for a browser. */
export const parseBingFeed = (xml: string): Hit[] => parse(xml.replace(/<(\/?)link>/g, '<$1address>')).querySelectorAll('item').flatMap(r => { const url = clean(r.querySelector('address')?.text).replace(/&amp;/g, '&'); return web(url) && !/^https?:\/\/(www\.)?bing\.com\//.test(url) ? [{ title: clean(r.querySelector('title')?.text), url, note: clean(parse(r.querySelector('description')?.text ?? '').text) }] : [] })
/** The plain page of the same search site, for old browsers. */
export const parseDuckLite = (html: string): Hit[] => { const d = parse(html), notes = d.querySelectorAll('.result-snippet'); return d.querySelectorAll('a.result-link').flatMap((a, i) => { const href = (a.getAttribute('href') ?? '').replace(/&amp;/g, '&'), inner = href.match(/[?&]uddg=([^&]+)/)?.[1], url = inner ? decodeURIComponent(inner) : href; return web(url) && !/duckduckgo\.com\/y\.js/.test(url) ? [{ title: clean(a.text), url, note: clean(notes[i]?.text) }] : [] }) }
export const parseNews = (xml: string): Hit[] => parse(xml.replace(/<(\/?)link>/g, '<$1address>')).querySelectorAll('item').flatMap(r => {
  const link = clean(r.querySelector('address')?.text), url = link.match(/[?&]url=([^&]+)/)?.[1]
  try { return url && web(decodeURIComponent(url)) ? [{ title: clean(r.querySelector('title')?.text), url: decodeURIComponent(url), note: clean(parse(r.querySelector('description')?.text ?? '').text), at: dateOf(r.querySelector('pubDate')?.text ?? r.querySelector('pubdate')?.text ?? '') || undefined }] : [] } catch { return [] }
})

/** YouTube draws its lists with scripts, but publishes the newest 15 videos of each as a feed. */
export const youtubeFeed = (url: string) => {
  const u = url.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(.*)$/i)?.[1] ?? '', list = u.match(/^playlist\?(?:.*&)?list=([\w-]+)/)?.[1], channel = u.match(/^channel\/(UC[\w-]{22})/)?.[1]
  return list ? `playlist_id=${list}` : channel ? `channel_id=${channel}` : null
}
export const CLOSED = /(^|\.)(facebook|fb|instagram|tiktok|twitter|x|snapchat|netflix|shahid|threads|linkedin)\.(com|watch|net)$/
/** These sites need the person's own login or forbid automatic reading. Said plainly, so the agent takes the other way at once. */
export const closedSite = (url: string) => {
  const host = url.match(/^https?:\/\/([^/?#:]+)/i)?.[1].toLowerCase() ?? '', on = (d: string) => host === d || host.endsWith(`.${d}`)
  if (CLOSED.test(host)) return 'الموقع ده محتاج تسجيل دخول وشروطه بتمنع القراءة الآلية، فمش هفتحه. اعتمد على العنوان والوصف اللي في نتايج البحث، أو اطلب من صاحبك ينسخ البوست أو يبعت سكرين شوت منه أو يرفع الفيديو أو الملف هنا.'
  if (on('coursera.org')) return 'شروط Coursera بتمنع القراءة الآلية والذكاء الاصطناعي. رشّح الكورس من عنوانه ووصفه في نتايج البحث، ودوّر على بديل مفتوح زي يوتيوب أو MIT OpenCourseWare لو محتاج تلخص المحتوى نفسه.'
  if ((on('youtube.com') && !/\/(playlist|channel\/)/.test(url)) || on('youtu.be')) return 'لو ده فيديو استخدم watch_video. ولو قناة أو نتايج بحث، ابحث بـ web_search واكتب site:youtube.com مع الموضوع، أو اطلب رابط قايمة تشغيل.'
  return null
}
export const feedText = (xml: string) => {
  const d = parse(xml.replace(/<(\/?)(?:media|yt):(\w+)/g, '<$1$2')), list = d.querySelectorAll('entry')
  if (!list.length) throw new Error('القايمة دي فاضية أو خاصة')
  return `${clean(d.querySelector('title')?.text)}\n\n${list.map(e => `${clean(e.querySelector('title')?.text)}\nhttps://www.youtube.com/watch?v=${clean(e.querySelector('videoid')?.text ?? e.querySelector('videoId')?.text)}\n${clean(e.querySelector('published')?.text).slice(0, 10)} ${clean(e.querySelector('description')?.text).slice(0, 300)}`).join('\n\n')}\n\n(أحدث ${list.length} فيديو بس)`
}

/** Why a page did not open, in words that also tell the agent what to do next. */
export const refusal = (status: number) => [401, 403, 406, 451].includes(status) ? `الموقع بيمنع البرامج من قراية صفحاته (${status})` : status === 429 || status === 503 ? `الموقع مشغول دلوقتي (${status})` : status === 402 ? 'الصفحة دي باشتراك مدفوع' : status === 404 || status === 410 ? 'الصفحة دي مش موجودة، ممكن الرابط اتغير' : `الموقع رد بخطأ ${status}`
export const words = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').split(/[^\p{L}\p{N}]+/u).map(w => w.replace(/^(وال|بال|ال)(?=.{3})/, '')).filter(w => w.length > 2)
/** Words of the request, not of the subject. No page has them, so they must not count against it. */
const FILLER = new Set('عايز عاوز محتاج هات هاتلي ازاي ايه اللي علي عليه عشان علشان دلوقتي النهارده نهارده كويس كويسه شويه لو سمحت ممكن اعرف عن من الي في مع هذا هذه التي الذي كيف ماهو ماهي what how the and for with which'.split(' '))
/** The words of a search that a page about it would have. */
export const wanted = (query: string) => { const all = [...new Set(words(query.replace(/\bsite:\S+/gi, '')))], real = all.filter(w => !FILLER.has(w)); return real.length ? real : all }
/** Busy search sites answer with results for one word of the question. Those are dropped. */
export function relevant(query: string, l: Hit[]) {
  const want = wanted(query)
  const hits = (h: Hit) => { const has = words(`${h.title} ${h.note} ${plain(h.url)}`).join(' '); return want.filter(w => has.includes(w)).length }
  return !want.length ? l : l.map(h => ({ h, n: hits(h) })).filter(x => x.n >= Math.min(want.length, want.length > 3 ? 3 : 2)).sort((a, b) => b.n - a.n).map(x => x.h)
}

/** Every result carries its date, so an old page is never taken for a new one. */
const dated = (l: Hit[]) => l.map(h => ({ ...h, at: hitDate(h) || undefined }))
const bingAt = 'https://www.bing.com/search?q=', duckAt = 'https://html.duckduckgo.com/html/?q=', liteAt = 'https://lite.duckduckgo.com/lite/?q='
/** The search sites' own filter for the last twelve months. */
const lastYear = () => { const d = Math.floor(Date.now() / 86_400_000); return `&filters=ex1%3a%22ez5_${d - 365}_${d}%22` }
async function tavilyHits(p: Platform, key: string, query: string, most: number, past: boolean): Promise<Hit[]> {
  const ask = async (more: object) => ((await getJson(p, 'https://api.tavily.com/search', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ query, max_results: most, include_published_date: true, ...more }) })).results as { title: string; url: string; content: string; published_date?: string | null }[]).map(i => ({ title: i.title, url: i.url, note: i.content, at: dayOr(i.published_date ?? '', Date.now()) || undefined }))
  const now = past ? [] : await ask({ time_range: 'year' }).catch(() => [] as Hit[])
  return dated(now.length > 2 ? now : [...now, ...await ask({})])
}

/** Several free sources, so one that is busy or refuses does not leave the agent blind. The last year is asked for by itself, next to all years. */
export async function searchWeb(p: Platform, query: string, tavily: string | undefined, providers: Provider[], seen = new Set<string>(), most = 8, past = false): Promise<string> {
  const q = encodeURIComponent(query), show = (l: Hit[]) => l.map(h => `${h.title}\n${h.url}\n${h.at ? `${stamp(h.at)} ` : ''}${h.note.slice(0, 400)}`).join('\n\n'), order = past ? (l: Hit[]) => l : newFirst<Hit>
  if (tavily) try {
    const l = order(await tavilyHits(p, tavily, query, most, past)).filter(h => !seen.has(h.url) && seen.add(h.url))
    if (l.length) return show(l)
  } catch { /* the free sources below */ }
  let offline = 0
  const from = (url: string, read: (s: string) => Hit[]) => p.fetch(url, { timeout: 20_000, max: 4_000_000, headers: UA }).then(r => (r.status === 200 ? dated(read(text(r.body))) : [])).catch(e => { if (e instanceof NetworkError) offline++; return [] as Hit[] })
  const [recent, every, news, wiki] = await Promise.all([
    past ? [] : from(bingAt + q + lastYear(), parseBing), from(bingAt + q, parseBing),
    from(`https://www.bing.com/news/search?q=${q}&format=rss`, parseNews),
    from(`https://${/[\u0600-\u06ff]/.test(query) ? 'ar' : 'en'}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&srlimit=2&format=json`, s => ((JSON.parse(s).query?.search ?? []) as { title: string; snippet: string; pageid: number }[]).map(w => ({ title: `${w.title} (Wikipedia)`, url: `https://${/[\u0600-\u06ff]/.test(query) ? 'ar' : 'en'}.wikipedia.org/?curid=${w.pageid}`, note: clean(parse(w.snippet).text) }))),
  ])
  const bing = [...recent, ...every], good = relevant(query, bing), duck = good.length > 2 ? [] : (await Promise.all([past ? [] : from(`${duckAt}${q}&df=y`, parseDuck), from(duckAt + q, parseDuck)])).flat(), found = [...good, ...relevant(query, duck)], spare = found.length > 2 ? [] : relevant(query, (await Promise.all([from(`${bingAt}${q}&format=rss`, parseBingFeed), from(liteAt + q, parseDuckLite)])).flat()), main = order([...found, ...spare])
  if (!past) news.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
  const once = (l: Hit[], n: number) => l.filter(h => !seen.has(h.url) && seen.add(h.url)).slice(0, n)
  const all = (l: Hit[]) => [show(once(l, most)), show(once(news, most > 5 ? 5 : 3)), show(once(wiki, most > 5 ? 2 : 1))].map((s, i) => s && (i === 1 ? `أخبار:\n${s}` : s)).filter(Boolean).join('\n\n')
  if (main.length || relevant(query, news).length) return all(main)
  if (offline >= (past ? 6 : 8)) throw new NetworkError('لا يوجد اتصال')
  // Google itself, through the person's own Gemini key.
  const g = await native(p, providers, { contents: [{ parts: [{ text: `Search the web and list what you find, with sources, for: ${query}` }] }], tools: [{ google_search: {} }] }).catch(() => null)
  if (g) return `${g.text}\n\n${g.sources.map(s => `${s.title}\n${s.url}`).join('\n\n')}`
  const rest = all([...bing, ...duck])
  if (rest) return rest
  throw new Error('مواقع البحث مش بترد دلوقتي. جرّب كمان شوية، أو ضيف مفتاح Tavily مجاني من الإعدادات.')
}

const newsAt = 'https://www.bing.com/news/search?format=rss&q=', arabic = /[\u0600-\u06ff]/
/** Everything the free sources list for one wording, several result pages deep. A source that refuses adds nothing. */
export async function findAll(p: Platform, query: string, tavily: string | undefined, past = false): Promise<Hit[]> {
  const q = encodeURIComponent(query), wiki = `https://${arabic.test(query) ? 'ar' : 'en'}.wikipedia.org`
  const from = (url: string, read: (s: string) => Hit[]) => p.fetch(url, { timeout: 15_000, max: 4_000_000, headers: UA }).then(r => (r.status === 200 ? dated(read(text(r.body))) : [])).catch(() => [] as Hit[])
  const [paid, news, encyclopedia, ...found] = await Promise.all([
    tavily ? tavilyHits(p, tavily, query, 20, past).catch(() => [] as Hit[]) : [],
    from(newsAt + q, parseNews),
    from(`${wiki}/w/api.php?action=query&list=search&srsearch=${q}&srlimit=3&format=json`, s => ((JSON.parse(s).query?.search ?? []) as { title: string; snippet: string; pageid: number }[]).map(w => ({ title: `${w.title} (Wikipedia)`, url: `${wiki}/?curid=${w.pageid}`, note: clean(parse(w.snippet).text) }))),
    // The last year first, two pages deep, then every year.
    ...(past ? [] : [1, 11].map(first => from(`${bingAt}${q}${lastYear()}${first > 1 ? `&first=${first}` : ''}`, parseBing))), ...(past ? [] : [from(`${duckAt}${q}&df=y`, parseDuck)]),
    ...(past ? [1, 11, 21] : [1, 11]).map(first => from(`${bingAt}${q}${first > 1 ? `&first=${first}` : ''}`, parseBing)), from(duckAt + q, parseDuck),
  ])
  const main = relevant(query, found.flat()); if (main.length + paid.length < 6) main.push(...relevant(query, (await Promise.all([from(`${bingAt}${q}&format=rss`, parseBingFeed), from(`${bingAt}${q}&format=rss&first=11`, parseBingFeed), from(liteAt + q, parseDuckLite)])).flat()))
  return [...paid, ...main, ...relevant(query, encyclopedia), ...relevant(query, news).slice(0, 10)].filter(h => web(h.url))
}
/** A list of results back from its text. */
export const blocks = (found: string): Hit[] => found.split('\n\n').flatMap(b => { const m = b.match(/^(.+)\n(https?:\/\/\S+)\n?([\s\S]*)$/m); return m ? [{ title: m[1], url: m[2], note: m[3], at: stamped(m[3]) || undefined }] : [] })

/** The same question in several wordings and languages at once. One wording that finds nothing does not lose the others. */
export async function searchAll(p: Platform, queries: string[], tavily: string | undefined, providers: Provider[], past = false) {
  const all = [...new Set(queries.map(q => q.trim()).filter(Boolean))].slice(0, 4), seen = new Set<string>(), end = (s: string) => `${s}\n\n${freshNote(stamped(s), past)}`
  if (all.length < 2) return end(await searchWeb(p, all[0] ?? '', tavily, providers, seen, 8, past))
  const got = await Promise.allSettled(all.map(q => searchWeb(p, q, tavily, providers, seen, 5, past))), found = got.flatMap((g, i) => (g.status === 'fulfilled' && g.value ? [`## ${all[i]}\n${g.value}`] : []))
  if (!found.length) { const bad = got.find(g => g.status === 'rejected'); if (bad) throw (bad as PromiseRejectedResult).reason }
  return end(found.join('\n\n'))
}

/** Pages drawn by scripts mostly carry their words with them as data. Only whole sentences are taken from it, in their order. */
function carried(html: string, scripts: string[]) {
  const seen = new Set<string>(), out: string[] = []; let size = 0
  const take = (raw: string, deep: number) => {
    for (const m of raw.matchAll(/"((?:[^"\\]|\\.){40,})"/g)) {
      if (size > 80_000) return
      let s: string; try { s = JSON.parse(`"${m[1].replace(/[\n\r\t]/g, ' ')}"`) } catch { continue }
      if (deep < 2 && /"[^"]{40,}"/.test(s) && /[{[]/.test(s)) { take(s, deep + 1); continue }
      const plainly = clean(/<[a-z!/]/i.test(s) ? parse(s).structuredText : s), count = plainly.split(' ').length
      if (count < 6 || (plainly.match(/[\p{L}\p{M}\s\d.,،؛:؟?!'"()-]/gu)?.length ?? 0) < plainly.length * 0.93 || /function\s*\(|=>|\bvar\b|px;|https?:\/\/\S+$/.test(plainly) || seen.has(plainly)) continue
      seen.add(plainly); out.push(plainly); size += plainly.length
    }
  }
  for (const s of scripts) if (/__NEXT_DATA__|__next_f|__NUXT|__INITIAL_STATE__|__APOLLO_STATE__|__PRELOADED_STATE__|^\s*[{[]/.test(s)) take(s, 0)
  for (const m of html.matchAll(/<noscript[^>]*>([\s\S]{200,}?)<\/noscript>/gi)) { const s = clean(parse(m[1]).structuredText); if (s.length > 200 && !seen.has(s)) out.push(s) }
  return out.join('\n\n')
}
/** Where the paragraphs are, on a page that does not mark its article. */
function densest(doc: HTMLElement) {
  const by = new Map<HTMLElement, number>(); let all = 0
  for (const q of doc.querySelectorAll('p')) { const n = clean(q.text).length; if (n < 60 || !q.parentNode) continue; all += n; by.set(q.parentNode, (by.get(q.parentNode) ?? 0) + n) }
  const top = [...by].sort((a, b) => b[1] - a[1])[0]; return top && top[1] > 600 && top[1] > all * 0.6 ? top[0] : null
}
/** The article itself, without menus and side columns. */
export function pageText(html: string, most = 12_000, /** The page's own address, for links written without it. */ at0 = '') {
  const doc = parse(html, { blockTextElements: { script: true, style: false, noscript: false } })
  let told = ''
  const paid = /"isAccessibleForFree"\s*:\s*"?false/i.test(html) // the publisher asks for a subscription, so only what it shows to everyone is used
  if (!paid) for (const s of doc.querySelectorAll('script')) if (s.getAttribute('type') === 'application/ld+json') told = [told, ...[...s.rawText.matchAll(/"articleBody"\s*:\s*("(?:[^"\\]|\\.)*")/g)].map(m => { try { return parse(JSON.parse(m[1].replace(/[\n\r\t]/g, ' '))).structuredText } catch { return '' } })].sort((a, b) => b.length - a.length)[0]
  const day = pageDates(html), title = clean(doc.querySelector('title')?.text), summary = doc.querySelector('meta[name=description]')?.getAttribute('content') ?? '', about = [stamp(day.made, day.changed), summary].filter(Boolean).join(' ')
  if (paid) return `${title}\n${about}\n\n(المقال باشتراك مدفوع، وده اللي الجريدة بتعرضه للكل. اكتفي بيه وقول إنه باشتراك.)`
  const gate = !!doc.querySelector('input[type=password]'), scripts = doc.querySelectorAll('script').map(s => s.rawText)
  doc.querySelectorAll('script,style,noscript,svg,nav,footer,aside,form,iframe,button').forEach(n => n.remove())
  const size = (n: HTMLElement) => n.structuredText.length
  const story = [...doc.querySelectorAll('article'), ...doc.querySelectorAll('main'), ...doc.querySelectorAll('[role=main]')].sort((a, b) => size(b) - size(a))[0]
  // In a forum each post is an article of its own, so the longest one is not the page.
  const posts = doc.querySelectorAll('article').filter(n => size(n) > 60 && !n.parentNode?.closest?.('article')), thread = posts.length > 2 && !!story && posts.reduce((n, z) => n + size(z), 0) > size(story) * 1.6
  const at = thread ? doc : story && size(story) > 300 ? story : densest(doc) ?? doc, body = (thread ? posts.map(z => z.structuredText.trim()).join('\n\n---\n\n') : at.structuredText).replace(/<!doctype[^>]*>/i, '').replace(/\n{3,}/g, '\n\n').trim()
  const links = at.querySelectorAll('a').flatMap(a => { let u = a.getAttribute('href') ?? ''; if (at0 && u && !/^[a-z]+:|^#/i.test(u)) try { u = new URL(u, at0).href } catch { return [] } return web(u) && clean(a.text) ? [`${clean(a.text).slice(0, 80)}: ${u}`] : [] }).slice(0, 40)
  let main = told.length > body.length / 2 ? told : body
  if (main.length < 600) { const more = carried(html, scripts); if (more.length > main.length * 1.5 && more.length > 200) main = more }
  if (gate && main.length < 900) throw new Error('الصفحة دي ورا تسجيل دخول، ومن غيره محتواها مش ظاهر لحد. قول لصاحبك كده بوضوح، ودوّر على نفس المحتوى في مكان مفتوح.')
  if (main.length < 80 && summary.length < 80) throw new Error('الصفحة دي بتتعرض بالجافاسكريبت أو محتاجة تسجيل دخول، فمقدرتش أقرا محتواها. جرّب مصدر تاني.')
  return `${title}\n${about}\n\n${main.slice(0, most)}\n\nروابط:\n${links.join('\n')}`
}
export const plain = (u: string) => { try { u = decodeURI(u) } catch { /* as written */ } return u.replace(/&amp;/g, '&').replace(/^https?:\/\/(www\.)?/i, '').replace(/[/#]+$/, '') }
/** An address counts only when it was already written by the person or by a page, however it is spelled. */
export const wasSeen = (url: string, seen: string[]) => { const u = plain(url); return u.includes('.') && seen.some(s => { let d = s; try { d = decodeURI(s) } catch { d = s.replace(/%[0-9a-f]{2}(?:%[0-9a-f]{2})*/gi, x => { try { return decodeURIComponent(x) } catch { return x } }) } return s.includes(url) || d.replace(/&amp;/g, '&').includes(u) || s.includes(u) }) }
