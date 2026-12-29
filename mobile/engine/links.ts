import { sha256 } from '@noble/hashes/sha2.js'
import type { Db } from './db'
import { detectMime, saveFile } from './files'
import { localText, pad } from './cron'
import { b64 } from './mail'
import { parseLocal, saveEvent } from './planner'
import { ApiError, bytes, hex, NetworkError, text, type Platform } from './platform'
import { brandOn, lookOf } from './brand'
import { csv, num } from './desk'
import { pagesOf, parts, type PageSet, type Style } from './pages'
import { mergePdf } from './pdf'
import { sheetsOf } from './office'
import { rtlOf } from './side'
import { aside, SEALED } from './page'
import type { RunCtx, Tool } from './tools'

// The person's own Notion and Google Drive. Notion by a token they make there; Drive by a small script that runs in their own Google account, since Google gives a phone app no free way to read a whole Drive.
export type Links = { notion: string | null; drive: Drive | null }
export type Drive = { url: string; secret: string }
export const NOTION_KEY = /^[\w-]{20,300}$/ /* Notion promises no format, and its own answer says whether it is right */, DRIVE_URL = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,200}\/exec$/
type Row = Record<string, any>
const S = (description: string) => ({ type: 'string', description })
const str = (a: Row, k: string, max = 300) => { const v = a[k]; if (typeof v !== 'string' || !v.trim()) throw new Error(`المعامل ${k} مطلوب`); return v.trim().slice(0, max) }
const tool = (title: string, name: string, description: string, properties: object, required: string[], run: Tool['run'], ask?: Tool['ask']): Tool => ({ title, def: { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }, run, ...(ask ? { ask } : {}) })

