import { parse, type HTMLElement } from 'node-html-parser'
import { act, S } from './care'
import type { Db, Q } from './db'
import { tool } from './desk'
import { inside, rootOf } from './folder'
import { findCourses } from './open'
import { ApiError, NetworkError, text, type Platform, type Row } from './platform'
import type { Tool } from './tools'
import { fileBehind, youtubeId } from './video'
import { calmly, CLOSED, closedSite, feedText, pageText, refusal, textOf, UA, wasSeen, youtubeFeed } from './web'

// Whole lists of videos, saved one after the other into the person's folder. Only files that a site offers openly for download.
export type Copy = { url: string; /** Lines of the picture, 720 for 720p. */ h?: number; size?: number }
export type Video = { id: string; title: string; copies: Copy[]; /** Where it is watched when it cannot be saved. */ page?: string; state: 'wait' | 'done' | 'bad' | 'off'; seen?: boolean; path?: string; from?: string; size?: number; error?: string }
export type List = { id: string; url: string; title: string; kind: 'files' | 'watch'; quality: string; state: 'new' | 'on' | 'paused' | 'done'; note: string; at: number; items: Video[] }
const FILM = /\.(mp4|m4v|webm|mov|mkv|avi|ogv|mpe?g)$/i, MOST = 300, STEP = 4_000_000
/** Sites whose terms or subscriptions do not let their videos be saved. */
const LOCKED = /(^|\.)(vimeo\.com|dailymotion\.com|dai\.ly|udemy\.com|coursera\.org|edx\.org|skillshare\.com|pluralsight\.com|masterclass\.com|linkedin\.com|googlevideo\.com|twitch\.tv|bilibili\.com)$/i
const hostOf = (u: string) => { try { return new URL(u).hostname } catch { return '' } }
export const locked = (u: string) => { const h = hostOf(u); return LOCKED.test(h) || CLOSED.test(h) }
const onYoutube = (u: string) => /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(hostOf(u))
const isFilm = (u: string) => { try { return FILM.test(new URL(u).pathname) } catch { return false } }
const fileName = (u: string) => { const s = new URL(u).pathname.split('/').at(-1) ?? ''; try { return decodeURIComponent(s) } catch { return s } }
const QUALITY = /(?:^|[-_. ]+)(?:(\d{3,4})p|(?:\d{3,4})x(\d{3,4})|\d{2,4}kb?|\d{3,4}|4k|hdr|hd|sd|hq|lq|low|high|mobile|ipod|512kb)(?=$|[-_. ])/gi
const linesOf = (s: string) => { const m = s.match(/(?:^|[-_. ])(?:\d{3,4}x)?(2160|1440|1080|720|576|540|480|360|240|144)p?(?=$|[-_. ])/i); return m ? Number(m[1]) : /(?:^|[-_. ])4k(?=$|[-_. ])/i.test(s) ? 2160 : undefined }
const bare = (name: string) => name.replace(FILM, '').replace(/\.ia$/i, '')
const nice = (s: string) => s.replace(/[_\s]+/g, ' ').trim().slice(0, 120)
/** A name every system takes. */
export const cleanName = (s: string) => s.replace(/[\u0000-\u001f:*?"<>|/\\\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '') || 'فيديو'
type Found = { title: string; items: { title: string; copies: Copy[]; page?: string }[]; kind: List['kind']; note: string }

/** The same video in several qualities is one video. */
export function together(all: (Copy & { title: string })[]): Found['items'] {
  const out = new Map<string, { title: string; copies: Copy[] }>()
  for (const { title, ...c } of all) {
    const u = new URL(c.url), name = bare(fileName(c.url)), key = `${u.host}${u.pathname.slice(0, u.pathname.lastIndexOf('/'))}/${name.replace(QUALITY, '') || name}`, was = out.get(key), copy = { ...c, h: c.h ?? linesOf(name) }
    if (!was) out.set(key, { title, copies: [copy] }); else if (!was.copies.some(x => x.url === copy.url)) was.copies.push(copy)
  }
  return [...out.values()]
}
/** Every video of an Internet Archive item, each with the copies the site made of it. */
export function archiveItem(id: string, d: Row): Found {
  if (d.is_dark || d.metadata?.['access-restricted-item'] === 'true') throw new ApiError(403, 'المادة دي مقفولة على Internet Archive ومش متاحة للتحميل')
  const by = new Map<string, { title: string; copies: Copy[] }>()
  for (const f of (d.files ?? []) as Row[]) {
    if (!FILM.test(String(f.name)) || f.private === 'true' || f.private === true) continue
    const key = f.source === 'original' || typeof f.original !== 'string' ? String(f.name) : f.original, x = by.get(key) ?? { title: '', copies: [] }
    x.title ||= nice(String(f.title || bare(key.split('/').at(-1)!))); x.copies.push({ url: `https://archive.org/download/${id}/${String(f.name).split('/').map(encodeURIComponent).join('/')}`, h: Number(f.height) || linesOf(bare(String(f.name))), size: Number(f.size) || undefined }); by.set(key, x)
  }
  return { title: nice(String([d.metadata?.title].flat()[0] ?? id)), items: [...by].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(e => e[1]), kind: 'files', note: '' }
}
/** The videos a page or a podcast feed links to openly. */
export function onPage(html: string, page: string): Found {
  const d = parse(html.replace(/<(\/?)media:content/g, '<$1enclosure')), all: (Copy & { title: string })[] = []
  const add = (raw: string | undefined, e: HTMLElement | null, more: Partial<Copy> = {}) => {
    let url = ''; try { url = new URL((raw ?? '').replace(/&amp;/g, '&'), page).href.replace(/^http:/, 'https:') } catch { return }
    if (!isFilm(url) || locked(url) || all.length >= MOST * 6) return
    const useful = (s = '') => { const x = nice(s.replace(/\b[\d.]+\s*(?:kb|mb|gb)\b|\b(?:download|video|file|mp4|webm|watch|play|iTunes|Internet Archive|now|SDR|HDR|4K|SD|HD)\b|\b\d+\s*(?:hrs?|hours?|mins?|minutes?|secs?)\b|\d{3,4}p\b|[()|•–-]/gi, ' ').replace(/^(?:\s|تحميل|تنزيل|فيديو)+/, '')); return /\p{L}{2}/u.test(x) && x.length < 120 ? x : '' }
    const box = e?.closest('item, li, tr, article, figure'); all.push({ url, title: useful(box?.querySelector('title, h2, h3, h4, h5')?.text) || useful(e?.text) || useful(e?.getAttribute('title')) || useful(box?.text) || nice(bare(fileName(url)).replace(QUALITY, '')) || nice(fileName(url)), ...more })
  }
  for (const e of d.querySelectorAll('enclosure')) add(e.getAttribute('url'), e, { size: Number(e.getAttribute('length') ?? e.getAttribute('fileSize')) || undefined, h: Number(e.getAttribute('height')) || undefined })
  for (const e of d.querySelectorAll('a[href]')) add(e.getAttribute('href'), e)
  for (const e of d.querySelectorAll('video[src], video source[src]')) add(e.getAttribute('src'), null, { h: Number(e.getAttribute('size') ?? e.getAttribute('res')) || undefined })
  return { title: nice(d.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? d.querySelector('title')?.text ?? hostOf(page)) || hostOf(page), items: together(all), kind: 'files', note: '' }
}
const WATCH = 'يوتيوب مابيسمحش بحفظ فيديوهاته بره موقعه، فالقايمة دي للمتابعة: افتح كل فيديو، وعلّم على اللي خلصته، وخليني ألخصهولك.'
/** What a link holds. Several links, one on each line, are one list. */
export async function readList(p: Platform, source: string): Promise<Found> {
  const links = [...new Set(source.match(/https?:\/\/[^\s<>"،]+/g) ?? [])].map(u => u.replace(/^http:/, 'https:')).slice(0, MOST); if (!links.length) throw new ApiError(400, 'الصق لينك القايمة أو الكورس')
  if (links.length > 1) {
    const got: Found[] = []; for (const u of links.slice(0, 40)) got.push(isFilm(u) && !locked(u) ? { title: '', kind: 'files', note: '', items: together([{ url: u, title: nice(bare(fileName(u))) }]) } : await readList(p, u))
    const kind = got.every(g => g.kind === 'files') ? 'files' as const : got.every(g => g.kind === 'watch') ? 'watch' as const : null; if (!kind) throw new ApiError(400, 'ابعت لينكات يوتيوب لوحدها، والباقي لوحده')
    return { title: got.find(g => g.title)?.title ?? 'فيديوهات', kind, note: kind === 'watch' ? WATCH : '', items: got.flatMap(g => g.items).slice(0, MOST) }
  }
  const url = links[0], yt = youtubeId(url), feed = youtubeFeed(url)
  if (onYoutube(url) && !feed) { if (!yt) throw new ApiError(400, 'ابعت لينك قايمة تشغيل من يوتيوب (فيه list=) أو لينك فيديو'); return { title: 'فيديو يوتيوب', kind: 'watch', note: WATCH, items: [{ title: url, page: `https://www.youtube.com/watch?v=${yt}`, copies: [] }] } }
  if (feed) {
    const r = await calmly(p, `https://www.youtube.com/feeds/videos.xml?${feed}`, { timeout: 25_000, max: 2_000_000 }); if (r.status !== 200) throw new ApiError(502, 'القايمة دي خاصة أو مش موجودة')
    const [title, ...rows] = feedText(text(r.body)).split('\n\n'), items = rows.flatMap(b => { const [t, page] = b.split('\n'); return page?.startsWith('https://') ? [{ title: nice(t), page, copies: [] }] : [] })
    return { title: nice(title), kind: 'watch', items, note: `${WATCH}${items.length >= 15 ? ' يوتيوب بيدّي أول 15 فيديو بس من القايمة.' : ''}` }
  }
  if (locked(url)) throw new ApiError(400, 'الموقع ده شروطه أو اشتراكه مابيسمحش بحفظ الفيديوهات، فمش هقدر أحمّل منه. جرّب نفس الموضوع على Internet Archive أو MIT OpenCourseWare، أو أي موقع حاطط زرار تحميل.')
  const shut = closedSite(url); if (shut) throw new ApiError(400, shut)
  const item = url.match(/^https:\/\/(?:www\.)?archive\.org\/(?:details|download|embed)\/([\w.-]+)/)?.[1]
  if (item && !isFilm(url)) {
    const r = await calmly(p, `https://archive.org/metadata/${item}`, { timeout: 30_000, max: 20_000_000 }); let d: Row = {}; try { d = JSON.parse(text(r.body)) as Row } catch { /* said below */ }
    if (r.status !== 200 || !d.files) throw new ApiError(502, 'المادة دي مش موجودة على Internet Archive'); return full(archiveItem(item, d))
  }
  const own = fileBehind(url); if (own !== url || isFilm(url)) return { title: own !== url ? 'ملف من درايف' : nice(bare(fileName(url))), kind: 'files', note: '', items: [{ title: own !== url ? 'ملف من درايف' : nice(bare(fileName(url))), copies: [{ url: own, h: linesOf(bare(fileName(url))) }] }] }
  // MIT lists every file of a course on one page.
  const course = url.match(/^https:\/\/(?:www\.)?ocw\.mit\.edu\/courses\/[\w.-]+/)?.[0], page = course ? `${course}/download/` : url, r = await calmly(p, page, { timeout: 30_000, max: 8_000_000 })
  if (r.status !== 200) throw new ApiError(502, refusal(r.status)); const f = onPage(textOf(r), page)
  // That page shows the first ten lectures. The item they are kept in has them all.
  const kept = course ? f.items.flatMap(i => i.copies[0].url.match(/^https:\/\/(?:www\.)?archive\.org\/download\/([\w.-]+)\//)?.[1] ?? []).filter(x => x !== 'chalk-radio') : [], most = [...new Set(kept)].sort((a, b) => kept.filter(x => x === b).length - kept.filter(x => x === a).length)[0]
  if (course && !most) throw new ApiError(404, 'الكورس ده فيديوهاته على يوتيوب بس، ومش متاحة للتحميل من موقع MIT. ابعت لينك القايمة من يوتيوب للمتابعة، أو اختار كورس تاني من القايمة الجاهزة.')
  return most ? readList(p, `https://archive.org/details/${most}`) : full(f)
}
const full = (f: Found) => { if (!f.items.length) throw new ApiError(404, 'مالقيتش فيديوهات متاحة للتحميل في اللينك ده. لو الموقع محتاج دخول أو اشتراك، أو بيشغل الفيديو من غير زرار تحميل، فمش هقدر أحمّل منه.'); return { ...f, items: f.items.slice(0, MOST), note: f.items.length > MOST ? `القايمة فيها ${f.items.length} فيديو، وخدت أول ${MOST}.` : f.note } }

/** `best`, `small`, or the most lines wanted: the nearest copy that is not above it. */
export function pick(copies: Copy[], quality: string): Copy | undefined {
  const plays = (c: Copy) => (/\.(mp4|m4v)$/i.test(new URL(c.url).pathname) ? 1 : 0), up = [...copies].sort((a, b) => (a.h ?? 0) - (b.h ?? 0) || (a.size ?? 0) - (b.size ?? 0)), top = (l: Copy[]) => { const h = l.at(-1)?.h ?? 0, same = l.filter(c => (c.h ?? 0) === h); return same.filter(plays).at(-1) ?? same.at(-1) }
  if (quality === 'best') return top(up)
  const first = up.filter(c => c.h || copies.every(x => !x.h)), low = first.filter(c => (c.h ?? 0) === (first[0]?.h ?? 0)), least = low.find(plays) ?? low[0]
  return quality === 'small' ? least : top(up.filter(c => c.h && c.h <= Number(quality))) ?? least
}
const KEY = 'lists'
export const listsOf = async (q: Q): Promise<List[]> => { const r = await q.one<{ v: string }>('select v from setting where k = ?', KEY); return r ? JSON.parse(r.v) as List[] : [] }
const keep = (q: Q, l: List[]) => q.run('insert into setting (k, v) values (?, ?) on conflict (k) do update set v = excluded.v', KEY, JSON.stringify(l))
/** Changes one list. Null when it is gone. */
const edit = (db: Db, id: string, fn: (l: List) => void) => db.tx(async q => { const all = await listsOf(q), l = all.find(x => x.id === id); if (!l) return null; fn(l); await keep(q, all); return l })
export async function addList(p: Platform, db: Db, uid: () => string, id: string, source: string, name = ''): Promise<List> {
  const had = (await listsOf(db)).find(l => l.id === id); if (had) return had
  const f = await readList(p, source)
  return db.tx(async q => { const all = await listsOf(q), same = all.find(l => l.id === id); if (same) return same; if (all.length >= 20) throw new ApiError(400, 'عندك 20 قايمة. امسح واحدة خلصتها الأول')
    const first = cleanName(name || f.title); let title = first; for (let n = 2; all.some(l => l.title === title); n++) title = `${first} ${n}`
    const l: List = { id, url: source.trim().slice(0, 2000), title, kind: f.kind, quality: '', state: f.kind === 'watch' ? 'on' : 'new', note: f.note, at: Date.now(), items: f.items.map(i => ({ id: uid(), ...i, state: 'wait' })) }; await keep(q, [l, ...all]); return l })
}
export async function startList(db: Db, id: string, quality: string, skip: string[] = []) {
  if (!await rootOf(db)) throw new ApiError(409, 'اختار الفولدر اللي الفيديوهات هتتحفظ فيه الأول')
  const l = await edit(db, id, l => { if (l.kind !== 'files') throw new ApiError(400, WATCH); l.quality = quality; l.state = 'on'; for (const i of l.items) if (i.state !== 'done') { i.state = skip.includes(i.id) ? 'off' : 'wait'; delete i.error } })
  if (!l) throw new ApiError(404, 'القايمة مش موجودة'); return l
}
export const pauseList = (db: Db, id: string) => edit(db, id, l => { if (l.state === 'on') l.state = 'paused' })
export const seenVideo = (db: Db, id: string, video: string, seen: boolean) => edit(db, id, l => { const i = l.items.find(x => x.id === video); if (i) i.seen = seen })
/** Forgets the list. What was saved stays in the folder. */
export const dropList = (db: Db, id: string) => db.tx(async q => { const all = await listsOf(q); await keep(q, all.filter(l => l.id !== id)) })

type Now = { list: string; item: string; got: number; total: number }
const running = new WeakMap<Db, { now: Now | null; again: boolean }>()
export const nowOf = (db: Db) => running.get(db)?.now ?? null
export const sizeOf = (l: List, quality = l.quality || 'best') => l.items.reduce((s, i) => { const c = pick(i.copies, quality)?.size; return i.state === 'off' ? s : { bytes: s.bytes + (c ?? 0), known: s.known + (c ? 1 : 0), n: s.n + 1 } }, { bytes: 0, known: 0, n: 0 })
class Full extends Error {}
/** Saves one video piece by piece, from where it stopped. False when it was paused. */
async function save(x: { p: Platform; db: Db }, root: string, l: List, i: Video, n: number, step: (got: number, total: number) => Promise<boolean>): Promise<boolean> {
  const c = pick(i.copies, l.quality); if (!c) throw new ApiError(404, 'مفيش نسخة متاحة منه')
  const f = x.p.folder!, ext = new URL(c.url).pathname.match(FILM)?.[0].toLowerCase() ?? '.mp4', path = inside(`${'وكيلي فيديوهات'}/${l.title}/${String(n + 1).padStart(l.items.length > 99 ? 3 : 2, '0')} - ${cleanName(i.title)}${ext}`)
  // Only a piece of this very file is gone on with. Anything else under its name is an older try.
  let at = i.from === c.url && i.path === path ? await f.size(root, path) ?? 0 : 0, total = i.from === c.url ? i.size ?? 0 : 0
  if (total && at > total) at = 0
  while (!total || at < total) {
    const ask = (range: boolean, max: number) => calmly(x.p, c.url, { timeout: 180_000, max }, 1500, range ? { range: `bytes=${at}-${at + STEP - 1}` } : {})
    let r; try { r = await ask(true, STEP + 1000) } catch (e) { if (e instanceof NetworkError || at) throw e; r = await ask(false, x.p.mediaMax) } // the site sends it whole or not at all
    if (r.status === 416 && at) { at = 0; total = 0; continue }
    if (r.status !== 206 && r.status !== 200) throw new ApiError(502, r.status === 404 ? 'الفيديو اتشال من الموقع' : refusal(r.status))
    if (/text\/html|application\/json|xml/i.test(r.headers['content-type'] ?? '')) throw new ApiError(502, 'اللينك بيفتح صفحة مش فيديو. غالباً محتاج دخول')
    if (!r.body.length) throw new ApiError(502, 'الموقع بعت ملف فاضي')
    const whole = r.status === 200, size = whole ? r.body.length : Number(r.headers['content-range']?.match(/\/(\d+)$/)?.[1]); if (!size) throw new ApiError(502, 'الموقع ماقالش حجم الفيديو')
    if (total && size !== total || whole) { if (at && !whole) { at = 0; total = 0; continue } at = 0 } // it changed since, so it starts over
    if (i.from !== c.url || i.size !== size || i.path !== path) { Object.assign(i, { from: c.url, size, path }); await edit(x.db, l.id, z => Object.assign(z.items.find(y => y.id === i.id) ?? {}, { from: c.url, size, path })) }
    total = size
    try { await f.append(root, path, r.body, at === 0) } catch (e) { throw new Full((e as Error).message) }
    at += r.body.length; if (at < total && !await step(at, total)) return false
  }
  // What the phone says it holds is what counts, not what was sent to it.
  const held = await f.size(root, path); if (held !== total) throw new Error('الملف مااتكتبش كامل على الجهاز. جرّب تاني، أو اختار فولدر على ذاكرة الموبايل نفسها')
  return true
}
/** Version 5.7.0 could leave videos empty and call them saved. Those are fetched again. */
async function refill(x: { p: Platform; db: Db }) {
  const root = await rootOf(x.db); if (!root) return
  for (const l of await listsOf(x.db)) if (l.kind === 'files') {
    const empty: string[] = []; for (const i of l.items) if (i.state === 'done' && i.path && i.size && await x.p.folder!.size(root.root, i.path).catch(() => null) === 0) empty.push(i.id)
    if (empty.length) await edit(x.db, l.id, z => { for (const i of z.items) if (empty.includes(i.id)) i.state = 'wait'; if (z.state === 'done') z.state = 'on' })
  }
}
const checked = new WeakSet<Db>()
/** Works through every list that is on, one video at a time. Called again, it only makes sure the work goes on. */
export async function pump(x: { p: Platform; db: Db; live: () => boolean; tell: (title: string, body: string) => void }) {
  if (!x.p.folder) return; const mine = running.get(x.db); if (mine) { mine.again = true; return }
  const me = { now: null as Now | null, again: false }; running.set(x.db, me)
  try {
    if (!checked.has(x.db)) { await refill(x); checked.add(x.db) }
    do { me.again = false
      for (let l: List | undefined; x.live() && (l = (await listsOf(x.db)).find(z => z.kind === 'files' && z.state === 'on'));) {
        const list = l, root = await rootOf(x.db), n = list.items.findIndex(i => i.state === 'wait'), i = list.items[n]
        if (!root) { await pauseList(x.db, list.id); break }
        if (!i) { await edit(x.db, list.id, z => { z.state = 'done' }); const ok = list.items.filter(v => v.state === 'done').length, bad = list.items.filter(v => v.state === 'bad').length; x.tell(`خلص تحميل: ${list.title}`, `${ok} فيديو في فولدر ${root.name}${bad ? `، و${bad} مانزلش. افتح القايمة وشوف السبب` : ''}`); continue }
        me.now = { list: list.id, item: i.id, got: 0, total: 0 }
        const end = (state: Video['state'], error?: string) => edit(x.db, list.id, z => { const v = z.items.find(y => y.id === i.id); if (v) { v.state = state; if (error) v.error = error; else delete v.error } })
        try { if (await save(x, root.root, list, i, n, async (got, total) => { me.now = { list: list.id, item: i.id, got, total }; return x.live() && (await listsOf(x.db)).find(z => z.id === list.id)?.state === 'on' })) await end('done') } catch (e) {
          if (!x.live()) return
          if (e instanceof NetworkError) return // the next round goes on from here
          if (e instanceof Full) { await pauseList(x.db, list.id); await end('wait', `مقدرتش أكتب في الفولدر: ${e.message}`); x.tell(`وقف تحميل: ${list.title}`, 'مقدرتش أكتب في الفولدر. اتأكد إن فيه مساحة وإن الفولدر موجود، وبعدها كمّل.'); break }
          await end('bad', (e as Error).message)
        }
      }
    } while (me.again && x.live())
  } finally { running.delete(x.db) }
}
export const QUALITIES = ['best', '1080', '720', '480', '360', 'small'] as const
/** For the screen: no addresses of copies, only what can be chosen and how large it is. */
export const listView = (l: List) => ({ id: l.id, url: l.url, title: l.title, kind: l.kind, quality: l.quality, state: l.state, note: l.note,
  sizes: QUALITIES.filter(q => q === 'best' || q === 'small' ? l.items.some(i => i.copies.length > 1) || q === 'best' : l.items.some(i => i.copies.some(c => c.h && c.h <= Number(q) && c.h > Number(q) * 0.75))).map(q => ({ q, ...sizeOf(l, q) })),
  items: l.items.map(i => ({ id: i.id, title: i.title, page: i.page ?? null, state: i.state, seen: !!i.seen, size: i.size ?? pick(i.copies, l.quality || 'best')?.size ?? null, path: i.path ?? null, error: i.error ?? null })) })
export const about = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} جيجا` : `${Math.max(1, Math.round(n / 1e6))} ميجا`)
const told = (l: List) => { const d = l.items.filter(i => i.state === 'done').length, bad = l.items.filter(i => i.state === 'bad'); return `**${l.title}**: ${l.kind === 'watch' ? `${l.items.filter(i => i.seen).length} من ${l.items.length} اتشافوا` : `${d} من ${l.items.filter(i => i.state !== 'off').length} نزلوا${l.state === 'paused' ? ' (واقفة)' : l.state === 'new' ? ' (مستنية تختار الجودة)' : ''}${bad.length ? `، و${bad.length} مانزلش: ${bad[0].error}` : ''}`}` }
export const listTool: Tool = tool('قوايم الفيديوهات', 'video_list', "Saves a whole list of videos or an open course to the user's own folder, one after the other: add (a link the user sent, with the quality), status (how far each list is), pause, resume, find (free university courses that may be saved, by English words of the subject). Works where the site offers the files openly: Internet Archive, MIT OpenCourseWare, pages and podcast feeds with video files, direct links. A YouTube list is only tracked and summarized, never saved. Never offer another program or site to get around that.", {
  action: act(['add', 'status', 'pause', 'resume', 'find']), url: S('for add: the link'), quality: act([...QUALITIES]), name: S('for pause and resume: the list. For find: the subject in English') }, ['action'], async (a: Row, x) => {
  if (a.action === 'find') { const l = await findCourses(x.p, String(a.name ?? '')); x.seen.push(...l.map(c => c.url)); return l.length ? `${l.map(c => `- [${c.name}](${c.url})`).join('\n')}\n\nقول "حمّل" واسم الكورس وهبدأ.` : 'مالقيتش كورس بالكلام ده. جرّب كلمة أعم بالإنجليزي.' }
  const all = await listsOf(x.db)
  if (a.action === 'add') {
    const url = String(a.url ?? ''); if (!wasSeen(url, x.seen)) throw new Error('حمّل فقط من لينك المستخدم بعته.')
    const l = await addList(x.p, x.db, x.uid, x.uid(), url); if (l.kind === 'watch') return `ضفت القايمة "${l.title}": ${l.items.length} فيديو.\n${l.note}\n\n${l.items.map((i, n) => `${n + 1}. [${i.title}](${i.page})`).join('\n')}`
    const q = QUALITIES.includes(a.quality) ? String(a.quality) : '720', s = sizeOf(l, q); if (!await rootOf(x.db)) return `لقيت ${l.items.length} فيديو في "${l.title}". افتح "تحميل قوايم فيديوهات" في وكيلي واختار الفولدر اللي هيتحفظوا فيه، وهيبدأ.`
    await startList(x.db, l.id, q); return `بدأت تحميل "${l.title}": ${l.items.length} فيديو${s.known ? `، حوالي ${about(s.bytes)}` : ''}، فيديو ورا التاني. هبلغك لما تخلص، وتقدر توقفها أو تغير الجودة من "تحميل قوايم فيديوهات".` }
  if (a.action === 'pause' || a.action === 'resume') { const l = all.find(l => l.title.includes(String(a.name ?? ''))) ?? null; if (!l) return 'مفيش قايمة بالاسم ده.'; if (a.action === 'pause') await pauseList(x.db, l.id); else await startList(x.db, l.id, l.quality || '720', l.items.filter(i => i.state === 'off').map(i => i.id)); return a.action === 'pause' ? `وقفت "${l.title}".` : `كملت "${l.title}".` }
  return all.length ? all.map(told).join('\n') : 'مفيش قوايم لسه. ابعت لينك قايمة أو كورس مفتوح.'
})
