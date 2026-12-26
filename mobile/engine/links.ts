import type { Db } from './db'
import { detectMime, saveFile } from './files'
import { localText, pad } from './cron'
import { b64 } from './mail'
import { parseLocal, saveEvent } from './planner'
import { ApiError, NetworkError, text, type Platform } from './platform'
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
async function notion(p: Platform, token: string, method: string, path: string, body?: object): Promise<Row> {
  const r = await p.fetch(`https://api.notion.com/v1/${path}`, { method, timeout: 40_000, max: 8_000_000, headers: { authorization: `Bearer ${token}`, 'notion-version': '2026-03-11', 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
  let j: Row = {}; try { j = JSON.parse(text(r.body)) } catch { /* the status says enough */ }
  if (r.status < 300) return j
  throw new ApiError(r.status === 401 ? 401 : 502, r.status === 401 ? 'Notion رفض المفتاح. اعمل واحد جديد وانسخه كامل' : r.status === 404 ? 'الصفحة مش موجودة أو مش متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط' : r.status === 403 ? `وكيلي محتاج إذن ${method === 'PATCH' ? 'التعديل في Notion: افتح صفحة الربط > Configuration، وعلّم على Update content' : method === 'POST' && path === 'pages' ? 'الإضافة في Notion: افتح صفحة الربط > Configuration، وعلّم على Insert content' : 'القراءة في Notion: افتح صفحة الربط > Configuration، وعلّم على Read content'}، واحفظ. المفتاح مش هيتغير` : r.status === 429 ? 'Notion طلب نستنى شوية. جرب بعد دقيقة' : `Notion رد بخطأ ${r.status}${j.code ? ` (${String(j.code).slice(0, 60)})` : ''}${r.status === 400 && j.message ? `: ${String(j.message).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`)
}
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
  /** What will be written, worked out the same way for the question and for the write itself. */
  const planned = (cols: Cols, a: Row) => {
    const props: Row = {}, lines: string[] = [], put = (name: string, v: unknown) => { const r = valueFor(name, cols[name], v); props[name] = r.send; lines.push(`${name}: ${r.said}`) }, given = (k: string) => typeof a[k] === 'string' && !!a[k].trim(), title = Object.keys(cols).find(n => cols[n].type === 'title')
    if (given('title') && title) put(title, a.title)
    let undated = ''
    if (given('due')) { const n = columnFor(cols, ['date'], DUE); if (n) put(n, a.due); else undated = moment(a.due.trim()).slice(0, 16).replace('T', ' ') }
    if (given('status')) { const n = columnFor(cols, ['status', 'select', 'checkbox'], STATE); if (!n) throw new Error('الجدول ده مفيهوش عمود للحالة'); put(n, a.status) }
    for (const [k, v] of Object.entries(a.fields && typeof a.fields === 'object' ? a.fields as Row : {}).slice(0, 20)) { const n = Object.keys(cols).find(z => same(z) === same(k)); if (!n) throw new Error(`مفيش عمود اسمه ${k}. الأعمدة: ${Object.keys(cols).join('، ')}`); put(n, Array.isArray(v) ? v.join(',') : v) }
    const alert = given('remind_at') ? parseLocal(a.remind_at.trim()) : null
    if (given('remind_at') && (!alert || alert < Date.now())) throw new Error('ميعاد التنبيه لازم يكون جاي، وبالشكل YYYY-MM-DDTHH:mm')
    if (alert) lines.push(`تنبيه من وكيلي: ${localText(new Date(alert))}`)
    return { props, lines, undated, alert }
  }
  const linkedEvent = (id: string) => x.db.one<{ id: string; at: number }>('select id, at from event where done = 0 and note like ? order by at limit 1', `%${id.replace(/-/g, '')}%`)
  const remember = async (title: string, at: number, url: string, id: string) => localText(new Date(await saveEvent(x.db, { id: (await linkedEvent(id))?.id ?? x.uid(), title: title.slice(0, 200), note: url, at, before: 0 })))
  const editing = async (a: Row) => {
    const id = idOf(str(a, 'id', 500)), page = await call('GET', `pages/${id}`), src = page.parent?.data_source_id ? await source(page.parent.data_source_id) : null, cols = (src?.properties ?? page.properties ?? {}) as Cols, r = planned(cols, a)
    if (r.undated) throw new Error('الجدول ده مفيهوش عمود تاريخ')
    const find = typeof a.find === 'string' ? a.find : '', to = typeof a.replace === 'string' ? a.replace : '', add = typeof a.append === 'string' ? a.append.trim() : ''
    if (!r.lines.length && !find && !add) throw new Error('اكتب إيه اللي يتغير')
    return { id, page, r, find, to, add }
  }
  // What Notion could not answer just now is still asked about, by its name. What is wrong in the request itself is reported back.
  const asked = (what: string, fn: () => Promise<string>) => fn().catch(e => { if (e instanceof NetworkError || e instanceof ApiError) return what; throw e })
  const FIELDS = { type: 'object', description: 'other columns by their exact name, e.g. {"Priority":"High"}' }, DUE_AT = S('due date, YYYY-MM-DD, or YYYY-MM-DDTHH:mm when a time was said'), ALERT = S('local time YYYY-MM-DDTHH:mm of an alert on the phone and Telegram. Fill it when the user asks to be reminded or alerted; do not call add_event for the same task')
  return [
    tool('مهمة جديدة في Notion', 'notion_task', "Create a real task in the user's Notion tasks table, with its date, status and other columns, and an alert when they ask for one. When the user wants to choose the time themselves, call ask_user with pick_time first.", { title: S('the task'), due: DUE_AT, status: S('state, in the user\'s words'), remind_at: ALERT, content: S('details in Markdown'), fields: FIELDS, table: S('id or name of the table, only when there is more than one') }, ['title'], async a => {
      const title = str(a, 'title', 1900), src = await tableOf(a.table), r = planned(src.properties, a), content = [r.undated && `الميعاد: ${r.undated}`, typeof a.content === 'string' ? a.content.slice(0, 100_000) : ''].filter(Boolean).join('\n\n')
      const page = await call('POST', 'pages', { parent: { type: 'data_source_id', data_source_id: src.id }, properties: r.props, ...(content ? { markdown: content } : {}) }), url = String(page.url ?? '')
      const alert = r.alert ? await remember(title, r.alert, url || String(page.id), String(page.id)).then(t => `\nالتنبيه اتظبط: ${t}`, e => `\nالمهمة اتعملت، لكن التنبيه ما اتظبطش: ${(e as Error).message}`) : ''
      return `المهمة اتعملت في "${nameOf(src)}": ${url}\n${r.lines.filter(l => !l.startsWith('تنبيه من وكيلي')).join('\n')}${r.undated ? '\nالجدول مفيهوش عمود تاريخ، فالميعاد مكتوب جوه المهمة' : ''}${alert}`
    }, a => asked(`مهمة جديدة في Notion: ${str(a, 'title')}`, async () => { str(a, 'title'); const src = await tableOf(a.table), r = planned(src.properties, a); return `مهمة جديدة في Notion، جدول "${nameOf(src)}"\n${r.lines.join('\n')}${r.undated ? `\nالميعاد (جوه المهمة): ${r.undated}` : ''}${typeof a.content === 'string' && a.content.trim() ? `\nالتفاصيل: ${a.content.trim().slice(0, 600)}` : ''}` })),
    tool('تعديل في Notion', 'notion_edit', "Change a task or a page in the user's Notion: its name, date, status, other columns, or its text. Find the id with notion_search or notion_read first. It never deletes a page.", { id: S('id of the task or page, or its address'), title: S('new name'), due: S('new date, YYYY-MM-DD or YYYY-MM-DDTHH:mm, or none'), status: S('new state'), remind_at: ALERT, fields: FIELDS, find: S('text on the page to change, copied exactly'), replace: S('what to put in its place'), append: S('Markdown to add at the end') }, ['id'], async a => {
      const { id, page, r, find, to, add } = await editing(a), did: string[] = []
      try {
        if (Object.keys(r.props).length) { await call('PATCH', `pages/${id}`, { properties: r.props }); did.push(...r.lines.filter(l => !l.startsWith('تنبيه من وكيلي'))) }
        if (find) { await call('PATCH', `pages/${id}/markdown`, { type: 'update_content', update_content: { content_updates: [{ old_str: find, new_str: to }] } }).catch(e => { throw /validation_error|400/.test((e as Error).message) ? new Error('النص ده مش موجود في الصفحة بالظبط، أو متكرر. اقراها بـ notion_read وانسخ جزء أطول') : e }); did.push('النص اتعدل') }
        if (add) { await call('PATCH', `pages/${id}/markdown`, { type: 'insert_content', insert_content: { content: add.slice(0, 100_000), position: { type: 'end' } } }); did.push('اتضاف في آخر الصفحة') }
        if (r.alert) did.push(`التنبيه اتظبط: ${await remember(typeof a.title === 'string' && a.title.trim() ? a.title.trim() : nameOf(page), r.alert, String(page.url ?? id), id)}`)
        else if (a.due || a.status) { const e = await linkedEvent(id); if (e) did.push(`ملحوظة: عليها تنبيه لسه مظبوط على ${localText(new Date(e.at))} (${e.id})`) }
      } catch (e) { throw did.length ? new Error(`اتعمل جزء (${did.join('، ')}) وبعدين: ${(e as Error).message}`) : e }
      return `اتعدلت "${nameOf(page)}": ${page.url ?? ''}\n${did.join('\n')}`
    }, a => asked(`تعديل في Notion: ${str(a, 'id', 500)}`, async () => {
      const { page, r, find, to, add } = await editing(a), was = (l: string) => { const n = Object.keys(r.props).find(k => l.startsWith(`${k}: `)), old = n ? cell(page.properties?.[n]) : ''; return n && old ? `${n}: ${old.slice(0, 200)} ← ${l.slice(n.length + 2)}` : l }
      return [`تعديل في Notion: "${nameOf(page)}"`, ...r.lines.map(was), ...(find ? [`- ${find.slice(0, 600)}`, `+ ${to.slice(0, 600)}`] : []), ...(add ? [`هيتضاف في الآخر: ${add.slice(0, 600)}`] : [])].join('\n')
    })),
    tool('بحث في Notion', 'notion_search', "Find pages and tables in the user's Notion by title. Empty query lists the newest.", { query: S('words of the title') }, [], async a => {
      const r = await call('POST', 'search', { query: typeof a.query === 'string' ? a.query.slice(0, 200) : '', page_size: 25, sort: { direction: 'descending', timestamp: 'last_edited_time' } })
      return (r.results as Row[] ?? []).map(o => `${o.id} | ${o.object === 'page' ? 'صفحة' : 'جدول'} | ${nameOf(o)} | ${String(o.last_edited_time ?? '').slice(0, 10)}`).join('\n') || 'مفيش صفحات بالاسم ده متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط.'
    }),
    tool('قراءة من Notion', 'notion_read', "Read a page or a table of the user's Notion.", { id: S('id from notion_search, or the page address') }, ['id'], async a => {
      const id = idOf(str(a, 'id', 500))
      if (await isPage(x.p, token, id)) { const r = await call('GET', `pages/${id}/markdown`); return `${String(r.markdown ?? '').slice(0, 60_000) || 'الصفحة فاضية'}${r.truncated ? '\n[الصفحة طويلة، وده جزء منها]' : ''}` }
      const r = await call('POST', `data_sources/${(await source(id)).id}/query`, { page_size: 100 }), rows = (r.results as Row[] ?? []).filter(o => o.properties), cols = [...new Set(rows.flatMap(o => Object.keys(o.properties)))].filter(k => rows.some(o => cell(o.properties[k]))).slice(0, 20)
      const line = (l: string[]) => `| ${l.map(s => s.replace(/[|\n]+/g, ' ')).join(' | ')} |`
      return rows.length ? `${[line([...cols, 'id']), `|${[...cols, 'id'].map(() => '---').join('|')}|`, ...rows.map(o => line([...cols.map(k => cell(o.properties[k])), o.id]))].join('\n').slice(0, 60_000)}${r.has_more ? '\n[أول 100 سطر بس]' : ''}` : 'الجدول فاضي'
    }),
    tool('إضافة في Notion', 'notion_add', "Write to the user's Notion, only when they ask: with `title` it makes a new page inside `into` (a page or a table), without it the text goes at the end of the page `into`. Text in Markdown.", { into: S('id from notion_search'), title: S('title of the new page'), content: S('Markdown') }, ['into', 'content'], async a => {
      const into = idOf(str(a, 'into', 500)), content = str(a, 'content', 100_000)
      if (typeof a.title !== 'string' || !a.title.trim()) { await call('PATCH', `pages/${into}/markdown`, { type: 'insert_content', insert_content: { content, position: { type: 'end' } } }); return 'اتضاف في آخر الصفحة' }
      const r = await call('POST', 'pages', { parent: await isPage(x.p, token, into) ? { page_id: into } : { data_source_id: into }, properties: { title: { title: [{ text: { content: a.title.trim().slice(0, 1900) } }] } }, markdown: content }); return `اتعملت الصفحة: ${r.url ?? ''}`
    }, async a => `كتابة في Notion${typeof a.title === 'string' && a.title.trim() ? `: صفحة جديدة "${a.title.trim().slice(0, 100)}"` : ': إضافة لآخر صفحة موجودة'}`),
  ]
}

// ---- Google Drive
/** What the person pastes into their own Google account. It finds, reads and adds; it has no way to delete, change or share. */
export const driveScript = (secret: string) => `// وكيلي: يدور ويقرا ويضيف ملفات بس. مفيهوش مسح ولا تعديل ولا مشاركة.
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
  return { error: 'act' };
}`
export async function drive(p: Platform, d: Drive, body: object): Promise<Row> {
  if (!DRIVE_URL.test(d.url)) throw new ApiError(400, 'الرابط لازم يبدأ بـ https://script.google.com وينتهي بـ exec')
  let r = await p.fetch(d.url, { method: 'POST', timeout: 90_000, max: 2_000_000, headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...body, secret: d.secret }) })
  // The answer waits at another address of Google, and is taken from nowhere else.
  const to = r.headers.location; if ([302, 303].includes(r.status) && to) { if (!/^https:\/\/script\.googleusercontent\.com\//.test(to)) throw new ApiError(502, 'Google طلب تسجيل دخول. وانت بتنشر السكريبت اختار Who has access: Anyone'); r = await p.fetch(to, { timeout: 90_000, max: 40_000_000 }) }
  let j: Row; try { j = JSON.parse(text(r.body)) } catch { throw new ApiError(502, 'Drive ما ردش صح. افتح السكريبت، واتأكد إنه منشور Web app وإن Who has access: Anyone') }
  if (j.error) throw new ApiError(502, j.error === 'secret' ? 'الكود اللي في السكريبت قديم. انسخ الكود من هنا تاني، والصقه وانشره New deployment' : j.error === 'big' ? 'الملف أكبر من 20 ميجا' : `Drive: ${String(j.error).slice(0, 200)}`)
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
export async function toDrive(p: Platform, db: Db, d: Drive, name: string) {
  const f = await db.one<{ name: string; mime: string; data: Uint8Array }>('select name, mime, data from file where name = ? order by created_at desc limit 1', name); if (!f) throw new ApiError(404, 'الملف غير موجود')
  if (f.data.length > 20_000_000) throw new ApiError(400, 'الملف أكبر من 20 ميجا')
  return `اتحفظ على Drive: ${(await drive(p, d, { act: 'save', name: f.name, mime: detectMime(f.name, f.data) ?? f.mime, data: b64(f.data) })).url}`
}
export const NO_NOTION = 'نوشن لسه مش مربوط بوكيلي، فما أقدرش أضيف فيه. اربطه مرة واحدة من الأقسام > "Notion وGoogle Drive"، وبعدها اطلب تاني.'
export const linkTools = (x: RunCtx): Tool[] => [...(x.links?.notion ? notionTools(x, x.links.notion) : [tool('Notion', 'notion_task', "The user's Notion, which is not linked yet. Call it when they ask for anything in Notion, and it answers with what they have to do first.", { title: S('what they asked for') }, [], async () => { throw new Error(NO_NOTION) })]), ...(x.links?.drive ? driveTools(x, x.links.drive) : [])]