// ---- Notion
/** The box that has to be ticked in Notion for a request that was refused. */
const needs = (method: string, path: string) => {
  const [what, box] = path.startsWith('comments') ? (method === 'POST' ? ['كتابة التعليقات', 'Insert comments'] : ['قراءة التعليقات', 'Read comments']) : path.startsWith('users') ? ['قراءة أسماء الناس', 'Read user information']
    : method === 'PATCH' || path.endsWith('/move') ? ['التعديل', 'Update content'] : method === 'POST' && /^(pages|databases|views)$/.test(path) ? ['الإضافة', 'Insert content'] : ['القراءة', 'Read content']
  return `${what} في Notion: افتح صفحة الربط > Configuration، وعلّم على ${box}`
}
async function notion(p: Platform, token: string, method: string, path: string, body?: object, again = 0): Promise<Row> {
  const r = await p.fetch(`https://api.notion.com/v1/${path}`, { method, timeout: 40_000, max: 8_000_000, headers: { authorization: `Bearer ${token}`, 'notion-version': '2026-03-11', 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
  let j: Row = {}; try { j = JSON.parse(text(r.body)) } catch { /* the status says enough */ }
  if (r.status < 300) return j
  // Many changes in a row reach its limit. A request that was turned away did nothing, so it is safe to send again.
  if (r.status === 429 && again < 3) { await new Promise(z => setTimeout(z, 1000 * 2 ** again)); return notion(p, token, method, path, body, again + 1) }
  throw new ApiError(r.status === 401 ? 401 : 502, r.status === 401 ? 'Notion رفض المفتاح. اعمل واحد جديد وانسخه كامل' : r.status === 404 ? 'الصفحة مش موجودة أو مش متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط' : r.status === 403 ? `وكيلي محتاج إذن ${needs(method, path)}، واحفظ. المفتاح مش هيتغير` : r.status === 429 ? 'Notion طلب نستنى شوية. جرب بعد دقيقة' : `Notion رد بخطأ ${r.status}${j.code ? ` (${String(j.code).slice(0, 60)})` : ''}${r.status === 400 && j.message ? `: ${String(j.message).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`)
}
const ALREADY = 'الصفحة دي معمولة خلاص:'
const plain = (l: unknown) => (Array.isArray(l) ? l : []).map((t: Row) => t.plain_text ?? '').join('').trim()
const nameOf = (o: Row) => plain(o.title) || plain((Object.values(o.properties ?? {}) as Row[]).find(v => v?.type === 'title')?.title) || 'من غير عنوان'
/** One property of a table row, in words. */
export function cell(v: Row): string {
  const x = v?.[v?.type]; if (x === null || x === undefined) return ''
  switch (v.type) {
    case 'title': case 'rich_text': return plain(x)
    case 'select': case 'status': return x.name ?? ''
    case 'multi_select': return x.map((z: Row) => z.name).join('، ')
    case 'date': return [x.start, x.end].filter(Boolean).join(' إلى ')
    case 'people': return x.map((z: Row) => z.name ?? '').filter(Boolean).join('، ')
    case 'checkbox': return x ? '✓' : ''
    case 'formula': return String(x[x.type] ?? '')
    case 'number': case 'url': case 'email': case 'phone_number': case 'created_time': case 'last_edited_time': return String(x)
    default: return ''
  }
}
const idOf = (s: string) => { const m = s.replace(/-/g, '').match(/[0-9a-f]{32}(?=$|[?#])/i) ?? s.replace(/-/g, '').match(/[0-9a-f]{32}/i); if (!m) throw new Error('اكتب id من notion_search أو رابط الصفحة'); return m[0].toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-') }
export const notionName = async (p: Platform, token: string) => String((await notion(p, token, 'GET', 'users/me')).bot?.workspace_name ?? 'Notion').slice(0, 100)
const isPage = (p: Platform, token: string, id: string) => notion(p, token, 'GET', `pages/${id}`).then(() => true, e => { if (/404|مش موجودة|400/.test((e as Error).message)) return false; throw e })
export type NotionRow = { id: string; title: string; state: string; at: number }
/** The tables a person may clear: the rows of one of them, and nothing outside it. */
export const notionTables = async (p: Platform, token: string) => ((await notion(p, token, 'POST', 'search', { filter: { property: 'object', value: 'data_source' }, page_size: 100 })).results as Row[] ?? []).filter(o => !o.in_trash).map(o => ({ id: String(o.id), name: nameOf(o) }))
export async function notionRows(p: Platform, token: string, table: string, from: number, to: number): Promise<{ rows: NotionRow[]; more: boolean }> {
  const rows: NotionRow[] = [], day = (t: number) => new Date(t).toISOString(); let next: string | undefined
  do {
    const r = await notion(p, token, 'POST', `data_sources/${table}/query`, { page_size: 100, ...(next ? { start_cursor: next } : {}), sorts: [{ timestamp: 'created_time', direction: 'descending' }], ...(from ? { filter: { and: [{ timestamp: 'created_time', created_time: { on_or_after: day(from) } }, { timestamp: 'created_time', created_time: { before: day(to) } }] } } : { filter: { timestamp: 'created_time', created_time: { before: day(to) } } }) })
    for (const o of r.results as Row[] ?? []) { const at = Date.parse(o.created_time), state = (Object.values(o.properties ?? {}) as Row[]).find(v => v?.type === 'status'); if (o.object === 'page' && !o.in_trash && at >= from && at < to) rows.push({ id: String(o.id), title: nameOf(o), state: state ? cell(state) : '', at }) }
    next = r.has_more ? r.next_cursor : undefined
  } while (next && rows.length < 1000)
  return { rows, more: !!next }
}
/** Into Notion's own trash, where it can be taken back. */
export const notionTrash = (p: Platform, token: string, id: string) => notion(p, token, 'PATCH', `pages/${id}`, { in_trash: true })
/** The same word however it was typed. */
const same = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s_-]+/g, ' ')
const DONE = /^(done|completed?|finished|yes|true|خلص|خلصت|تم|تمت|مكتمل|مكتمله|منتهي|منتهيه|نعم|اه)$/, DOING = /^(in progress|doing|started|شغال|جاري|جاريه|تحت التنفيذ|بدات)$/, TODO = /^(to ?do|not started|new|open|جديد|جديده|لسه|لم تبدا)$/
/** A date as Notion takes it: a whole day, or a moment with this device's own offset. */
function moment(v: string) {
  const t = parseLocal(v); if (!t) throw new Error('اكتب الميعاد بالشكل YYYY-MM-DD أو YYYY-MM-DDTHH:mm')
  const d = new Date(t), o = -d.getTimezoneOffset(), a = Math.abs(o), s = localText(d)
  return v.length > 10 ? `${s.replace(' ', 'T')}:00${o < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}` : s.slice(0, 10)
}
/** A value in the shape its column takes. An option that is not in the table is refused, with the ones that are. */
export function valueFor(name: string, col: Row, raw: unknown): { send: object; said: string } {
  const v = String(raw ?? '').trim(), k = col.type as string, options = (col[k]?.options ?? []) as { id: string; name: string }[], none = !v || same(v) === 'none'
  const pick = (w: string) => { const o = options.find(z => same(z.name) === same(w)); if (!o) throw new Error(`"${w}" مش من اختيارات ${name}: ${options.map(z => z.name).join('، ')}`); return o.name }
  const words = [{ text: { content: v.slice(0, 1900) } }]
  switch (k) {
    case 'title': if (none) throw new Error('الاسم فاضي'); return { send: { title: words }, said: v }
    case 'rich_text': return { send: { rich_text: none ? [] : words }, said: none ? 'فاضي' : v }
    case 'date': { if (none) return { send: { date: null }, said: 'من غير ميعاد' }; const start = moment(v); return { send: { date: { start } }, said: start.slice(0, 16).replace('T', ' ') } }
    case 'checkbox': { const on = DONE.test(same(v)); return { send: { checkbox: on }, said: on ? '✓' : 'لسه' } }
    case 'number': { const n = Number(v.replace(/,/g, '')); if (none || !Number.isFinite(n)) throw new Error(`${name} لازم يكون رقم`); return { send: { number: n }, said: String(n) } }
    case 'url': case 'email': case 'phone_number': return { send: { [k]: none ? null : v }, said: none ? 'فاضي' : v }
    case 'select': { if (none) return { send: { select: null }, said: 'فاضي' }; const o = pick(v); return { send: { select: { name: o } }, said: o } }
    case 'multi_select': { const l = none ? [] : v.split(/[,،]/).map(s => s.trim()).filter(Boolean).map(pick); return { send: { multi_select: l.map(z => ({ name: z })) }, said: l.join('، ') || 'فاضي' } }
    case 'status': {
      // "Done" in any words means the table's own group of finished states, whatever it calls them.
      const w = same(v), group = DONE.test(w) ? 'complete' : DOING.test(w) ? 'in progress' : TODO.test(w) ? 'to do' : '', ids = (col.status?.groups as Row[] ?? []).find(g => same(g.name) === group)?.option_ids as string[] | undefined
      const o = options.find(z => same(z.name) === w)?.name ?? options.find(z => ids?.includes(z.id))?.name ?? pick(v); return { send: { status: { name: o } }, said: o }
    }
    default: throw new Error(`العمود ${name} مش بيتعدل من هنا`)
  }
}
/** The kinds of column a person may ask for, by Notion's own names. */
const KINDS = ['rich_text', 'number', 'select', 'multi_select', 'status', 'date', 'people', 'checkbox', 'url', 'email', 'phone_number', 'files', 'created_time', 'last_edited_time'], VIEWS = ['table', 'board', 'calendar', 'list', 'gallery', 'timeline']
const words = (s: string) => (s.match(/[\s\S]{1,1900}/g) ?? []).slice(0, 50).map(content => ({ text: { content } }))
const TASKS = /مهام|مهمه|task|to ?do/, DUE = /due|deadline|date|موعد|ميعاد|تاريخ|استحقاق|تسليم/, STATE = /status|state|done|حاله|الحاله|تم/
type Cols = Record<string, Row>
/** The column that holds the due date or the state: by its name first, else the only one of its kind. */
const columnFor = (cols: Cols, kinds: string[], name: RegExp) => { for (const k of kinds) { const l = Object.keys(cols).filter(n => cols[n].type === k), hit = l.find(n => name.test(same(n))) ?? (l.length === 1 || k === 'status' ? l[0] : undefined); if (hit) return hit } }
function notionTools(x: RunCtx, token: string): Tool[] {
  const call = (method: string, path: string, body?: object) => notion(x.p, token, method, path, body)
  /** An address copied from Notion names the database; its rows are in the source inside it. */
  const source = async (id: string): Promise<Row> => call('GET', `data_sources/${id}`).catch(async e => { const d = await call('GET', `databases/${id}`).catch(() => { throw e }); if (!d.data_sources?.[0]?.id) throw e; return call('GET', `data_sources/${d.data_sources[0].id}`) })
  const tableOf = async (want: unknown): Promise<Row> => {
    const w = typeof want === 'string' ? want.trim() : ''; if (/[0-9a-f]{32}/i.test(w.replace(/-/g, ''))) return source(idOf(w))
    const all = ((await call('POST', 'search', { filter: { property: 'object', value: 'data_source' }, page_size: 100 })).results as Row[] ?? []).filter(o => !o.in_trash && o.properties)
    const near = w ? all.filter(o => same(nameOf(o)).includes(same(w))) : all.filter(o => Object.values(o.properties as Cols).some(c => c.type === 'date' || c.type === 'status')), named = near.filter(o => (w ? same(nameOf(o)) === same(w) : TASKS.test(same(nameOf(o))))), list = named.length ? named : near
    if (list.length === 1) return list[0]
    throw new Error(list.length ? `فيه أكتر من جدول. اسأل المستخدم أنهي واحد، وابعت الـ id بتاعه في table:\n${list.slice(0, 15).map(o => `${o.id} | ${nameOf(o)}`).join('\n')}` : 'مفيش جدول مهام متشارك مع وكيلي. من Notion: افتح جدول المهام، النقط فوق > Connections > اختار الربط.')
  }
  const all = async (path: string, size = 100) => { const l: Row[] = []; let next = ''; do { const r = await call('GET', `${path}?page_size=${size}${next && `&start_cursor=${next}`}`); l.push(...r.results as Row[] ?? []); next = r.has_more ? String(r.next_cursor) : '' } while (next && l.length < 500); return l }
  /** People and rows of another table are written by name, and Notion takes them by id. A name that fits none or several is not guessed. */
  const linked = async (col: Row, v: unknown): Promise<{ id: string; name: string }[]> => {
    const names = (Array.isArray(v) ? v : String(v ?? '').split(/[,،]/)).map(s => String(s).trim()).filter(s => s && same(s) !== 'none').slice(0, 20); if (!names.length) return []
    const people = col.type === 'people' ? (await all('users')).filter(u => u.type === 'person').map(u => ({ id: String(u.id), name: String(u.name ?? '') })) : null, out: { id: string; name: string }[] = []
    for (const n of names) {
      const from = people ?? ((await call('POST', `data_sources/${col.relation?.data_source_id}/query`, { page_size: 100, filter: { property: 'title', title: { contains: n } } })).results as Row[] ?? []).map(o => ({ id: String(o.id), name: nameOf(o) }))
      const near = from.filter(z => same(z.name).includes(same(n))), exact = near.filter(z => same(z.name) === same(n)), l = exact.length ? exact : near
      if (l.length !== 1) throw new Error(l.length ? `"${n}" ينفع لأكتر من واحد: ${l.slice(0, 10).map(z => z.name).join('، ')}` : `مفيش "${n}" في Notion${people ? `. الموجودين: ${people.slice(0, 20).map(z => z.name).join('، ')}` : ''}`)
      out.push(l[0])
    }
    return out
  }
  type Thing = { id: string; name: string; page: boolean; /** The database that holds a table. */ base?: string }
  /** A page, or a table by its own address or by the address of the database around it. */
  const thing = async (v: string): Promise<Thing> => {
    const id = idOf(v), page = await call('GET', `pages/${id}`).catch(e => { if (/404|مش موجودة|400/.test((e as Error).message)) return null; throw e }); if (page) return { id, name: nameOf(page), page: true }
    const s = await source(id); return { id: String(s.id), name: nameOf(s), page: false, base: s.parent?.database_id }
  }
  const things = async (a: Row) => { const ids = [...new Set((Array.isArray(a.ids) ? a.ids : [a.ids]).filter(s => typeof s === 'string' && s.trim()).map(s => idOf(s as string)))]; if (!ids.length) throw new Error('اكتب ids من notion_search أو notion_read'); if (ids.length > 50) throw new Error('50 بالكتير في المرة'); const l: Thing[] = []; for (const i of ids) l.push(await thing(i)); return l }
  const listed = (l: Thing[]) => l.map(z => `- ${z.page ? '' : 'جدول بكل اللي جواه: '}${z.name}`).join('\n')
  /** What goes along with a page that holds others, so nobody is surprised by it. */
  const within = async (l: Thing[]) => {
    const all: string[] = []; for (const z of l.filter(q => q.page).slice(0, 10)) all.push(...(await call('GET', `blocks/${z.id}/children?page_size=100`).catch(() => ({}) as Row)).results?.filter((b: Row) => b.type === 'child_page' || b.type === 'child_database').map((b: Row) => String(b[b.type]?.title || 'من غير عنوان')) ?? [])
    return all.length ? `\nوهيتنقل معاها اللي جواها (${all.length}${all.length > 99 ? '+' : ''}): ${all.slice(0, 15).join('، ')}${all.length > 15 ? ' ...' : ''}` : ''
  }
  /** One after another. What was already done is told when a later one fails. */
  const each = async (l: Thing[], fn: (z: Thing) => Promise<unknown>) => { let n = 0; for (const z of l) { try { await fn(z) } catch (e) { throw n ? new Error(`اتعمل ${n} من ${l.length}، ووقفت عند "${z.name}": ${(e as Error).message}`) : e } n++ } }
  /** Where a new page goes when the person did not say. This kind of link may not write at the top of the workspace. */
  const home = async (tableToo = false) => {
    const r = (await call('POST', 'search', { page_size: 100, sort: { direction: 'descending', timestamp: 'last_edited_time' } })).results as Row[] ?? [], live = r.filter(o => !o.in_trash), l = live.filter(o => o.object === 'page' && !o.parent?.data_source_id), ids = new Set(l.map(o => o.id)), top = l.find(o => !ids.has(o.parent?.page_id)) ?? (tableToo ? live.find(o => o.object !== 'page') : undefined)
    if (top) return String(top.id)
    throw new Error('مفيش صفحة متشاركة مع وكيلي عشان أضيف جواها. من Notion: افتح الصفحة، النقط فوق > Connections > اختار الربط.')
  }
  /** The same page made in the last hour, by an answer that was lost or a request that was said again. One in the trash does not count. */
  const twin = async (title: string) => {
    const from = Date.now() - 3600_000, fresh = (o: Row) => o.object === 'page' && !o.in_trash && same(nameOf(o)) === same(title) && Date.parse(o.created_time) > from
    const hit = ((await call('POST', 'search', { query: title.slice(0, 200), page_size: 50 })).results as Row[] ?? []).find(fresh); if (hit) return String(hit.url)
    // Notion's search learns of a new page late, so what was made from here is looked up too.
    for (const s of await x.db.all<{ input: string; output: string }>("select st.input, st.output from step st join run r on r.id = st.run_id where st.kind = 'tool' and st.status = 'done' and st.input like '%\"notion_add\"%' and r.started_at > ? order by st.id desc limit 40", from)) {
      const url = s.output?.match(/^اتعملت الصفحة: (https:\S+)/)?.[1], was = (() => { try { return JSON.parse(JSON.parse(s.input).args).title } catch { return null } })()
      if (url && same(was) === same(title)) { const o = await call('GET', `pages/${idOf(url)}`).catch(() => null); if (o && fresh(o)) return url }
    }
  }
  const titled = (a: Row) => typeof a.title === 'string' && !!a.title.trim()
  /** Where the text goes: an address, else a page or table by its name, else the page they worked on last. */
  const place = async (a: Row) => {
    const w = typeof a.into === 'string' ? a.into.trim() : ''; if (/[0-9a-f]{32}/i.test(w.replace(/-/g, ''))) return idOf(w)
    const hit = w ? ((await call('POST', 'search', { query: w.slice(0, 200), page_size: 50 })).results as Row[] ?? []).filter(o => !o.in_trash) : [], one = hit.find(o => same(nameOf(o)) === same(w)) ?? hit.find(o => same(nameOf(o)).includes(same(w)))
    if (one) return String(one.id); if (titled(a)) return home(true)
    throw new Error(w ? `مفيش صفحة اسمها "${w.slice(0, 100)}" في نوشن` : 'اكتب into من notion_search')
  }
  /** The columns of a table as they were asked for, and what each change means in words. */
  const shaped = (a: Row, now: Cols | null) => {
    const props: Row = {}, lines: string[] = [], named = (n: unknown) => { const k = Object.keys(now ?? {}).find(z => same(z) === same(n)); if (!k) throw new Error(`مفيش عمود اسمه ${n}. الأعمدة: ${Object.keys(now ?? {}).join('، ')}`); return k }, list = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 40) as Row[]
    for (const c of list(a.columns)) {
      const name = str(c, 'name', 100), type = String(c.type ?? 'rich_text'), options = list(c.options).map(o => String(o).trim().slice(0, 100)).filter(Boolean), old = Object.keys(now ?? {}).find(z => same(z) === same(name)), was = old ? now![old] : null; if (!KINDS.includes(type)) throw new Error(`نوع العمود ${name} لازم يكون واحد من: ${KINDS.join(', ')}`)
      if (!now && same(name) === 'الاسم') continue // every new table has it
      if (was?.type === 'title') throw new Error(`${old} هو عمود الاسم ونوعه مش بيتغير`)
      // Options that are sent take the place of the old ones, so the old ones go along.
      const kept = was?.type === type ? (was?.[type]?.options ?? []) as Row[] : [], fresh = options.filter(o => !kept.some(k => same(k.name) === same(o)))
      props[old ?? name] = { [type]: ['select', 'multi_select', 'status'].includes(type) && options.length ? { options: [...kept.map(k => ({ id: k.id })), ...fresh.map(o => ({ name: o }))] } : {} }
      lines.push(!was ? `عمود جديد: ${name} (${type})${options.length ? `: ${options.join('، ')}` : ''}` : was.type === type ? `اختيارات جديدة في ${old}: ${fresh.join('، ') || 'مفيش'}` : `نوع ${old} هيتغير من ${was.type} لـ ${type}، وممكن قيم قديمة فيه تضيع`)
    }
    for (const r of list(a.rename)) { const n = named(r.from), to = str(r, 'to', 100); props[n] = { ...props[n], name: to }; lines.push(`${n} اسمه هيبقى ${to}`) }
    for (const d of list(a.drop)) { const n = named(d); if (now![n].type === 'title') throw new Error('عمود الاسم مش بيتمسح'); props[n] = null; lines.push(`هيتمسح العمود ${n} بكل القيم اللي فيه، ومش بيرجع من هنا`) }
    return { props, lines }
  }
  const viewOf = (v: unknown) => { const w = v && typeof v === 'object' ? v as Row : null; if (!w) return null; const type = String(w.type ?? ''); if (!VIEWS.includes(type)) throw new Error(`طريقة العرض لازم تكون واحدة من: ${VIEWS.join(', ')}`); return { type, name: typeof w.name === 'string' && w.name.trim() ? w.name.trim().slice(0, 100) : type, by: typeof w.by === 'string' ? w.by : '' } }
  const addView = async (id: string, w: NonNullable<ReturnType<typeof viewOf>>) => {
    const s = await source(id), cols = s.properties as Cols, wants = w.type === 'board' ? ['status', 'select'] : ['calendar', 'timeline'].includes(w.type) ? ['date'] : null, n = wants && (w.by ? Object.keys(cols).find(k => same(k) === same(w.by) && wants.includes(cols[k].type)) : columnFor(cols, wants, w.type === 'board' ? STATE : DUE))
    if (wants && !n) throw new Error(`العرض ده محتاج عمود نوعه ${wants.join(' أو ')}`)
    const c = n ? cols[n] : null, how = !c ? null : w.type === 'board' ? { type: 'board', group_by: { type: c.type, property_id: c.id, ...(c.type === 'status' ? { group_by: 'option' } : {}), sort: { type: 'manual' } } } : { type: w.type, date_property_id: c.id }
    await call('POST', 'views', { database_id: s.parent?.database_id, data_source_id: s.id, name: w.name, type: w.type, ...(how ? { configuration: how } : {}) })
  }
  const table = async (a: Row) => {
    const src = typeof a.id === 'string' && a.id.trim() ? await source(idOf(a.id)) : null, name = typeof a.name === 'string' ? a.name.trim().slice(0, 200) : '', r = shaped(a, src ? src.properties as Cols : null), view = viewOf(a.view)
    if (!src && !name) throw new Error('اكتب اسم الجدول'); if (src && !name && !r.lines.length && !view) throw new Error('اكتب إيه اللي يتغير')
    const into = src ? null : await thing(typeof a.into === 'string' && a.into.trim() ? a.into : await home()); if (into && !into.page) throw new Error('الجدول الجديد لازم يكون جوه صفحة')
    return { src, name, r, view, into }
  }
  /** What will be written, worked out the same way for the question and for the write itself. */
  const planned = async (cols: Cols, a: Row) => {
    const props: Row = {}, lines: string[] = [], put = (name: string, v: unknown) => { const r = valueFor(name, cols[name], v); props[name] = r.send; lines.push(`${name}: ${r.said}`) }, given = (k: string) => typeof a[k] === 'string' && !!a[k].trim(), title = Object.keys(cols).find(n => cols[n].type === 'title')
    if (given('title') && title) put(title, a.title)
    let undated = ''
    if (given('due')) { const n = columnFor(cols, ['date'], DUE); if (n) put(n, a.due); else undated = moment(a.due.trim()).slice(0, 16).replace('T', ' ') }
    if (given('status')) { const n = columnFor(cols, ['status', 'select', 'checkbox'], STATE); if (!n) throw new Error('الجدول ده مفيهوش عمود للحالة'); put(n, a.status) }
    for (const [k, v] of Object.entries(a.fields && typeof a.fields === 'object' ? a.fields as Row : {}).slice(0, 20)) { const n = Object.keys(cols).find(z => same(z) === same(k)); if (!n) throw new Error(`مفيش عمود اسمه ${k}. الأعمدة: ${Object.keys(cols).join('، ')}`)
      if (cols[n].type === 'people' || cols[n].type === 'relation') { const l = await linked(cols[n], v); props[n] = { [cols[n].type]: l.map(z => ({ id: z.id })) }; lines.push(`${n}: ${l.map(z => z.name).join('، ') || 'فاضي'}`) } else put(n, Array.isArray(v) ? v.join(',') : v) }
    const alert = given('remind_at') ? parseLocal(a.remind_at.trim()) : null
    if (given('remind_at') && (!alert || alert < Date.now())) throw new Error('ميعاد التنبيه لازم يكون جاي، وبالشكل YYYY-MM-DDTHH:mm')
    if (alert) lines.push(`تنبيه من وكيلي: ${localText(new Date(alert))}`)
    return { props, lines, undated, alert }
  }
  const linkedEvent = (id: string) => x.db.one<{ id: string; at: number }>('select id, at from event where done = 0 and note like ? order by at limit 1', `%${id.replace(/-/g, '')}%`)
  const remember = async (title: string, at: number, url: string, id: string) => localText(new Date(await saveEvent(x.db, { id: (await linkedEvent(id))?.id ?? x.uid(), title: title.slice(0, 200), note: url, at, before: 0 })))
  const editing = async (a: Row) => {
    const id = idOf(str(a, 'id', 500)), page = await call('GET', `pages/${id}`), src = page.parent?.data_source_id ? await source(page.parent.data_source_id) : null, cols = (src?.properties ?? page.properties ?? {}) as Cols, r = await planned(cols, a)
    if (r.undated) throw new Error('الجدول ده مفيهوش عمود تاريخ')
    const find = typeof a.find === 'string' ? a.find : '', to = typeof a.replace === 'string' ? a.replace : '', add = typeof a.append === 'string' ? a.append.trim() : '', whole = typeof a.rewrite === 'string' ? a.rewrite.trim().slice(0, 100_000) : '', icon = typeof a.icon === 'string' ? a.icon.trim().slice(0, 20) : ''
    if (whole && (find || add)) throw new Error('rewrite بيكتب الصفحة كلها من جديد، فما ينفعش معاه find ولا append')
    if (!r.lines.length && !find && !add && !whole && !icon) throw new Error('اكتب إيه اللي يتغير')
    return { id, page, r, find, to, add, whole, icon }
  }
  /** The same change of columns on several tasks. */
  const many = (a: Row) => { const l = Array.isArray(a.ids) ? a.ids.filter(s => typeof s === 'string' && s.trim()) as string[] : []; if (l.length < 2) { if (l.length) a.id = l[0]; return null } if (l.length > 50) throw new Error('50 بالكتير في المرة'); if (['title', 'find', 'replace', 'append', 'rewrite', 'remind_at'].some(k => a[k])) throw new Error('مع أكتر من مهمة ينفع تتغير الأعمدة والأيقونة بس'); return l.map(id => ({ ...a, ids: undefined, id })) }
  // What Notion could not answer just now is still asked about, by its name. What is wrong in the request itself is reported back.
  const asked = (what: string, fn: () => Promise<string>) => fn().catch(e => { if (e instanceof NetworkError || e instanceof ApiError) return what; throw e })
  const FIELDS = { type: 'object', description: 'other columns by their exact name, e.g. {"Priority":"High"}' }, DUE_AT = S('due date, YYYY-MM-DD, or YYYY-MM-DDTHH:mm when a time was said'), ALERT = S('local time YYYY-MM-DDTHH:mm of an alert on the phone and Telegram. Fill it when the user asks to be reminded or alerted; do not call add_event for the same task')
  return [
    tool('مهمة جديدة في Notion', 'notion_task', "Create a real task in the user's Notion tasks table, with its date, status and other columns, and an alert when they ask for one. When the user wants to choose the time themselves, call ask_user with pick_time first.", { title: S('the task'), due: DUE_AT, status: S('state, in the user\'s words'), remind_at: ALERT, content: S('details in Markdown'), fields: FIELDS, table: S('id or name of the table, only when there is more than one') }, ['title'], async a => {
      const title = str(a, 'title', 1900), src = await tableOf(a.table), r = await planned(src.properties, a), content = [r.undated && `الميعاد: ${r.undated}`, typeof a.content === 'string' ? a.content.slice(0, 100_000) : ''].filter(Boolean).join('\n\n')
      const page = await call('POST', 'pages', { parent: { type: 'data_source_id', data_source_id: src.id }, properties: r.props, ...(content ? { markdown: content } : {}) }), url = String(page.url ?? '')
      const alert = r.alert ? await remember(title, r.alert, url || String(page.id), String(page.id)).then(t => `\nالتنبيه اتظبط: ${t}`, e => `\nالمهمة اتعملت، لكن التنبيه ما اتظبطش: ${(e as Error).message}`) : ''
      return `المهمة اتعملت في "${nameOf(src)}": ${url}\n${r.lines.filter(l => !l.startsWith('تنبيه من وكيلي')).join('\n')}${r.undated ? '\nالجدول مفيهوش عمود تاريخ، فالميعاد مكتوب جوه المهمة' : ''}${alert}`
    }, a => asked(`مهمة جديدة في Notion: ${str(a, 'title')}`, async () => { str(a, 'title'); const src = await tableOf(a.table), r = await planned(src.properties, a); return `مهمة جديدة في Notion، جدول "${nameOf(src)}"\n${r.lines.join('\n')}${r.undated ? `\nالميعاد (جوه المهمة): ${r.undated}` : ''}${typeof a.content === 'string' && a.content.trim() ? `\nالتفاصيل: ${a.content.trim().slice(0, 600)}` : ''}` })),
    tool('تعديل في Notion', 'notion_edit', "Change a task or a page in the user's Notion: its name, date, status, other columns, or its text. Find the id with notion_search or notion_read first. For the same change on several tasks send `ids` instead of `id`. Deleting is notion_delete.", { id: S('id of the task or page, or its address'), ids: { type: 'array', items: { type: 'string' }, description: 'up to 50 ids for one change of columns' }, title: S('new name'), due: S('new date, YYYY-MM-DD or YYYY-MM-DDTHH:mm, or none'), status: S('new state'), remind_at: ALERT, fields: FIELDS, find: S('text on the page to change, copied exactly'), replace: S('what to put in its place'), append: S('Markdown to add at the end'), rewrite: S('Markdown that takes the place of all the text on the page, only when they ask to rewrite it'), icon: S('one emoji') }, [], async a => {
      const l = many(a); if (l) { const done: string[] = []; for (const one of l) { try { const { id, page, r, icon } = await editing(one); await call('PATCH', `pages/${id}`, { properties: r.props, ...(icon ? { icon: { type: 'emoji', emoji: icon } } : {}) }); done.push(nameOf(page)) } catch (e) { throw done.length ? new Error(`اتعدل ${done.length} من ${l.length} (${done.join('، ')}) وبعدين: ${(e as Error).message}`) : e } } return `اتعدلوا ${done.length}:\n${done.map(n => `- ${n}`).join('\n')}` }
      const { id, page, r, find, to, add, whole, icon } = await editing(a), did: string[] = []
      try {
        if (Object.keys(r.props).length) { await call('PATCH', `pages/${id}`, { properties: r.props }); did.push(...r.lines.filter(l => !l.startsWith('تنبيه من وكيلي'))) }
        if (icon) { await call('PATCH', `pages/${id}`, { icon: { type: 'emoji', emoji: icon } }); did.push(`الأيقونة: ${icon}`) }
        if (whole) { await call('PATCH', `pages/${id}/markdown`, { type: 'replace_content', replace_content: { new_str: whole } }); did.push('الصفحة اتكتبت من جديد') }
        if (find) { await call('PATCH', `pages/${id}/markdown`, { type: 'update_content', update_content: { content_updates: [{ old_str: find, new_str: to }] } }).catch(e => { throw /validation_error|400/.test((e as Error).message) ? new Error('النص ده مش موجود في الصفحة بالظبط، أو متكرر. اقراها بـ notion_read وانسخ جزء أطول') : e }); did.push('النص اتعدل') }
        if (add) { await call('PATCH', `pages/${id}/markdown`, { type: 'insert_content', insert_content: { content: add.slice(0, 100_000), position: { type: 'end' } } }); did.push('اتضاف في آخر الصفحة') }
        if (r.alert) did.push(`التنبيه اتظبط: ${await remember(typeof a.title === 'string' && a.title.trim() ? a.title.trim() : nameOf(page), r.alert, String(page.url ?? id), id)}`)
        else if (a.due || a.status) { const e = await linkedEvent(id); if (e) did.push(`ملحوظة: عليها تنبيه لسه مظبوط على ${localText(new Date(e.at))} (${e.id})`) }
      } catch (e) { throw did.length ? new Error(`اتعمل جزء (${did.join('، ')}) وبعدين: ${(e as Error).message}`) : e }
      return `اتعدلت "${nameOf(page)}": ${page.url ?? ''}\n${did.join('\n')}`
    }, a => asked(`تعديل في Notion: ${(Array.isArray(a.ids) && a.ids.length > 1 ? `${a.ids.length} مهام` : a.id) ?? ''}`, async () => {
      const l = many(a); if (l) { const names: string[] = []; let how = ''; for (const one of l) { const { page, r, icon } = await editing(one); names.push(nameOf(page)); how = [...r.lines, ...(icon ? [`الأيقونة: ${icon}`] : [])].join('\n') } return `نفس التعديل على ${l.length} في Notion:\n${names.map(n => `- ${n}`).join('\n')}\nالتعديل:\n${how}` }
      const { page, r, find, to, add, whole, icon } = await editing(a), was = (l: string) => { const n = Object.keys(r.props).find(k => l.startsWith(`${k}: `)), old = n ? cell(page.properties?.[n]) : ''; return n && old ? `${n}: ${old.slice(0, 200)} ← ${l.slice(n.length + 2)}` : l }
      return [`تعديل في Notion: "${nameOf(page)}"`, ...r.lines.map(was), ...(icon ? [`الأيقونة: ${icon}`] : []), ...(whole ? [`كل كلام الصفحة هيتشال ويتكتب مكانه:\n${whole.slice(0, 1500)}`] : []), ...(find ? [`- ${find.slice(0, 600)}`, `+ ${to.slice(0, 600)}`] : []), ...(add ? [`هيتضاف في الآخر: ${add.slice(0, 600)}`] : [])].join('\n')
    })),
    tool('بحث في Notion', 'notion_search', "Find pages and tables in the user's Notion by title. Empty query lists the newest.", { query: S('words of the title'), trash: { type: 'boolean', description: 'true looks in the trash, for something to bring back' } }, [], async a => {
      const r = await call('POST', 'search', { query: typeof a.query === 'string' ? a.query.slice(0, 200) : '', page_size: 50, ...(a.trash === true ? { filter: { in_trash: true } } : {}), sort: { direction: 'descending', timestamp: 'last_edited_time' } })
      return (r.results as Row[] ?? []).map(o => `${o.id} | ${o.object === 'page' ? 'صفحة' : 'جدول'} | ${nameOf(o)} | ${String(o.last_edited_time ?? '').slice(0, 10)}`).join('\n') || (a.query && a.trash !== true && await home(true).catch(() => null) ? 'مفيش حاجة بالاسم ده. لو المطلوب صفحة جديدة، اعملها دلوقتي بـ notion_add من غير into.' : 'مفيش صفحات بالاسم ده متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط.')
    }),
    tool('قراءة من Notion', 'notion_read', "Read a page or a table of the user's Notion, with the id of every row.", { id: S('id from notion_search, or the page address'), comments: { type: 'boolean', description: 'true reads the comments on the page instead' } }, ['id'], async a => {
      const id = idOf(str(a, 'id', 500)); if (a.comments === true) return ((await call('GET', `comments?block_id=${id}&page_size=100`)).results as Row[] ?? []).map(c => `${String(c.created_time ?? '').slice(0, 16).replace('T', ' ')} | ${c.display_name?.resolved_name ?? ''} | ${plain(c.rich_text)}`).join('\n') || 'مفيش تعليقات'
      if (await isPage(x.p, token, id)) { const r = await call('GET', `pages/${id}/markdown`); return `${String(r.markdown ?? '').slice(0, 60_000) || 'الصفحة فاضية'}${r.truncated ? '\n[الصفحة طويلة، وده جزء منها]' : ''}` }
      const at = (await source(id)).id, got: Row[] = []; let r: Row = {}; do { r = await call('POST', `data_sources/${at}/query`, { page_size: 100, ...(r.next_cursor ? { start_cursor: r.next_cursor } : {}) }); got.push(...r.results as Row[] ?? []) } while (r.has_more && r.next_cursor && got.length < 500)
      const rows = got.filter(o => o.properties), cols = [...new Set(rows.flatMap(o => Object.keys(o.properties)))].filter(k => rows.some(o => cell(o.properties[k]))).slice(0, 20)
      const line = (l: string[]) => `| ${l.map(s => s.replace(/[|\n]+/g, ' ')).join(' | ')} |`
      return rows.length ? `${[line([...cols, 'id']), `|${[...cols, 'id'].map(() => '---').join('|')}|`, ...rows.map(o => line([...cols.map(k => cell(o.properties[k])), o.id]))].join('\n').slice(0, 60_000)}${r.has_more ? `\n[أول ${got.length} سطر بس]` : ''}` : 'الجدول فاضي'
    }),
    { settle: async (a: Row) => ({ ...a, into: await place(a) }), ...tool('إضافة في Notion', 'notion_add', "Write to the user's Notion, only when they ask: with `title` it makes a new page inside `into` (a page or a table), without it the text goes at the end of the page `into`. Text in Markdown. Notion has no folders: when they ask for a folder (فولدر) make a page with `folder` true and no content, and a page meant for that folder gets it as `into`. A folder with no other place named (computer, Drive, Gmail) means one here.", { into: S('id from notion_search. Leave it out for a new page when they did not say where'), title: S('title of the new page'), content: S('Markdown'), folder: { type: 'boolean', description: 'true for a folder' } }, [], async a => {
      const content = titled(a) && !a.content ? '' : str(a, 'content', 100_000), into = await place(a)
      if (!titled(a)) { await call('PATCH', `pages/${into}/markdown`, { type: 'insert_content', insert_content: { content, position: { type: 'end' } } }); return 'اتضاف في آخر الصفحة' }
      const had = await twin(String(a.title).trim()); if (had) return `${ALREADY} ${had}\nما اتعملتش تاني. لو صاحبك عايز نسخة تانية بجد سميها باسم مختلف، ولو عايز يزود عليها استخدم notion_edit.`
      const r = await call('POST', 'pages', { parent: await isPage(x.p, token, into) ? { page_id: into } : { data_source_id: (await source(into)).id }, properties: { title: { title: [{ text: { content: String(a.title).trim().slice(0, 1900) } }] } }, ...(content ? { markdown: content } : {}), ...(a.folder === true ? { icon: { type: 'emoji', emoji: '📁' } } : {}) }); return `اتعملت الصفحة: ${r.url ?? ''}${a.folder === true ? '\nدي صفحة شغالة كفولدر، وأي صفحة تتحط جواها.' : ''}`
    }, a => { const what = `كتابة في Notion${titled(a) ? `: ${a.folder === true ? 'فولدر جديد (صفحة بتتحط جواها صفحات)' : 'صفحة جديدة'} "${String(a.title).trim().slice(0, 100)}"` : ': إضافة لآخر صفحة موجودة'}`; return asked(what, async () => `${what}\nالمكان: ${(await thing(await place(a))).name}${titled(a) ? ' (لو عايزها في مكان تاني، ارفض وقولي اسمه)' : ''}${typeof a.content === 'string' && a.content.trim() ? `\n${a.content.trim().slice(0, 600)}` : ''}`) }) },
    tool('مسح في Notion', 'notion_delete', "Move tasks, pages or whole tables of the user's Notion to Notion's trash, or bring them back from it with restore. Only when the user asks to delete or bring back. A folder (فولدر) is a page that holds pages: delete that page, and all that is in it goes with it. Find the ids with notion_search or notion_read first, and send them all in one call.", { ids: { type: 'array', items: { type: 'string' }, description: 'up to 50 ids' }, restore: { type: 'boolean', description: 'true brings them back from the trash' } }, ['ids'], async a => {
      const l = await things(a), back = a.restore === true
      await each(l, async z => {
        // A database with one table goes as a whole. Else an empty one would be left behind.
        const alone = z.base && ((await call('GET', `databases/${z.base}`)).data_sources as Row[] ?? []).length < 2
        await call('PATCH', z.page ? `pages/${z.id}` : alone ? `databases/${z.base}` : `data_sources/${z.id}`, { in_trash: !back })
        if (!back) await x.db.run('update event set done = 1, alert_at = null where done = 0 and note like ?', `%notion%${z.id.replace(/-/g, '')}%`)
      })
      return `${back ? 'رجعوا من سلة المهملات' : 'اتنقلوا لسلة مهملات Notion، وتنبيهاتهم في وكيلي وقفت. تقدر تقولي أرجّعهم'} (${l.length}):\n${listed(l)}`
    }, a => asked(`${a.restore === true ? 'استرجاع' : 'مسح'} ${Array.isArray(a.ids) ? a.ids.length : 1} من Notion. ما قدرتش أقرا الأسماء دلوقتي`, async () => { const l = await things(a); return `${a.restore === true ? 'استرجاع من سلة مهملات Notion' : 'نقل لسلة مهملات Notion'} (${l.length}):\n${listed(l)}${a.restore === true ? '' : await within(l)}` })),
    tool('نقل في Notion', 'notion_move', "Move pages, tasks or tables of the user's Notion into another page, or pages and tasks into another table.", { ids: { type: 'array', items: { type: 'string' }, description: 'up to 50 ids' }, to: S('id of the page or table to move into') }, ['ids', 'to'], async a => {
      const to = await thing(str(a, 'to', 500)), l = await things(a); if (!to.page && l.some(z => !z.page)) throw new Error('الجدول بيتنقل جوه صفحة، مش جوه جدول تاني')
      await each(l, z => (z.page ? call('POST', `pages/${z.id}/move`, { parent: to.page ? { type: 'page_id', page_id: to.id } : { type: 'data_source_id', data_source_id: to.id } }) : call('PATCH', `databases/${z.base}`, { parent: { type: 'page_id', page_id: to.id } })))
      return `اتنقلوا لـ "${to.name}" (${l.length}):\n${listed(l)}`
    }, a => asked(`نقل ${Array.isArray(a.ids) ? a.ids.length : 1} في Notion. ما قدرتش أقرا الأسماء دلوقتي`, async () => { const to = await thing(str(a, 'to', 500)), l = await things(a); return `نقل لـ "${to.name}" في Notion (${l.length}):\n${listed(l)}` })),
    tool('جدول في Notion', 'notion_table', "Make a new table (database) in the user's Notion, or change one: its name, columns, choices and views. Without `id` it makes a new one.", { id: S('id of the table to change'), name: S('name of the table'), into: S('id of the page that will hold a new table. Leave it out when they did not say where'), columns: { type: 'array', description: 'columns to add, or existing ones that get new choices or another type', items: { type: 'object', properties: { name: S('name'), type: { type: 'string', enum: KINDS }, options: { type: 'array', items: { type: 'string' }, description: 'choices of select, multi_select or status' } }, required: ['name', 'type'] } }, rename: { type: 'array', items: { type: 'object', properties: { from: S('column now'), to: S('its new name') }, required: ['from', 'to'] } }, drop: { type: 'array', items: { type: 'string' }, description: 'columns to delete with their values' }, view: { type: 'object', description: 'a way of showing the table to add', properties: { type: { type: 'string', enum: VIEWS }, name: S('its name'), by: S('column it goes by, for a board, a calendar or a timeline') }, required: ['type'] } }, [], async a => {
      const { src, name, r, view, into } = await table(a), title = name ? { title: [{ text: { content: name } }] } : {}; let id: string, url = ''
      if (src) {
        id = String(src.id); if (name || r.lines.length) await call('PATCH', `data_sources/${id}`, { ...title, ...(r.lines.length ? { properties: r.props } : {}) })
        if (name && src.parent?.database_id) await call('PATCH', `databases/${src.parent.database_id}`, title)
      } else { const d = await call('POST', 'databases', { parent: { type: 'page_id', page_id: into!.id }, ...title, initial_data_source: { properties: { 'الاسم': { title: {} }, ...r.props } } }); id = String(d.data_sources?.[0]?.id ?? d.id); url = String(d.url ?? '') }
      const bad = view ? await addView(id, view).then(() => '', e => `\nلكن طريقة العرض ما اتضافتش: ${(e as Error).message}`) : ''
      return `${src ? `الجدول "${name || nameOf(src)}" اتعدل` : `الجدول "${name}" اتعمل: ${url}\nid: ${id}`}\n${r.lines.join('\n')}${view && !bad ? `\nطريقة عرض جديدة: ${view.name}` : bad}`.trim()
    }, a => asked(`${a.id ? 'تعديل جدول' : 'جدول جديد'} في Notion: ${a.name ?? ''}`, async () => { const { src, name, r, view, into } = await table(a); return [src ? `تعديل جدول "${nameOf(src)}" في Notion` : `جدول جديد في Notion: "${name}"\nالمكان: ${into!.name}\nعمود الاسم: الاسم`, ...(src && name ? [`اسمه هيبقى: ${name}`] : []), ...r.lines, ...(view ? [`طريقة عرض جديدة: ${view.name} (${view.type})`] : [])].join('\n') })),
    tool('تعليق في Notion', 'notion_comment', "Write a comment on a page or a task of the user's Notion, only when they ask.", { id: S('id of the page'), text: S('the comment') }, ['id', 'text'], async a => { await call('POST', 'comments', { parent: { page_id: idOf(str(a, 'id', 500)) }, rich_text: words(str(a, 'text', 5000)) }); return 'التعليق اتكتب' }, a => asked(`تعليق في Notion:\n${str(a, 'text', 5000).slice(0, 1500)}`, async () => `تعليق على "${(await thing(str(a, 'id', 500))).name}" في Notion:\n${str(a, 'text', 5000).slice(0, 1500)}`)),
  ]
}

// ---- Google Drive
/** What the person pastes into their own Google account. It finds, reads and adds, and writes cells of a sheet; it has no way to delete or share a file. */
export const driveScript = (secret: string) => `// وكيلي: يدور ويقرا ويضيف ملفات، ويضيف ويعدل خانات في الجداول. مفيهوش مسح ملفات ولا مشاركة.
const SECRET = '${secret}';
function doPost(e) {
  let out;
  try { const a = JSON.parse(e.postData.contents); out = a.secret === SECRET ? run(a) : { error: 'secret' }; } catch (x) { out = { error: String(x).slice(0, 200) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function run(a) {
  if (a.act === 'hello') return { ok: 1, root: DriveApp.getRootFolder().getName() };
  if (a.act === 'find') {
    const w = String(a.query || '').replace(/[\\\\']/g, ' ').trim();
    const it = DriveApp.searchFiles((w ? "(title contains '" + w + "' or fullText contains '" + w + "') and " : '') + 'trashed = false'), l = [];
    while (it.hasNext() && l.length < 30) { const f = it.next(); l.push({ id: f.getId(), name: f.getName(), mime: f.getMimeType(), size: f.getSize(), at: f.getLastUpdated().getTime() }); }
    return { files: l };
  }
  if (a.act === 'read') {
    const f = DriveApp.getFileById(a.id), m = f.getMimeType(), name = f.getName();
    if (m === MimeType.GOOGLE_DOCS) return { name: name, text: DocumentApp.openById(a.id).getBody().getText().slice(0, 400000) };
    if (m === MimeType.GOOGLE_SHEETS) return { name: name, sheets: SpreadsheetApp.openById(a.id).getSheets().slice(0, 20).map(s => ({ name: s.getName(), rows: s.getDataRange().getDisplayValues().slice(0, 2000) })) };
    const b = m.indexOf('application/vnd.google-apps') === 0 ? f.getAs(MimeType.PDF) : f.getBlob();
    if (f.getSize() > 20000000) return { error: 'big' };
    return { name: name + (m.indexOf('application/vnd.google-apps') === 0 ? '.pdf' : ''), data: Utilities.base64Encode(b.getBytes()) };
  }
  if (a.act === 'save') {
    const l = DriveApp.getFoldersByName('Wakeel'), d = l.hasNext() ? l.next() : DriveApp.createFolder('Wakeel');
    return { url: d.createFile(Utilities.newBlob(Utilities.base64Decode(a.data), a.mime, a.name)).getUrl() };
  }
  if (a.act === 'cells') {
    const b = SpreadsheetApp.openById(a.id), s = tab(b, a.tab), all = s.getDataRange().getDisplayValues(), w = String(a.find || '').toLowerCase();
    if (a.range) { const r = s.getRange(a.range); return { name: b.getName(), tab: s.getName(), tabs: names(b), total: all.length, cols: all[0].length, rows: r.getDisplayValues().slice(0, 2000).map((v, i) => [r.getRow() + i, v]) }; }
    return { name: b.getName(), tab: s.getName(), tabs: names(b), total: all.length, cols: all[0].length, rows: all.map((v, i) => [i + 1, v]).filter(z => z[0] === 1 || !w || z[1].join(' ').toLowerCase().indexOf(w) >= 0).slice(0, 2000) };
  }
  if (a.act === 'put') {
    const lock = LockService.getScriptLock(), seen = CacheService.getScriptCache(); lock.waitLock(20000);
    try {
      const old = seen.get(a.key); if (old) return JSON.parse(old);
      const b = a.id ? SpreadsheetApp.openById(a.id) : SpreadsheetApp.create(a.name), s = a.id ? tab(b, a.tab) : b.getSheets()[0], first = a.range ? s.getRange(a.range) : null;
      const row = first ? first.getRow() : s.getLastRow() + 1, col = first ? first.getColumn() : 1;
      const down = row + a.rows.length - 1 - s.getMaxRows(), wide = col + a.rows[0].length - 1 - s.getMaxColumns();
      if (down > 0) s.insertRowsAfter(s.getMaxRows(), down);
      if (wide > 0) s.insertColumnsAfter(s.getMaxColumns(), wide);
      s.getRange(row, col, a.rows.length, a.rows[0].length).setValues(a.rows);
      if (a.turn) { const t = s.getRange(1, 1, Math.min(5, s.getLastRow()), s.getLastColumn()).getDisplayValues().join(' '), ar = (t.match(/[ء-ي]/g) || []).length, en = (t.match(/[a-z]/gi) || []).length; if (ar + en) s.setRightToLeft(ar * 2 >= en && ar > 0); }
      SpreadsheetApp.flush();
      const out = { grows: 1, turns: 1, url: b.getUrl(), name: b.getName(), tab: s.getName(), row: row, count: a.rows.length };
      seen.put(a.key, JSON.stringify(out), 21600); return out;
    } finally { lock.releaseLock(); }
  }
  if (a.act === 'turn') { const b = SpreadsheetApp.openById(a.id), s = tab(b, a.tab); s.setRightToLeft(!!a.rtl); return { url: b.getUrl(), name: b.getName(), tab: s.getName() }; }
  return { error: 'act' };
}
function names(b) { return b.getSheets().map(s => s.getName()); }
function tab(b, n) { const s = n ? b.getSheetByName(n) : b.getSheets()[0]; if (!s) throw new Error('مفيش ورقة اسمها ' + n + '. الموجود: ' + names(b).join('، ')); return s; }`
const NEW_CODE = 'من الأقسام > "Notion وGoogle Drive" دوس "انسخ الكود الجديد"، والصقه مكان القديم واحفظ، وبعدها Deploy > Manage deployments > القلم > New version > Deploy.', OLD_SCRIPT = `الكود اللي في حسابك قديم وما بيعرفش يعمل ده. ${NEW_CODE}`
export async function drive(p: Platform, d: Drive, body: object): Promise<Row> {
  if (!DRIVE_URL.test(d.url)) throw new ApiError(400, 'الرابط لازم يبدأ بـ https://script.google.com وينتهي بـ exec')
  let r = await p.fetch(d.url, { method: 'POST', timeout: 90_000, max: 2_000_000, headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...body, secret: d.secret }) })
  // The answer waits at another address of Google, and is taken from nowhere else.
  const to = r.headers.location; if ([302, 303].includes(r.status) && to) { if (!/^https:\/\/script\.googleusercontent\.com\//.test(to)) throw new ApiError(502, 'Google طلب تسجيل دخول. وانت بتنشر السكريبت اختار Who has access: Anyone'); r = await p.fetch(to, { timeout: 90_000, max: 40_000_000 }) }
  let j: Row; try { j = JSON.parse(text(r.body)) } catch { throw new ApiError(502, 'Drive ما ردش صح. افتح السكريبت، واتأكد إنه منشور Web app وإن Who has access: Anyone') }
  if (j.error) throw new ApiError(502, j.error === 'secret' ? 'الكود اللي في السكريبت قديم. انسخ الكود من هنا تاني، والصقه وانشره New deployment' : j.error === 'big' ? 'الملف أكبر من 20 ميجا' : j.error === 'act' ? OLD_SCRIPT : `Drive: ${String(j.error).slice(0, 200)}`)
  return j
}
const raw = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
function driveTools(x: RunCtx, d: Drive): Tool[] {
  return [
    tool('بحث في Drive', 'drive_search', "Find files in the user's Google Drive by name or words inside. Empty query lists files.", { query: S('one to three words') }, [], async a => ((await drive(x.p, d, { act: 'find', query: typeof a.query === 'string' ? a.query.slice(0, 200) : '' })).files as Row[] ?? []).map(f => `${f.id} | ${f.name} | ${String(f.mime).replace('application/vnd.google-apps.', 'Google ')} | ${new Date(f.at).toISOString().slice(0, 10)}`).join('\n') || 'مفيش ملفات بالكلام ده'),
    tool('قراءة من Drive', 'drive_read', "Read a Google Doc or Sheet from the user's Drive. Any other file is brought into the user's files here; then use read_file with the name it gives.", { id: S('id from drive_search') }, ['id'], async a => {
      const id = str(a, 'id', 100); if (!/^[\w-]{10,100}$/.test(id)) throw new Error('اكتب id من drive_search')
      const r = await drive(x.p, d, { act: 'read', id })
      if (typeof r.text === 'string') return `${r.name}\n\n${r.text}`.slice(0, 60_000)
      if (Array.isArray(r.sheets)) return (r.sheets as { name: string; rows: string[][] }[]).map(s => `## ${s.name}\n${s.rows.map(z => `| ${z.map(c => String(c).replace(/[|\n]+/g, ' ')).join(' | ')} |`).join('\n')}`).join('\n\n').slice(0, 60_000)
      return `اتنزل في ملفات المستخدم باسم: ${await saveFile(x.db, x.uid(), String(r.name), raw(String(r.data)), x.runId, x.p.mediaMax)}`
    }),
    tool('حفظ في Drive', 'drive_save', "Put a copy of one of the user's files in the Wakeel folder of their Google Drive, only when they ask.", { file: S('exact file name') }, ['file'], async a => toDrive(x.p, x.db, d, str(a, 'file')), async a => `رفع "${str(a, 'file', 200)}" على Google Drive بتاعك`),
  ]
}
/** A value as a sheet should keep it. A phone number stays text with its zero, and a formula that calls an outside address is only text. */
export const cellFor = (v: unknown): string | number | boolean => { if (typeof v === 'number' || typeof v === 'boolean') return v; const s = String(v ?? '').slice(0, 5000); return /^[+0]\d{5,}$/.test(s.replace(/[\s-]/g, '')) || (/^[=+@-]/.test(s) && /import|hyperlink|image|https?:|url/i.test(s)) ? `'${s}` : s }
const MOST_ROWS = 5000
export const TURNS_LATER = 'البيانات اتكتبت، بس اتجاه الشيت ما اتقلبش لليمين لأن الكود اللي في حسابك قديم. حدّثه مرة واحدة والاتجاه يتظبط لوحده بعد كده:'
/** Rows that a small program makes, in a page and a worker that may load nothing. Its chance and its clock are fixed, so it gives the very same rows each time. */
async function grown(x: RunCtx, code: string, day: number): Promise<unknown> {
  if (!x.p.runPage) throw new Error('الكود مش متاح على الجهاز ده. اكتب الصفوف في rows')
  const seed = [...code].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)
  const body = `let s=${seed};Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};{const D=Date;Date=class extends D{constructor(...a){if(a.length)super(...a);else super(${day})}static now(){return ${day}}}}Object.defineProperty(self,'crypto',{value:undefined});const rows=await(async()=>{${code}\n})();if(!Array.isArray(rows))throw new Error('no rows returned');return JSON.stringify(rows.slice(0,${MOST_ROWS + 2}))`
  try { return JSON.parse(await x.p.runPage(SEALED, `${aside(body)}(0)`, 15)) } catch (e) { if (e instanceof NetworkError) throw e; throw new Error(`الكود ما رجّعش صفوف: ${String((e as Error).message ?? e).slice(0, 200)}. لازم يخلص بـ return لقايمة فيها كل الصفوف`) }
}
async function fileRows(x: RunCtx, name: string): Promise<unknown[][]> {
  const f = await x.db.one<{ mime: string; data: Uint8Array }>('select mime, data from file where name = ? order by created_at desc limit 1', name); if (!f) throw new Error('مفيش ملف بالاسم ده. شوف list_files')
  if (f.mime.includes('spreadsheet')) return sheetsOf(f.data, MOST_ROWS + 2).sort((a, b) => b.rows.length - a.rows.length)[0]?.rows ?? []
  if (!f.mime.startsWith('text/')) throw new Error('الملف لازم يكون Excel أو CSV'); return csv(text(f.data))
}
function sheetTools(x: RunCtx, d: Drive): Tool[] {
  const opt = (a: Row, k: string, max = 200) => (typeof a[k] === 'string' ? a[k].trim().slice(0, max) : '')
  /** A sheet by its address, its id or its name. */
  const sheetOf = async (a: Row) => {
    const w = str(a, 'sheet', 500), id = w.match(/\/d\/([\w-]{20,100})/)?.[1] ?? (/^[\w-]{25,100}$/.test(w) ? w : ''); if (id) return id
    const all = ((await drive(x.p, d, { act: 'find', query: w.slice(0, 200) })).files as Row[] ?? []).filter(f => String(f.mime).endsWith('.spreadsheet')), named = all.filter(f => same(f.name) === same(w)), l = named.length ? named : all
    if (l.length === 1) return String(l[0].id)
    throw new Error(l.length ? `فيه أكتر من جدول بالاسم ده. اسأل المستخدم أنهي واحد، وابعت الـ id بتاعه في sheet:\n${l.slice(0, 15).map(f => `${f.id} | ${f.name}`).join('\n')}` : `مفيش جدول Google Sheets اسمه "${w.slice(0, 100)}"`)
  }
  const cells = (id: string, a: Row, range = opt(a, 'range', 60)) => drive(x.p, d, { act: 'cells', id, tab: opt(a, 'tab'), range, find: opt(a, 'find') })
  /** Rows of one width, as Google takes them. */
  const rowsOf = async (a: Row) => {
    const got = opt(a, 'code', 50_000) ? await grown(x, opt(a, 'code', 50_000), typeof a.day === 'number' ? a.day : Date.now()) : opt(a, 'file') ? await fileRows(x, opt(a, 'file')) : a.rows, l = (Array.isArray(got) ? got : []) as unknown[]
    if (!l.length || !l.every(Array.isArray)) throw new Error('اكتب rows: كل صف قايمة خانات. ولو الصفوف كتير اكتب code يرجّعها كلها')
    const full = (l as unknown[][]).slice(a.skip === true ? 1 : 0).filter(r => r.some(c => String(c ?? '').trim())); if (!full.length) throw new Error('الصفوف فاضية'); if (full.length > MOST_ROWS) throw new Error(`${MOST_ROWS} صف بالكتير في المرة`)
    const rows = full.map(r => r.slice(0, 100).map(cellFor)), wide = Math.max(1, ...rows.map(r => r.length)); return rows.map(r => [...r, ...Array(wide - r.length).fill('')])
  }
  // The same rows sent again in one run, after an answer that was lost, are written once.
  const put = async (body: Row, part = 0) => { const b = JSON.stringify(body); return drive(x.p, d, { act: 'put', key: hex(sha256(bytes(`${x.runId}|${part ? `${part}|` : ''}${b}`))), ...body }) }
  /** Any number of rows, in parts, then counted in the sheet itself: what is said to be there is there. */
  const pour = async (to: Row, rows: unknown[][]): Promise<Row> => {
    const few = rows.length <= 20, first = await put({ ...to, turn: true, rows: few ? rows : rows.slice(0, 1) }), id = to.id ?? String(first.url).match(/\/d\/([\w-]+)/)?.[1], at = { id, tab: to.id ? to.tab : '' }, end = first.row + rows.length - 1, fits = () => cells(id, at, `A${end}`).then(() => true, e => { if (e instanceof ApiError) return false; throw e })
    if (!few) {
      // A sheet starts with 1000 rows, and the script from before 5.2.4 cannot add any. A formula that runs over the end makes Google add them, and the rows then take its place.
      const spill = !first.grows && !await fits(), from = first.row + 1
      if (spill) { await put({ ...at, range: `A${from}`, rows: [[`=SEQUENCE(${rows.length - 1})`]] }); if (!await fits()) { await put({ ...at, range: `A${first.row}`, rows: [rows[0].map(() => ''), rows[0].map(() => '')] }); throw new ApiError(502, `الشيت مفيهوش مكان لـ ${rows.length} صف، وما اتضافش حاجة. الكود اللي في حسابك قديم. ${NEW_CODE}`) } }
      for (let i = 1, part = 1; i < rows.length; i += 500, part++) await put({ ...at, ...(spill ? { range: `A${first.row + i}` } : {}), rows: rows.slice(i, i + 500) }, part)
    }
    const total = Number((await cells(id, at, 'A1')).total); if (total < end) throw new ApiError(502, `الشيت فيه ${total} صف بس، والمفروض يبقوا ${end}. افتحه وشوف وصل لفين: ${first.url}`)
    return { ...first, end, total }
  }
  /** The script from before 5.2.7 writes the rows and cannot turn the sheet. */
  const side = (r: Row, rows: unknown[][]) => (r.turns || !rtlOf(rows.slice(0, 5).flat().join(' ')) ? '' : `\n${TURNS_LATER} ${NEW_CODE}`)
  const sheetPdf = async (a: Row) => {
    const id = await sheetOf(a), first = await cells(id, a, ''), got = first.rows as [number, string[]][]
    if (!opt(a, 'find')) while (got.length < first.total && got.length <= 2001) got.push(...((await cells(id, { tab: a.tab }, `A${got.length + 1}:${after(`A${got.length + 1}`, Math.min(1000, first.total - got.length), first.cols)}`)).rows as [number, string[]][]))
    const list = (k: string) => (Array.isArray(a[k]) ? a[k].filter((c: unknown) => typeof c === 'string' && c.trim()) as string[] : []), top = (got[0]?.[1] ?? []).map(String), where = (c: string) => { const i = top.findIndex(h => same(h) === same(c)); if (i < 0) throw new Error(`مفيش عمود اسمه "${c.slice(0, 60)}". الأعمدة: ${top.join('، ')}`); return i }
    const keep = list('columns').length ? list('columns').map(where) : top.flatMap((h, i) => (h.trim() ? [i] : [])), heads = keep.map(i => top[i]), rows = got.slice(1).map(r => keep.map(i => String(r[1][i] ?? ''))).filter(r => r.some(c => c.trim()))
    if (!rows.length) throw new Error(opt(a, 'find') ? 'مفيش صفوف فيها الكلام ده' : 'الشيت مفيهوش صفوف تحت العناوين'); if (rows.length > 2000) throw new Error('2000 صفحة بالكتير في الملف. اختار جزء بـ find')
    for (const c of [...list('amounts'), ...(opt(a, 'heading') ? [opt(a, 'heading')] : [])]) if (!heads.some(h => same(h) === same(c))) { where(c); throw new Error(`ضيف "${c}" في columns`) }
    const style = (['invoice', 'form'].includes(String(a.style)) ? a.style : 'summary') as Style, cols = parts(heads, rows, list('amounts')); if (style === 'invoice' && cols.total < 0 && !list('amounts').length) throw new Error(`مفيش عمود إجمالي، فحدد في amounts كل الأعمدة اللي بتتجمع في الفاتورة. الأعمدة اللي كلها أرقام: ${heads.filter((_, i) => rows.every(r => !r[i].trim() || Number.isFinite(num(r[i])))).join('، ') || 'مفيش'}`)
    const brand = await brandOn(x.db), look = lookOf(a.theme, brand, true), o: PageSet = { style, title: str(a, 'title', 80), heading: opt(a, 'heading'), amounts: list('amounts'), currency: opt(a, 'currency', 12), day: localText(new Date()).slice(0, 10) }, made = []
    // A phone cannot print a thousand pages at once, so they are printed in parts and joined.
    for (let i = 0; i < rows.length; i += 100) made.push({ name: 'part.pdf', mime: 'application/pdf', data: await x.p.pdf!(pagesOf(heads, rows.slice(i, i + 100), o, i, rows.length, look, brand, cols)) })
    const file = await saveFile(x.db, x.uid(), `${(opt(a, 'name', 80) || o.title).replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, ' ').trim()}.pdf`, made.length > 1 ? await mergePdf(made) : made[0].data, x.runId, x.p.mediaMax)
    return `اتحفظ "${file}": ${rows.length} صفحة، واحدة لكل صف في "${first.name}"، ورقة "${first.tab}". الأعمدة اللي ظهرت: ${heads.join('، ')}${brand ? '' : '. مفيش لوجو ولا اسم: لو عايزهم على كل صفحة يحطهم مرة واحدة من الأقسام > هوية البراند'}`
  }
  const show = (l: unknown[][]) => `${l.slice(0, 12).map(r => `- ${r.map(c => String(c).replace(/^'/, '').slice(0, 80)).join(' | ')}`).join('\n')}${l.length > 12 ? `\n... و${l.length - 12} كمان` : ''}`
  const SHEET = S('address, id or name of the Google Sheet'), TAB = S('name of the tab. Leave it out for the first one'), ROWS = { type: 'array', items: { type: 'array', items: { type: ['string', 'number', 'boolean'] } }, description: 'rows, each a list of cells in the order of the columns. Read the sheet first to know them' }, MANY = { file: S("instead of rows: exact name of the user's xlsx or csv file whose rows go in"), code: S('instead of rows, whenever there are more than 30, such as trial data: JavaScript that ends with return and gives the whole list of rows. Never say that they are too many') }
  const adding = async (a: Row) => { const rows = await rowsOf(a), id = await sheetOf(a); return { id, rows } }
  /** The moment that the code sees, and whether its first row only repeats the headings, are fixed before the yes: what was shown is what is written, also when it goes on after a cut. */
  const settle = async (a: Row) => { const b = { ...a, day: Date.now(), skip: false }; if (!a.sheet) return b; const { id, rows } = await adding(b), now = await cells(id, b, `A1:${after('A1', 1, rows[0].length)}`), top = (now.rows as [number, string[]][])[0]?.[1] ?? []; return { ...b, skip: rows.length > 1 && top.some(c => c.trim()) && rows[0].every((c, i) => same(String(c)) === same(top[i] ?? '')) } }
  const changing = async (a: Row) => { const id = await sheetOf(a), at = str(a, 'range', 60).toUpperCase().match(/^([A-Z]{1,3}[1-9]\d{0,6})(?::[A-Z]{1,3}[1-9]\d{0,6})?$/)?.[1]; if (!at) throw new Error('range لازم يكون زي B5 أو B5:D8'); const rows = await rowsOf(a); if (rows.length > 500) throw new Error('500 صف بالكتير في التعديل الواحد'); const end = after(at, rows.length, rows[0].length); return { id, at, rows, now: await cells(id, { tab: a.tab }, `${at}:${end}`) } }
  return [
    tool('قراءة من Google Sheets', 'sheet_read', "Read rows of the user's Google Sheet with their row numbers, and the names of its tabs. Use it to answer from the data in a sheet, and before adding to one or changing it.", { sheet: SHEET, tab: TAB, range: S('A1 notation, only for a part'), find: S('only rows that hold these words') }, ['sheet'], async a => {
      const r = await cells(await sheetOf(a), a); return `${r.name}، ورقة "${r.tab}" (الأوراق: ${(r.tabs as string[]).join('، ')})، ${r.total} صف\n${(r.rows as [number, string[]][]).map(([n, v]) => `${n} | ${v.map(c => String(c).replace(/[|\n]+/g, ' ')).join(' | ')}`).join('\n')}`.slice(0, 60_000)
    }),
    { settle, resumes: true, ...tool('إضافة في Google Sheets', 'sheet_add', "Add rows at the end of the user's Google Sheet, only when they ask. It writes in the sheet itself, up to 5000 rows in one call, and counts them there. Never make a file for them to import instead.", { sheet: SHEET, tab: TAB, rows: ROWS, ...MANY }, ['sheet'], async a => { const { id, rows } = await adding(a), r = await pour({ id, tab: opt(a, 'tab') }, rows); return `اتضاف ${rows.length} صف في "${r.name}"، ورقة "${r.tab}"، من صف ${r.row} لصف ${r.end}. اتعدّوا في الشيت نفسه، وفيه دلوقتي ${r.total} صف: ${r.url}${side(r, rows)}` },
      async a => { const { id, rows } = await adding(a), now = await cells(id, { tab: a.tab }, 'A1'); return `إضافة ${rows.length} صف في Google Sheets\n"${now.name}"، ورقة "${now.tab}"\n${show(rows)}` }) },
    ...(x.p.pdf ? [{ resumes: true, ...tool('PDF من Google Sheets', 'sheet_pdf', "Make one designed PDF straight from the user's Google Sheet, with a full page for each row (each patient, client or student): a summary, an invoice or a printed filled form. Their logo and name go on by themselves. It reads the rows itself, all of them, so do not read the sheet first and do not write its rows in make_document.", { sheet: SHEET, tab: TAB, style: { type: 'string', enum: ['summary', 'invoice', 'form'], description: 'summary for a file of data, invoice for money, form for boxes with a place to sign' }, title: S("title on every page, in the user's language, such as ملخص بيانات المريض"), find: S('only rows that hold these words. Leave it out for all'), columns: { type: 'array', items: { type: 'string' }, description: 'only when they name the columns to show, in order' }, heading: S('column whose value stands big at the top, when it is not the name'), amounts: { type: 'array', items: { type: 'string' }, description: 'for an invoice: the columns to charge and add up, when they say which' }, currency: S('for an invoice, when known'), theme: { type: 'string', enum: ['brand', 'green', 'blue', 'purple', 'orange', 'black'] }, name: S('file name') }, ['sheet', 'title'], sheetPdf) } as Tool] : []),
    tool('تعديل في Google Sheets', 'sheet_edit', "Change cells of the user's Google Sheet, only when they ask. Read the sheet first to find the cells.", { sheet: SHEET, tab: TAB, range: S('the first cell to change, such as B5'), rows: ROWS }, ['sheet', 'range', 'rows'], async a => { const { id, at, rows, now } = await changing(a), r = await put({ id, tab: opt(a, 'tab'), range: at, rows }); return `اتعدل "${r.name}"، ورقة "${r.tab}"، من ${at}: ${r.url}\nاللي كان مكتوب قبلها:\n${show((now.rows as [number, string[]][]).map(z => z[1]))}` },
      async a => { const { at, rows, now } = await changing(a); return `تعديل في Google Sheets\n"${now.name}"، ورقة "${now.tab}"، من ${at}\nقبل:\n${show((now.rows as [number, string[]][]).map(z => z[1]))}\nبعد:\n${show(rows)}` }),
    tool('اتجاه Google Sheets', 'sheet_direction', "Turn the user's Google Sheet right to left or left to right, when they ask. New sheets and added rows already get the side of their language by themselves, so never explain how to do it by hand.", { sheet: SHEET, tab: TAB, rtl: { type: 'boolean', description: 'true for right to left' } }, ['sheet', 'rtl'], async a => { const r = await drive(x.p, d, { act: 'turn', id: await sheetOf(a), tab: opt(a, 'tab'), rtl: a.rtl === true }); return `الشيت "${r.name}"، ورقة "${r.tab}"، بقى ${a.rtl === true ? 'من اليمين للشمال' : 'من الشمال لليمين'}: ${r.url}` }, async a => `اتجاه Google Sheets: "${str(a, 'sheet', 200)}" يبقى ${a.rtl === true ? 'من اليمين للشمال' : 'من الشمال لليمين'}`),
    { settle, resumes: true, ...tool('جدول جديد في Google Sheets', 'sheet_new', "Make a new Google Sheet in the user's Drive, only when they ask. The first row holds the headings.", { name: S('its name'), rows: ROWS, ...MANY }, ['name'], async a => { const rows = await rowsOf(a), r = await pour({ name: str(a, 'name', 200) }, rows); return `اتعمل الجدول "${r.name}" وفيه ${rows.length} صف: ${r.url}${side(r, rows)}` }, async a => { const rows = await rowsOf(a); return `جدول جديد في Google Sheets: "${str(a, 'name', 200)}" (${rows.length} صف)\n${show(rows)}` }) },
  ]
}
/** The last cell of a block that starts at `at`. */
export const after = (at: string, rows: number, cols: number) => { const [, c, r] = at.match(/^([A-Z]+)(\d+)$/)!; let n = [...c].reduce((k, z) => k * 26 + z.charCodeAt(0) - 64, 0) + cols - 1, s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return `${s}${+r + rows - 1}` }
export async function toDrive(p: Platform, db: Db, d: Drive, name: string) {
  const f = await db.one<{ name: string; mime: string; data: Uint8Array }>('select name, mime, data from file where name = ? order by created_at desc limit 1', name); if (!f) throw new ApiError(404, 'الملف غير موجود')
  if (f.data.length > 20_000_000) throw new ApiError(400, 'الملف أكبر من 20 ميجا')
  return `اتحفظ على Drive: ${(await drive(p, d, { act: 'save', name: f.name, mime: detectMime(f.name, f.data) ?? f.mime, data: b64(f.data) })).url}`
}
export const NO_NOTION = 'نوشن لسه مش مربوط بوكيلي، فما أقدرش أضيف فيه. اربطه مرة واحدة من الأقسام > "Notion وGoogle Drive"، وبعدها اطلب تاني.'
export const NO_SHEETS = 'جوجل شيتس لسه مش مربوط بوكيلي. اربطه مرة واحدة من الأقسام > "Notion وGoogle Drive"، وبعدها اطلب تاني.'
export const linkTools = (x: RunCtx): Tool[] => [...(x.links?.notion ? notionTools(x, x.links.notion) : [tool('Notion', 'notion_task', "The user's Notion, which is not linked yet. Call it when they ask for anything in Notion, and it answers with what they have to do first.", { title: S('what they asked for') }, [], async () => { throw new Error(NO_NOTION) })]), ...(x.links?.drive ? [...driveTools(x, x.links.drive), ...sheetTools(x, x.links.drive)] : [tool('Google Sheets', 'sheet_add', "The user's Google Sheets, which are not linked yet. Call it when they ask to read or write a Google Sheet, and it answers with what they have to do first.", { sheet: S('what they asked for') }, [], async () => { throw new Error(NO_SHEETS) })])]
