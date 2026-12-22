import { gcm } from '@noble/ciphers/aes.js'
import { sha256 } from '@noble/hashes/sha2.js'
import type { Db, Q } from './db'
import { ApiError, bytes, hex, NetworkError, text, unhex, type Platform, type Row, type Val, type Wire } from './platform'

/** Two devices of one person, over their own Wi-Fi, with no server between them. Everything after the first 37 bytes is sealed. */
export const PORT = 47831
// Parents before children, so a row never arrives before what it belongs to.
const TABLES = ['setting', 'provider', 'agent', 'tool', 'chat', 'course', 'lesson', 'exam', 'deck', 'card', 'study', 'task', 'run', 'step', 'file', 'memory', 'saved', 'event', 'expense'] as const
type Table = (typeof TABLES)[number]
const SHARED = ['tavily', 'cloudflare', 'image_public', 'goal'], FILE_MAX = 25_000_000, FRAME = 40_000_000, HELLO = 'WKS1'
export type Pairing = { id: string; name: string; key: string; host: string | null; peer: { id: string; name: string }; last: number; skipped: number }
type Mark = { t: Table; id: string; v: number; gone: number; h: string }

const join = (...l: Uint8Array[]) => { const out = new Uint8Array(l.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of l) { out.set(b, at); at += b.length } return out }
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b }
/** Reads exact lengths from a stream that arrives in pieces of any size. */
function reader(w: Wire) {
  let have: Uint8Array[] = [], size = 0
  return async (n: number) => {
    while (size < n) { const b = await w.read(); if (!b.length) throw new NetworkError('الجهاز التاني قفل الاتصال'); have.push(b); size += b.length }
    const all = have.length > 1 ? join(...have) : have[0] ?? new Uint8Array(0); have = [all.subarray(n)]; size -= n
    return all.slice(0, n)
  }
}
type Line = { send: (o: object, blobs?: Uint8Array[]) => Promise<void>; read: () => Promise<{ o: any; blobs: Uint8Array[] }> }
/** A counter as nonce, a fresh key for each connection and a letter for each direction: nothing can be replayed, reordered or turned back. */
function sealed(w: Wire, take: (n: number) => Promise<Uint8Array>, key: Uint8Array, na: Uint8Array, nb: Uint8Array, first: boolean): Line {
  const k = sha256(join(bytes(HELLO), key, na, nb)), nonce = (dir: number, n: number) => { const b = new Uint8Array(12); b[0] = dir; new DataView(b.buffer).setUint32(8, n); return b }
  let out = 0, got = 0
  return {
    async send(o, blobs = []) {
      const head = bytes(JSON.stringify({ o, sizes: blobs.map(b => b.length) })), box = gcm(k, nonce(first ? 1 : 2, out++)).encrypt(join(u32(head.length), head, ...blobs))
      await w.write(join(u32(box.length), box))
    },
    async read() {
      const n = new DataView((await take(4)).buffer).getUint32(0); if (n > FRAME) throw new Error('too long')
      let all: Uint8Array; try { all = gcm(k, nonce(first ? 2 : 1, got++)).decrypt(await take(n)) } catch (e) { if (e instanceof NetworkError) throw e; throw new ApiError(401, 'الكود غلط، أو الجهازين مش مربوطين ببعض') }
      const h = new DataView(all.buffer, all.byteOffset).getUint32(0), { o, sizes } = JSON.parse(text(all.subarray(4, 4 + h))) as { o: unknown; sizes: number[] }
      let at = 4 + h; return { o, blobs: sizes.map(s => all.slice(at, at += s)) }
    },
  }
}

