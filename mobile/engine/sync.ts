import { gcm } from '@noble/ciphers/aes.js'
import { sha256 } from '@noble/hashes/sha2.js'
import type { Db, Q } from './db'
import { blend, keepLoser, oneConcept } from './merge'
import { ApiError, bytes, hex, NetworkError, text, unhex, type Platform, type Row, type Val, type Wire } from './platform'

/** Two devices of one person, over their own Wi-Fi, with no server between them. Everything after the first 37 bytes is sealed. */
export const PORT = 47831
// Parents before children, so a row never arrives before what it belongs to.
const TABLES = ['setting', 'provider', 'agent', 'tool', 'space', 'chat', 'course', 'lesson', 'exam', 'deck', 'card', 'study', 'learner', 'concept', 'attempt', 'task', 'run', 'step', 'revision', 'file', 'memory', 'rule', 'memory_log', 'clash', 'saved', 'event', 'expense', 'bill', 'post'] as const
type Table = (typeof TABLES)[number]
const SHARED = ['tavily', 'cloudflare', 'notion', 'drive', 'weekly', 'image_public', 'goal', 'brand', 'learn_off', 'plan_off', 'second_off'], FILE_MAX = 25_000_000, FRAME = 40_000_000, HELLO = 'WKS1'
export type Me = { id: string; name: string }
export type Pairing = { key: string; dials: boolean; host: string | null; peer: Me; last: number; skipped: number }
/** `v` grows with every change. `s` is the version both devices last agreed on. */
type Mark = { t: Table; id: string; v: number; s?: number | null; gone: number; h: string }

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
  const known = new Map((await q.all<Mark>('select t, id, v, s, gone, h from sync_row')).map(m => [`${m.t}/${m.id}`, m])), first = !known.size, out = new Map<string, Mark>()
  const touched = new Map((await q.all<{ t: string; id: string; at: number }>('select t, id, at from touched')).map(m => [`${m.t}/${m.id}`, m.at]))
  /** The moment it was really changed, not the moment the devices met, so the later edit wins. */
  const when = (k: string, over: number) => Math.max(Math.min(touched.get(k) ?? now, now), over)
  for (const t of TABLES) {
    const cols = await colsOf(q, t)
    for (const r of await q.all(`select ${cols.join(',')} from ${t}${t === 'setting' ? ` where k in (${SHARED.map(k => `'${k}'`).join(',')})` : ''}`)) {
      const id = String(r[keyOf(t)]), k = `${t}/${id}`, h = print(outward(t, r, me)), old = known.get(k)
      if (old && old.h === h && !old.gone) { out.set(k, old); continue }
      const m: Mark = { t, id, h, gone: 0, v: first ? Number(touched.get(k) ?? r.updated_at ?? r.created_at ?? 1) : when(k, (old?.v ?? 0) + 1) }
      await q.run('insert into sync_row (t, id, v, gone, h) values (?,?,?,0,?) on conflict (t, id) do update set v = excluded.v, gone = 0, h = excluded.h', t, id, m.v, h); out.set(k, m)
    }
  }
  for (const [k, m] of known) if (!out.has(k)) {
    if (!m.gone) { m.v = when(k, m.v + 1); m.gone = 1; await q.run('update sync_row set v = ?, gone = 1 where t = ? and id = ?', m.v, m.t, m.id) }
    out.set(k, m)
  }
  return out
}

