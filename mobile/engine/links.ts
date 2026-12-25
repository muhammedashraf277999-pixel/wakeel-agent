import type { Db } from './db'
import { detectMime, saveFile } from './files'
import { b64 } from './mail'
import { ApiError, text, type Platform } from './platform'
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
  throw new ApiError(r.status === 401 ? 401 : 502, r.status === 401 ? 'Notion رفض المفتاح. اعمل واحد جديد وانسخه كامل' : r.status === 404 ? 'الصفحة مش موجودة أو مش متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط' : r.status === 403 ? 'الربط ده مالوش صلاحية للخطوة دي في Notion' : r.status === 429 ? 'Notion طلب نستنى شوية. جرب بعد دقيقة' : `Notion رد بخطأ ${r.status}${j.code ? ` (${String(j.code).slice(0, 60)})` : ''}`)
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
function notionTools(x: RunCtx, token: string): Tool[] {
  const call = (method: string, path: string, body?: object) => notion(x.p, token, method, path, body)
  return [
    tool('بحث في Notion', 'notion_search', "Find pages and tables in the user's Notion by title. Empty query lists the newest.", { query: S('words of the title') }, [], async a => {
      const r = await call('POST', 'search', { query: typeof a.query === 'string' ? a.query.slice(0, 200) : '', page_size: 25, sort: { direction: 'descending', timestamp: 'last_edited_time' } })
      return (r.results as Row[] ?? []).map(o => `${o.id} | ${o.object === 'page' ? 'صفحة' : 'جدول'} | ${nameOf(o)} | ${String(o.last_edited_time ?? '').slice(0, 10)}`).join('\n') || 'مفيش صفحات بالاسم ده متشاركة مع وكيلي. من Notion: النقط فوق الصفحة > Connections > اختار الربط.'
    }),
    tool('قراءة من Notion', 'notion_read', "Read a page or a table of the user's Notion.", { id: S('id from notion_search, or the page address') }, ['id'], async a => {
      const id = idOf(str(a, 'id', 500))
      if (await isPage(x.p, token, id)) { const r = await call('GET', `pages/${id}/markdown`); return `${String(r.markdown ?? '').slice(0, 60_000) || 'الصفحة فاضية'}${r.truncated ? '\n[الصفحة طويلة، وده جزء منها]' : ''}` }
      const r = await call('POST', `data_sources/${id}/query`, { page_size: 100 }), rows = (r.results as Row[] ?? []).filter(o => o.properties), cols = [...new Set(rows.flatMap(o => Object.keys(o.properties)))].filter(k => rows.some(o => cell(o.properties[k]))).slice(0, 20)
      const line = (l: string[]) => `| ${l.map(s => s.replace(/[|\n]+/g, ' ')).join(' | ')} |`
      return rows.length ? `${[line(cols), `|${cols.map(() => '---').join('|')}|`, ...rows.map(o => line(cols.map(k => cell(o.properties[k]))))].join('\n').slice(0, 60_000)}${r.has_more ? '\n[أول 100 سطر بس]' : ''}` : 'الجدول فاضي'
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
export const linkTools = (x: RunCtx): Tool[] => [...(x.links?.notion ? notionTools(x, x.links.notion) : []), ...(x.links?.drive ? driveTools(x, x.links.drive) : [])]