const keyOf = (t: Table) => (t === 'setting' ? 'k' : 'id')
const print = (o: object) => { const s = JSON.stringify(o); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}` }
const colsOf = async (q: Q, t: Table) => (await q.all<{ name: string }>(`pragma table_info(${t})`)).map(c => c.name).filter(c => !(t === 'file' && c === 'data')).sort()
/** A task belongs to the device it was made on, and only that device runs it. */
const outward = (t: Table, r: Row, me: string): Row => (t === 'task' ? { ...r, home: r.home ?? me } : r)

/** Notes what changed here since the last look: new, edited and deleted rows. */
async function scan(q: Q, me: string, now: number): Promise<Map<string, Mark>> {
  const known = new Map((await q.all<Mark>('select t, id, v, gone, h from sync_row')).map(m => [`${m.t}/${m.id}`, m])), first = !known.size, out = new Map<string, Mark>()
  for (const t of TABLES) {
    const cols = await colsOf(q, t)
    for (const r of await q.all(`select ${cols.join(',')} from ${t}${t === 'setting' ? ` where k in (${SHARED.map(k => `'${k}'`).join(',')})` : ''}`)) {
      const id = String(r[keyOf(t)]), k = `${t}/${id}`, h = print(outward(t, r, me)), old = known.get(k)
      if (old && old.h === h && !old.gone) { out.set(k, old); continue }
      const m: Mark = { t, id, h, gone: 0, v: first ? Number(r.updated_at ?? r.created_at ?? r.at ?? 1) : Math.max(now, (old?.v ?? 0) + 1) }
      await q.run('insert into sync_row (t, id, v, gone, h) values (?,?,?,0,?) on conflict (t, id) do update set v = excluded.v, gone = 0, h = excluded.h', t, id, m.v, h); out.set(k, m)
    }
  }
  for (const [k, m] of known) if (!out.has(k)) {
    if (!m.gone) { m.v = Math.max(now, m.v + 1); m.gone = 1; await q.run('update sync_row set v = ?, gone = 1 where t = ? and id = ?', m.v, m.t, m.id) }
    out.set(k, m)
  }
  return out
}

/** Takes the newer of two versions of each row. Something edited here is never lost to a deletion there. */
async function take(db: Db, line: Line, mine: Map<string, Mark>, theirs: Mark[], base: number, me: string, now: number) {
  const want: Mark[] = []
  let skipped = 0, changed = 0
  for (const m of theirs) {
    const own = mine.get(`${m.t}/${m.id}`)
    if (!TABLES.includes(m.t) || (m.t === 'setting' && !SHARED.includes(m.id)) || (own ? own.h === m.h && own.gone === m.gone : m.gone)) continue
    if (own && (own.v > m.v || (own.v === m.v && own.h > m.h))) continue
    if (m.gone && own!.v > base) { await db.run('update sync_row set v = ? where t = ? and id = ?', m.v + 1, m.t, m.id); continue }
    want.push(m)
  }
  want.sort((a, b) => TABLES.indexOf(a.t) - TABLES.indexOf(b.t) || (a.id < b.id ? -1 : 1))
  const cols = new Map<Table, string[]>(); for (const t of TABLES) cols.set(t, await colsOf(db, t))
  const apply = (m: Mark, row: Row | null, blob?: Uint8Array) => db.tx(async q => {
    const key = keyOf(m.t), own = mine.get(`${m.t}/${m.id}`), use = cols.get(m.t)!, now_ = await q.one(`select ${use.join(',')} from ${m.t} where ${key} = ?`, m.id)
    if ((now_ ? print(outward(m.t, now_, me)) : '') !== (own && !own.gone ? own.h : '')) return // changed while we were talking: next time
    if (m.gone) await q.run(`delete from ${m.t} where ${key} = ?`, m.id)
    else {
      const r: Row = { ...row, ...(blob ? { data: blob } : {}) }
      if (m.t === 'task' && r.home === me) r.home = null
      // Marks earned on either device are kept.
      if (m.t === 'lesson' && now_) { r.passed = Math.max(r.passed, now_.passed); r.tries = Math.max(r.tries, now_.tries) }
      const all = [...use, ...(blob ? ['data'] : [])]
      await q.run(`insert into ${m.t} (${all.join(',')}) values (${all.map(() => '?').join(',')}) on conflict (${key}) do update set ${all.filter(c => c !== key).map(c => `${c} = excluded.${c}`).join(', ')}`, ...all.map(c => (r[c] ?? null) as Val))
    }
    await q.run('insert into sync_row (t, id, v, gone, h) values (?,?,?,?,?) on conflict (t, id) do update set v = excluded.v, gone = excluded.gone, h = excluded.h', m.t, m.id, m.v, m.gone, m.h); changed++
  }).catch(() => { skipped++ }) // its parent is gone, or another row holds its place: the rest still arrives
  for (const m of want.filter(x => x.gone).reverse()) await apply(m, null)
  const live = want.filter(x => !x.gone)
  for (let i = 0; i < live.length;) {
    const files = live[i].t === 'file', group = live.slice(i, i + (files ? 1 : 100)).filter(m => files || m.t !== 'file'); i += group.length
    await line.send({ get: group.map(m => [m.t, m.id]) })
    const { o, blobs } = await line.read()
    for (const [n, m] of group.entries()) { const r = o.rows[n] as Row | null; if (r) await apply(m, r, files ? blobs[0] : undefined); else skipped++ }
  }
  await line.send({ end: 1 })
  return { changed, skipped }
}
/** Answers the other side's requests until it has all it wants. */
async function give(q: Q, line: Line, me: string) {
  const cols = new Map<Table, string[]>()
  for (;;) {
    const { o } = await line.read()
    if (o.end) return
    const rows: (Row | null)[] = [], blobs: Uint8Array[] = []
    for (const [t, id] of (o.get as [Table, string][]).slice(0, 100)) {
      if (!TABLES.includes(t) || (t === 'setting' && !SHARED.includes(id))) { rows.push(null); continue }
      if (!cols.has(t)) cols.set(t, await colsOf(q, t))
      const big = t === 'file' && ((await q.one<{ size: number }>('select size from file where id = ?', id))?.size ?? 0) > FILE_MAX, r = big ? undefined : await q.one(`select ${cols.get(t)!.join(',')}${t === 'file' ? ', data' : ''} from ${t} where ${keyOf(t)} = ?`, id)
      if (r && t === 'file') { blobs.push(r.data); delete r.data }
      rows.push(r ? outward(t, r, me) : null)
    }
    await line.send({ rows }, blobs)
  }
}

export type Me = { id: string; name: string }
const version = async (q: Q) => (await q.one<{ user_version: number }>('pragma user_version'))!.user_version
const hello = async (w: Wire, na: Uint8Array, pair: boolean) => w.write(join(bytes(HELLO), Uint8Array.of(pair ? 0 : 1), na, new Uint8Array(16)))
const same = (mine: number, theirs: number) => { if (mine !== theirs) throw new ApiError(409, 'نسخة وكيلي مختلفة على الجهازين. حدّث الاتنين لنفس النسخة.') }

/** The device that dials. With a code it introduces itself for the first time. */
export async function dial(p: Platform, db: Db, w: Wire, me: Me, how: { code: string } | { pairing: Pairing }): Promise<{ key: string; peer: Me } | { changed: number; skipped: number }> {
  const need = reader(w), na = p.random(16); await hello(w, na, 'code' in how)
  const nb = await need(16), salt = await need(16)
  if ('code' in how) {
    const line = sealed(w, need, await p.argon2(how.code, salt), na, nb, true); await line.send({ me, version: await version(db) })
    const { o } = await line.read(); if (o.error) throw new ApiError(409, o.error)
    return { key: o.key, peer: o.me }
  }
  const line = sealed(w, need, unhex(how.pairing.key), na, nb, true)
  return exchange(db, line, me, how.pairing, true)
}
async function exchange(db: Db, line: Line, me: Me, pairing: Pairing, first: boolean) {
  const now = Date.now(), mine = await db.tx(q => scan(q, me.id, now)), list = { version: await version(db), marks: [...mine.values()].map(m => [m.t, m.id, m.v, m.gone, m.h]) }
  if (first) await line.send(list)
  const { o } = await line.read(), theirs = (o.marks as [Table, string, number, number, string][]).map(([t, id, v, gone, h]): Mark => ({ t, id, v, gone, h }))
  if (!first) await line.send(list)
  same(list.version, o.version)
  let r: { changed: number; skipped: number }
  if (first) { r = await take(db, line, mine, theirs, pairing.last, me.id, now); await give(db, line, me.id) } else { await give(db, line, me.id); r = await take(db, line, mine, theirs, pairing.last, me.id, now) }
  // The last word, so neither side calls a broken talk complete.
  if (first) { await line.send({ ok: 1 }); await line.read() } else { await line.read(); await line.send({ ok: 1 }) }
  return r
}
/** The device that waits. `code` is set only while its screen shows one. */
export async function welcome(p: Platform, db: Db, w: Wire, me: Me, pairing: Pairing | null, open: { key: Uint8Array; salt: Uint8Array } | null): Promise<{ key: string; peer: Me } | { changed: number; skipped: number }> {
  const need = reader(w), head = await need(37), pair = head[4] === 0, na = head.slice(5, 21), nb = p.random(16)
  if (text(head.slice(0, 4)) !== HELLO || (pair ? !open : !pairing)) throw new ApiError(400, 'refused')
  await w.write(join(nb, pair ? open!.salt : new Uint8Array(16)))
  if (!pair) return exchange(db, sealed(w, need, unhex(pairing!.key), na, nb, false), me, pairing!, false)
  const line = sealed(w, need, open!.key, na, nb, false), { o } = await line.read(), v = await version(db)
  if (o.version !== v) { const error = 'نسخة وكيلي مختلفة على الجهازين. حدّث الاتنين لنفس النسخة.'; await line.send({ error }); throw new ApiError(409, error) }
  const key = hex(p.random(32)); await line.send({ me, key })
  return { key, peer: { id: String(o.me.id).slice(0, 40), name: String(o.me.name).slice(0, 60) } }
}
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
/** Ten letters without look-alikes: about 49 bits, behind Argon2, for ten minutes and five tries. */
export const newCode = (p: Platform) => { let s = ''; while (s.length < 10) for (const b of p.random(16)) if (b < 248 && s.length < 10) s += LETTERS[b % 31]; return s }
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** The device may have a new address on the same Wi-Fi, so its neighbours are asked too. */
export async function find(lan: NonNullable<Platform['lan']>, last: string | null) {
  if (last) { const w = await lan.connect(last, PORT, 2500).catch(() => null); if (w) return { w, host: last } }
  const list = lan.addresses().slice(0, 3).flatMap(a => { const net = a.split('.').slice(0, 3).join('.'); return Array.from({ length: 254 }, (_, i) => `${net}.${i + 1}`).filter(h => h !== a && h !== last) })
  let hit: { w: Wire; host: string } | null = null
  await Promise.all(Array.from({ length: 40 }, async () => { for (let h; !hit && (h = list.shift());) { const w = await lan.connect(h, PORT, 700).catch(() => null); if (w) { if (hit) await w.close(); else hit = { w, host: h } } } }))
  return hit as { w: Wire; host: string } | null
}
