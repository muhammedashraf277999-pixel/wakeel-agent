import { gcm } from '@noble/ciphers/aes.js'
import { gunzipSync, gzipSync } from 'fflate'
import type { Q } from './db'
import { ApiError, bytes, text, type Platform, type Row, type Val } from './platform'

// Everything except the activity log, which belongs to one device.
const TABLES = ['setting', 'provider', 'agent', 'tool', 'space', 'chat', 'course', 'lesson', 'exam', 'deck', 'card', 'study', 'learner', 'concept', 'task', 'run', 'step', 'revision', 'file', 'memory', 'rule', 'saved', 'event', 'expense', 'bill', 'post', 'film', 'project', 'item'] as const
const MAGIC = 'WKBK1', MAX = 60_000_000
export type Lock = { salt: Uint8Array; key: Uint8Array }
export const lockWith = async (p: Platform, password: string): Promise<Lock> => { const salt = p.random(16); return { salt, key: await p.argon2(password, salt) } }
/** Rows as JSON, then file contents raw one after another, so large files are not blown up as text. */
export async function exportAll(p: Platform, q: Q, lock: Lock) {
  const data: Record<string, Row[]> = {}, blobs: Uint8Array[] = []
  let size = 0, skipped = 0
  // Videos and recordings stay out: they are large, and the person has the originals.
  const media = "mime like 'video/%' or mime like 'audio/%'"
  skipped += (await q.one<{ n: number }>(`select count(*) as n from file where ${media}`))!.n
  for (const t of TABLES) data[t] = (await q.all(`select * from ${t}${t === 'file' ? ` where not (${media}) order by created_at desc` : ''}`)).flatMap(r => {
    if (t !== 'file') return [r]
    if (size + r.data.length > MAX) { skipped++; return [] }
    size += r.data.length; blobs.push(r.data)
    return [{ ...r, data: r.data.length }]
  })
  const json = bytes(JSON.stringify(data)), all = new Uint8Array(4 + json.length + size)
  new DataView(all.buffer).setUint32(0, json.length); all.set(json, 4)
  let at = 4 + json.length
  for (const b of blobs) { all.set(b, at); at += b.length }
  const { salt, key } = lock, nonce = p.random(12), box = gcm(key, nonce, bytes(MAGIC)).encrypt(gzipSync(all, { level: 4 }))
  const out = new Uint8Array(33 + box.length)
  out.set(bytes(MAGIC)); out.set(salt, 5); out.set(nonce, 21); out.set(box, 33)
  return { data: out, skipped }
}
export async function openBackup(raw: Uint8Array, keyFor: (salt: Uint8Array) => Uint8Array | Promise<Uint8Array>) {
  if (raw.length < 60 || text(raw.slice(0, 5)) !== MAGIC) throw new ApiError(400, 'ده مش ملف نسخة احتياطية من وكيلي')
  const key = await keyFor(raw.slice(5, 21))
  let all: Uint8Array
  try { all = gunzipSync(gcm(key, raw.slice(21, 33), bytes(MAGIC)).decrypt(raw.slice(33))) } catch { throw new ApiError(401, 'كلمة مرور النسخة غير صحيحة أو الملف تالف') }
  const n = new DataView(all.buffer, all.byteOffset).getUint32(0), data = JSON.parse(text(all.slice(4, 4 + n))) as Record<string, Row[]>
  let at = 4 + n
  for (const f of data.file ?? []) { const size = f.data as number; f.data = all.slice(at, at + size); at += size }
  return data
}
/** Replaces what is in this account. Runs inside one transaction: all of it or none. */
export async function importAll(q: Q, data: Record<string, Row[]>) {
  for (const t of [...TABLES].reverse()) await q.run(`delete from ${t}`)
  for (const t of TABLES) {
    const cols = (await q.all<{ name: string }>(`pragma table_info(${t})`)).map(c => c.name) // names come from our own schema, never from the file
    for (const r of data[t] ?? []) { const use = cols.filter(c => c in r); await q.run(`insert into ${t} (${use.join(',')}) values (${use.map(() => '?').join(',')})`, ...use.map(c => r[c] as Val)) }
  }
}
/** What a copy holds, for a person to see before trusting or using it. */
export const inside = (d: Record<string, Row[]>) => ({ chats: d.chat?.length ?? 0, tasks: d.task?.filter(t => !t.chat_id).length ?? 0, files: d.file?.length ?? 0, spaces: d.space?.length ?? 0, keys: d.provider?.length ?? 0 })
