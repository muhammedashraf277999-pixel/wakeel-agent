import type { Q } from './db'
import { ApiError } from './platform'

export const MAX_FILE = 10_000_000
const TEXT: Record<string, string> = { txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html' }
/** The type comes from the bytes, not from the name alone. */
export function detectMime(name: string, d: Uint8Array) {
  const ext = name.split('.').at(-1)!.toLowerCase()
  if (String.fromCharCode(...d.slice(0, 5)) === '%PDF-') return ext === 'pdf' ? 'application/pdf' : null
  if (!TEXT[ext] || d.includes(0)) return null
  try { new TextDecoder('utf-8', { fatal: true }).decode(d) } catch { return null }
  return TEXT[ext]
}
export async function saveFile(q: Q, id: string, name: string, data: Uint8Array, runId: string | null = null) {
  const clean = name.replace(/[\u0000-\u001f/\\:*?"<>|]/g, '_').slice(-120), mime = detectMime(clean, data)
  if (!data.length || data.length > MAX_FILE) throw new ApiError(400, 'الحد الأقصى للملف 10 ميجا')
  if (!mime) throw new ApiError(400, 'الأنواع المسموحة: txt, md, csv, json, html, pdf')
  const used = (await q.one<{ n: number }>('select coalesce(sum(size), 0) as n from file'))!.n
  if (used + data.length > 500_000_000) throw new ApiError(400, 'مساحة الملفات امتلأت')
  await q.run('insert into file (id, run_id, name, mime, size, data, created_at) values (?,?,?,?,?,?,?)', id, runId, clean, mime, data.length, data, Date.now())
  return clean
}