/** Takes the newer of two versions of each row. Something edited here is never lost to a deletion there. */
async function take(db: Db, line: Line, mine: Map<string, Mark>, theirs: Mark[], me: string) {
  const want: Mark[] = []
  let skipped = 0, changed = 0
  /** Both changed it since they last agreed. */
  const both = (own: Mark | undefined, m: Mark) => !!own && !own.gone && !m.gone && own.h !== m.h && own.v !== own.s && m.v !== own.s
  for (const m of theirs) {
    const own = mine.get(`${m.t}/${m.id}`)
    if (!TABLES.includes(m.t) || (m.t === 'setting' && !SHARED.includes(m.id)) || (!own && m.gone)) continue
    if (own && own.gone === m.gone && (m.gone || own.h === m.h)) { if (m.v > own.v) await db.run('update sync_row set v = ? where t = ? and id = ?', m.v, m.t, m.id); continue }
    if (own && !(m.t === 'concept' && both(own, m)) && (own.v > m.v || (own.v === m.v && own.h > m.h))) continue
    if (m.gone && own!.v !== own!.s) { await db.run('update sync_row set v = ? where t = ? and id = ?', m.v + 1, m.t, m.id); continue }
    want.push(m)
  }
  want.sort((a, b) => TABLES.indexOf(a.t) - TABLES.indexOf(b.t) || (a.id < b.id ? -1 : 1))
  const cols = new Map<Table, string[]>(); for (const t of TABLES) cols.set(t, await colsOf(db, t))
  const apply = (m: Mark, row: Row | null, blob?: Uint8Array) => db.tx(async q => {
    const key = keyOf(m.t), own = mine.get(`${m.t}/${m.id}`), use = cols.get(m.t)!, now_ = await q.one(`select ${use.join(',')} from ${m.t} where ${key} = ?`, m.id)
    if ((now_ ? print(outward(m.t, now_, me)) : '') !== (own && !own.gone ? own.h : '')) return // changed while we were talking: next time
    if (m.gone) await q.run(`delete from ${m.t} where ${key} = ?`, m.id)
    else {
      let r: Row = { ...row, ...(blob ? { data: blob } : {}) }
      if (m.t === 'task' && r.home === me) r.home = null
      if (now_) { r = blend(m.t, now_, r, r); if (both(own, m)) await keepLoser(q, m.t, now_, r, own!.v) }
      const all = [...use, ...(blob ? ['data'] : [])]
      await q.run(`insert into ${m.t} (${all.join(',')}) values (${all.map(() => '?').join(',')}) on conflict (${key}) do update set ${all.filter(c => c !== key).map(c => `${c} = excluded.${c}`).join(', ')}`, ...all.map(c => (r[c] ?? null) as Val))
    }
    await q.run('insert into sync_row (t, id, v, gone, h) values (?,?,?,?,?) on conflict (t, id) do update set v = excluded.v, gone = excluded.gone, h = excluded.h', m.t, m.id, Math.max(m.v, own?.v ?? 0), m.gone, m.h); changed++
    if (m.t !== 'setting') await q.run('insert into touched (t, id, at, gone) values (?,?,?,?) on conflict (t, id) do update set at = excluded.at, gone = excluded.gone', m.t, m.id, m.v, m.gone) // the time of the edit, not of its arrival
  }).catch(() => { skipped++ }) // its parent is gone, or another row holds its place: the rest still arrives
  for (const m of want.filter(x => x.gone).reverse()) await apply(m, null)
  const live = want.filter(x => !x.gone)
  for (let i = 0; i < live.length;) {
    const files = live[i].t === 'file', end = live.findIndex((m, n) => n > i && (files || m.t === 'file' || n >= i + 100)), group = live.slice(i, end < 0 ? undefined : end); i += group.length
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

const version = async (q: Q) => (await q.one<{ user_version: number }>('pragma user_version'))!.user_version
const hello = async (w: Wire, na: Uint8Array, pair: boolean) => w.write(join(bytes(HELLO), Uint8Array.of(pair ? 0 : 1), na, new Uint8Array(16)))
const same = (mine: number, theirs: number) => { if (mine !== theirs) throw new ApiError(409, 'نسخة وكيلي مختلفة على الجهازين. حدّث الاتنين لنفس النسخة.') }

/** The device that dials. With a code it introduces itself for the first time. */
export async function dial(p: Platform, db: Db, w: Wire, me: Me, how: { code: string } | { pairing: Pairing }): Promise<{ key: string; peer: Me } | Moved> {
  const need = reader(w), na = p.random(16); await hello(w, na, 'code' in how)
  const nb = await need(16), salt = await need(16)
  if ('code' in how) {
    const line = sealed(w, need, await p.argon2(how.code, salt), na, nb, true); await line.send({ me, version: await version(db) })
    const { o } = await line.read(); if (o.error) throw new ApiError(409, o.error)
    return { key: o.key, peer: o.me }
  }
  const line = sealed(w, need, unhex(how.pairing.key), na, nb, true)
  return exchange(db, line, me, true)
}
type Moved = { changed: number; skipped: number }
async function exchange(db: Db, line: Line, me: Me, first: boolean, heard?: any): Promise<Moved> {
  const now = Date.now(), mine = await db.tx(q => scan(q, me.id, now)), list = { version: await version(db), marks: [...mine.values()].map(m => [m.t, m.id, m.v, m.gone, m.h]) }
  if (first) await line.send(list)
  const o = heard ?? (await line.read()).o, theirs = (o.marks as [Table, string, number, number, string][]).map(([t, id, v, gone, h]): Mark => ({ t, id, v, gone, h }))
  if (!first) await line.send(list)
  same(list.version, o.version)
  let r: Moved
  if (first) { r = await take(db, line, mine, theirs, me.id); await give(db, line, me.id) } else { await give(db, line, me.id); r = await take(db, line, mine, theirs, me.id) }
  // The last word, so neither side calls a broken talk complete.
  if (first) { await line.send({ ok: 1 }); await line.read() } else { await line.read(); await line.send({ ok: 1 }) }
  await db.run('update sync_row set s = v'); await db.tx(tidy)
  return r
}
/** Both devices start with an assistant of their own, and often the same keys. The older of each pair stays, on both sides alike. */
export async function tidy(q: Q) {
  await oneConcept(q)
  for (const { id, twin } of await q.all<{ id: string; twin: string }>('select a.id, min(b.id) as twin from agent a join agent b on b.name = a.name and b.instructions = a.instructions and b.id < a.id group by a.id')) {
    for (const t of ['task', 'memory']) await q.run(`update ${t} set agent_id = ? where agent_id = ?`, twin, id)
    await q.run('delete from agent where id = ?', id)
  }
  for (const { id, twin } of await q.all<{ id: string; twin: string }>('select a.id, min(b.id) as twin from provider a join provider b on b.base_url = a.base_url and b.api_key = a.api_key and b.id < a.id group by a.id')) {
    await q.run('update agent set provider_id = ? where provider_id = ?', twin, id); await q.run('delete from provider where id = ?', id)
  }
}
/** The device that waits. `code` is set only while its screen shows one. */
export async function welcome(p: Platform, db: Db, w: Wire, me: Me, pairing: Pairing | null, open: { key: Uint8Array; salt: Uint8Array; tries: number } | null, alone: <T>(fn: () => Promise<T>) => Promise<T>): Promise<{ key: string; peer: Me } | Moved> {
  const need = reader(w), head = await need(37), pair = head[4] === 0, na = head.slice(5, 21), nb = p.random(16)
  if (text(head.slice(0, 4)) !== HELLO || (pair ? !open : !pairing)) throw new ApiError(400, 'refused')
  if (pair) open!.tries++ // counted before the answer, so guesses sent side by side are counted too
  await w.write(join(nb, pair ? open!.salt : new Uint8Array(16)))
  if (!pair) { const line = sealed(w, need, unhex(pairing!.key), na, nb, false), { o } = await line.read(); return alone(() => exchange(db, line, me, false, o)) } // a stranger never gets past this read, so never holds up anything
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
export async function find(lan: NonNullable<Platform['lan']>, last: string | null, around: boolean) {
  if (last) { const w = await lan.connect(last, PORT, 2500).catch(() => null); if (w) return { w, host: last } }
  if (!around) return null
  const list = lan.addresses().slice(0, 3).flatMap(a => { const net = a.split('.').slice(0, 3).join('.'); return Array.from({ length: 254 }, (_, i) => `${net}.${i + 1}`).filter(h => h !== a && h !== last) })
  let hit: { w: Wire; host: string } | null = null
  await Promise.all(Array.from({ length: 40 }, async () => { for (let h; !hit && (h = list.shift());) { const w = await lan.connect(h, PORT, 700).catch(() => null); if (w) { if (hit) await w.close(); else hit = { w, host: h } } } }))
  return hit as { w: Wire; host: string } | null
}

const PAIR = 10 * 60_000, EVERY = 120_000
/** Everything one open account needs to keep in step with its other device. */
export function syncer(p: Platform, db: Db, uid: () => string, note: (action: string, detail?: string) => Promise<unknown>) {
  const lan = p.lan
  let open: { code: string; key: Uint8Array; salt: Uint8Array; until: number; tries: number } | null = null
  let server: { close(): void } | null = null, busy: Promise<unknown> | null = null, live = true, tried = 0, scanned = 0, trouble = ''
  const get = async (k: string) => (await db.one<{ v: string }>('select v from setting where k = ?', k))?.v ?? null
  const put = (k: string, v: string) => db.run('insert into setting (k, v) values (?, ?) on conflict (k) do update set v = excluded.v', k, v)
  const pairing = async (): Promise<Pairing | null> => JSON.parse(await get('sync') ?? 'null')
  async function self(): Promise<Me> { let id = await get('device'); if (!id) { id = uid(); await put('device', id) } return { id, name: lan!.name } }
  const timed = <T>(w: Wire, fn: () => Promise<T>) => { const t = setTimeout(() => void w.close(), 10 * 60_000); return fn().finally(() => { clearTimeout(t); void w.close() }) }
  /** One talk at a time, so two never touch the same rows. */
  const alone = async <T>(fn: () => Promise<T>) => { while (busy) await busy.catch(() => {}); const r = fn(); busy = r; return r.finally(() => { if (busy === r) busy = null }) }
  async function linked(r: { key: string; peer: Me }, dials: boolean, host: string | null) {
    await db.tx(async q => { await q.run('delete from sync_row'); await q.run("insert into setting (k, v) values ('sync', ?) on conflict (k) do update set v = excluded.v", JSON.stringify({ key: r.key, peer: r.peer, dials, host, last: 0, skipped: 0 } satisfies Pairing)) })
    await note('sync_linked', r.peer.name)
  }
  async function done(r: Moved, host?: string) { trouble = ''; const now = await pairing(); if (now) await put('sync', JSON.stringify({ ...now, host: host ?? now.host, last: Date.now(), skipped: r.skipped } satisfies Pairing)) }
  async function serve() {
    if (server || !lan) return
    const l = server = await lan.listen(PORT); let guests = 0
    void (async () => { while (live && server === l) {
      let w: Wire; try { w = await l.accept() } catch { if (server === l) server = null; return }
      if (guests >= 4) { void w.close(); continue }
      guests++
      void timed(w, async () => {
        const at = open && open.until > Date.now() && open.tries < 5 ? open : null, pair = await pairing(), me = await self()
        const r = await welcome(p, db, w, me, pair && !pair.dials ? pair : null, at, alone)
        if ('key' in r) { open = null; await linked(r, false, null) } else await done(r)
      }).catch(e => { if (e instanceof ApiError && e.status !== 400) trouble = e.message }).finally(() => { guests-- })
    } })()
  }
  async function now() {
    const pair = await pairing(); if (!lan || !pair) throw new ApiError(409, 'اربط الجهاز التاني الأول')
    if (!pair.dials) throw new ApiError(409, `المزامنة بتبدأ من ${pair.peer.name}. افتح وكيلي هناك واضغط زامن دلوقتي.`)
    const at = await find(lan, pair.host, Date.now() - scanned > 5 * 60_000 && !!(scanned = Date.now())); if (!at) throw new ApiError(409, `${pair.peer.name} مش باين. افتح وكيلي عليه، وخلي الجهازين على نفس الواي فاي.`)
    const r = await timed(at.w, () => alone(() => self().then(me => dial(p, db, at.w, me, { pairing: pair })))) as Moved
    await done(r, at.host); return r
  }
  return {
    async tick() {
      if (!lan) return
      const pair = await pairing()
      if (open && open.until < Date.now()) open = null
      if (!pair?.dials && (pair || open)) await serve(); else if (server) { server.close(); server = null }
      if (!pair?.dials || Date.now() - tried < EVERY) return
      tried = Date.now(); await now().catch(e => { trouble = e instanceof ApiError ? e.message : 'المزامنة اتقطعت، وهتكمل لوحدها' })
    },
    async state() { const pair = await pairing(); return { can: !!lan, name: lan?.name ?? '', addresses: lan?.addresses() ?? [], code: open && open.until > Date.now() && open.tries < 5 ? { code: open.code, until: open.until } : null, peer: pair?.peer.name ?? null, dials: !!pair?.dials, last: pair?.last ?? 0, skipped: pair?.skipped ?? 0, busy: !!busy, trouble } },
    async offer() {
      if (!lan) throw new ApiError(409, 'المزامنة مش متاحة على الجهاز ده')
      if (await pairing()) throw new ApiError(409, 'الجهاز ده مربوط بالفعل. فك الربط الأول.')
      const code = newCode(p), salt = p.random(16); open = { code, salt, key: await p.argon2(code, salt), until: Date.now() + PAIR, tries: 0 }
      await serve().catch(() => { open = null; throw new ApiError(409, 'مقدرتش أفتح المزامنة على الجهاز ده. اقفل وكيلي وافتحه تاني.') })
    },
    async join(code: string, host: string | null) {
      if (!lan) throw new ApiError(409, 'المزامنة مش متاحة على الجهاز ده')
      if (await pairing()) throw new ApiError(409, 'الجهاز ده مربوط بالفعل. فك الربط الأول.')
      const at = await find(lan, host, !host); if (!at) throw new ApiError(409, 'مش لاقي الجهاز التاني. خلي الجهازين على نفس الواي فاي وسيب شاشة الكود مفتوحة عليه.')
      const r = await timed(at.w, async () => dial(p, db, at.w, await self(), { code })).catch(e => { throw e instanceof ApiError && e.status === 409 ? e : new ApiError(401, 'الكود غلط أو مدته خلصت. اطلب كود جديد من الجهاز التاني.') }) as { key: string; peer: Me }
      await linked(r, true, at.host); tried = 0
    },
    async now() { try { return await now() } catch (e) { if (e instanceof ApiError) throw e; throw new ApiError(409, 'المزامنة اتقطعت في النص. اللي اتنقل محفوظ، اضغط تاني وهتكمل.') } },
    async leave() { const pair = await pairing(); await db.tx(async q => { await q.run("delete from setting where k = 'sync'"); await q.run('delete from sync_row') }); open = null; if (server) { server.close(); server = null } trouble = ''; if (pair) await note('sync_unlinked', pair.peer.name) },
    close() { live = false; open = null; server?.close(); server = null },
  }
}
