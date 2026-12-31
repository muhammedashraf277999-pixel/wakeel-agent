import { gcm } from '@noble/ciphers/aes.js'
import { gunzipSync, gzipSync } from 'fflate'
import { KEPT, type Q } from './db'
import { blend, keepLoser } from './merge'
import { ApiError, bytes, text, type Platform, type Row, type Val } from './platform'

// Everything except the activity log, which belongs to one device.
const TABLES = ['setting', ...KEPT, 'touched'] as const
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
    if (t === 'touched') await q.run('delete from touched') // written by the triggers just now; the real times come with the copy
    const cols = (await q.all<{ name: string }>(`pragma table_info(${t})`)).map(c => c.name) // names come from our own schema, never from the file
    for (const r of data[t] ?? []) { const use = cols.filter(c => c in r); await q.run(`insert into ${t} (${use.join(',')}) values (${use.map(() => '?').join(',')})`, ...use.map(c => r[c] as Val)) }
  }
}
/** These belong to one device. */
export const LOCAL = ['folder', 'lists', 'autobackup', 'autobackup_state', 'lanes', 'sync', 'device']
type Stamp = { at: number; gone: number }
const stamps = (l: Row[]) => new Map(l.map(r => [`${r.t}/${r.id}`, { at: r.at, gone: r.gone } as Stamp]))
/** Adds a copy to what is here, row by row: the later edit of each row stays, and what was deleted after the copy was made stays deleted. Runs inside one transaction. */
export async function mergeAll(q: Q, data: Record<string, Row[]>) {
  const here = stamps(await q.all('select * from touched')), there = stamps(data.touched ?? []), out = { added: 0, updated: 0, clashes: 0, skipped: 0 }
  const device = (await q.one<{ v: string }>("select v from setting where k = 'device'"))?.v, same = !!device && data.setting?.find(r => r.k === 'device')?.v === device
  for (const r of data.setting ?? []) if (!LOCAL.includes(r.k)) await q.run('insert into setting (k, v) values (?, ?) on conflict do nothing', r.k, r.v)
  for (const t of KEPT) {
    const all = (await q.all<{ name: string }>(`pragma table_info(${t})`)).map(c => c.name), look = all.filter(c => !(t === 'file' && c === 'data') && !(t === 'task' && c === 'home'))
    for (const raw of data[t] ?? []) {
      const k = `${t}/${raw.id}`, mine = here.get(k), theirs = there.get(k)?.at ?? Number(raw.updated_at ?? raw.created_at ?? 0), now = await q.one(`select ${look.join(',')} from ${t} where id = ?`, raw.id)
      const write = async (r: Row) => { // names come from our own schema, never from the file
        const use = all.filter(c => c in r); await q.run(`insert into ${t} (${use.join(',')}) values (${use.map(() => '?').join(',')}) on conflict (id) do update set ${use.filter(c => c !== 'id').map(c => `${c} = excluded.${c}`).join(', ')}`, ...use.map(c => r[c] as Val))
        await q.run('update touched set at = ? where t = ? and id = ?', theirs, t, raw.id)
      }
      try {
        if (!now) { if (mine?.gone && mine.at >= theirs) continue; await write(t === 'task' ? { ...raw, home: null, status: raw.status === 'running' ? 'cancelled' : raw.status } : raw); out.added++; continue }
        if (look.every(c => !(c in raw) || raw[c] === now[c])) continue
        const newer = theirs > (mine?.at ?? Number(now.updated_at ?? now.created_at ?? 0)), full = { ...now, ...raw }, r = blend(t, now, full, newer ? full : now)
        if (!same && await keepLoser(q, t, newer ? now : full, newer ? full : now, newer ? mine?.at ?? 0 : theirs)) out.clashes++
        if (look.some(c => r[c] !== now[c])) { await write(t === 'task' ? { ...r, status: r.status === 'running' && newer ? 'cancelled' : r.status } : r); out.updated++ }
      } catch { out.skipped++ } // another row holds its place, or its parent was deleted here
    }
  }
  // Deleted on the other side after it was last changed here. An assistant or a key takes its tasks with it, so those stay.
  for (const [k, s] of there) { const [t, id] = [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)]; if (s.gone && (KEPT as readonly string[]).includes(t) && t !== 'agent' && t !== 'provider' && (here.get(k)?.at ?? 0) < s.at && !here.get(k)?.gone) await q.run(`delete from ${t} where id = ?`, id) }
  return out
}
/** What a copy holds, for a person to see before trusting or using it. */
export const inside = (d: Record<string, Row[]>) => ({ chats: d.chat?.length ?? 0, tasks: d.task?.filter(t => !t.chat_id).length ?? 0, files: d.file?.length ?? 0, spaces: d.space?.length ?? 0, keys: d.provider?.length ?? 0 })
