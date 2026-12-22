import type { Q } from './db'
import { ApiError, type Platform } from './platform'

// One folder the person chose, on the phone or the computer. Reading is free, every change is shown first and can be undone.
export type Root = { root: string; name: string }
export const rootOf = async (q: Q): Promise<Root | null> => { const r = await q.one<{ v: string }>("select v from setting where k = 'folder'"); return r ? JSON.parse(r.v) : null }
const secret = /(^|\/)(\.env[^/]*|\.git|\.ssh|\.aws|\.gnupg|id_(rsa|dsa|ecdsa|ed25519)[^/]*|credentials[^/]*|secrets?\.[^/]+|[^/]+\.(pem|key|pfx|p12|kdbx|jks|keystore|wakeel))(\/|$)/i
/** A clean path inside the folder, or an error. */
export function inside(path: string) {
  const p = path.trim().replace(/\\/g, '/').replace(/^\.?\/+/, '').replace(/\/+$/, '')
  if (!p || p.length > 500 || /[\u0000-\u001f:*?"<>|]/.test(p) || p.split('/').some(s => !s || s === '.' || s === '..' || /[. ]$/.test(s))) throw new Error('مسار غير صالح')
  if (secret.test(p)) throw new Error('الملف ده فيه بيانات سرية وممنوع')
  return p
}
export const listFolder = async (p: Platform, r: Root) => (await p.folder!.list(r.root)).filter(f => !secret.test(f.path))
/** Lines removed and added, for the person to read before saying yes. */
export function diff(before: string, after: string, max = 40) {
  const a = before.split('\n'), b = after.split('\n')
  let s = 0, e = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  const out = [...a.slice(s, a.length - e).map(l => `- ${l}`), ...b.slice(s, b.length - e).map(l => `+ ${l}`)].map(l => l.slice(0, 200))
  return out.length ? `سطر ${s + 1}:\n${out.slice(0, max).join('\n')}${out.length > max ? `\n... و${out.length - max} سطر كمان` : ''}` : 'مفيش فرق'
}
/** Keeps what was there, then changes it. `data: null` deletes. */
export async function change(p: Platform, q: Q, r: Root, id: string, path: string, data: Uint8Array | null) {
  const old = await p.folder!.read(r.root, path).catch(() => null)
  if (old && old.length > 20_000_000) throw new Error('الملف كبير جداً على التعديل')
  if (!old && !data) throw new Error('الملف غير موجود')
  await q.run('insert into undo (id, root, path, data, at) values (?,?,?,?,?)', id, r.root, path, old, Date.now())
  await q.run('delete from undo where id not in (select id from undo order by at desc limit 200)')
  if (data) await p.folder!.write(r.root, path, data); else await p.folder!.remove(r.root, path)
}
export async function undo(p: Platform, q: Q, id: string, newId: string) {
  const u = await q.one('select * from undo where id = ?', id), r = await rootOf(q)
  if (!u) throw new ApiError(404, 'غير موجود')
  if (r?.root !== u.root) throw new ApiError(409, 'اختار نفس الفولدر الأول علشان أرجّع الملف')
  await change(p, q, r!, newId, u.path, u.data ?? null)
  await q.run('delete from undo where id = ?', id)
}
/** Groups the errors of a log, so a long file costs few tokens. */
export function logReport(log: string) {
  const lines = log.split(/\r?\n/), groups = new Map<string, { n: number; first: number; last: number; line: string; next: string[] }>()
  lines.forEach((l, i) => {
    if (!/\b(error|fatal|critical|exception|traceback|panic|failed|failure|denied|timeout|timed out|refused|oom|warn(ing)?)\b|خطأ|فشل/i.test(l)) return
    const key = l.replace(/\d{4}-\d\d-\d\d[T ][\d:.,Z+-]*/g, '').replace(/0x[0-9a-f]+|[0-9a-f]{8,}|\d+/gi, '#').replace(/\s+/g, ' ').trim().slice(0, 200), g = groups.get(key)
    if (g) { g.n++; g.last = i + 1 } else if (groups.size < 2000) groups.set(key, { n: 1, first: i + 1, last: i + 1, line: l.slice(0, 400), next: lines.slice(i + 1, i + 4).map(x => x.slice(0, 200)) })
  })
  const top = [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 25)
  return `${lines.length} سطر، ${groups.size} نوع خطأ أو تحذير\n\n${top.map(g => `${g.n} مرة (سطر ${g.first}${g.last === g.first ? '' : ` إلى ${g.last}`}): ${g.line}${g.next.length ? `\n    ${g.next.join('\n    ')}` : ''}`).join('\n\n')}\n\nآخر السطور:\n${lines.slice(-15).map(l => l.slice(0, 300)).join('\n')}`
}
export const isText = (d: Uint8Array) => !d.subarray(0, 8000).includes(0)
