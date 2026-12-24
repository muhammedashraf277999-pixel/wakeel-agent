import type { Db } from './db'
import { b64, headers, imap, latin, quote, unb64, words, type Account, type Imap } from './mail'
import { ApiError, bytes, type Platform } from './platform'
import { hashOf } from './store'

// Moving mail to the trash and sorting it under labels. Both are worked out first, shown with their counts and a sample,
// and then done to exactly the messages that were shown.
const CAP = 20_000, STEP = 400, /** Changes go in small parts: the phone gives up on an answer after 30 seconds. */ PART = 100, KEEP = 5
export type Folder = { name: string; rule: string }
type Item = [uid: number, msgid: string, inbox: 0 | 1]
type Plan = { user: string; box: string; valid: string; at: number; items?: Item[]; folders?: { name: string; uids: number[] }[] }
type Done = { id: string; title: string; at: number; user: string; items?: Item[]; box?: string; valid?: string; folders?: { name: string; uids: number[]; made: boolean }[] }
type Ctx = { p: Platform; db: Db; uid: () => string; tick?: (label: string, done: number, total: number) => void }

/** Folder names travel in the "modified UTF-7" of IMAP. */
export const packName = (s: string) => s.replace(/&|[^\x20-\x7e]+/g, m => (m === '&' ? '&-' : `&${b64(Uint8Array.from([...Array(m.length * 2).keys()], i => (i % 2 ? m.charCodeAt(i >> 1) & 255 : m.charCodeAt(i >> 1) >> 8))).replace(/=+$/, '').replace(/\//g, ',')}-`))
export const openName = (s: string) => s.replace(/&([^-]*)-/g, (_, x) => { if (!x) return '&'; const b = unb64(x.replace(/,/g, '/')); let o = ''; for (let i = 0; i + 1 < b.length; i += 2) o += String.fromCharCode(b[i] << 8 | b[i + 1]); return o })
export const cleanName = (s: string) => s.replace(/[\p{Cc}\p{Cf}"\\/*%^]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
const RESERVED = /^(inbox|sent|drafts?|trash|spam|starred|important|chats?|all mail|\[gmail\].*)$/i
/** 1,2,3,7 becomes 1:3,7 */
export function spans(ids: number[]) {
  const s = [...ids].sort((a, b) => a - b), out: string[] = []
  for (let i = 0; i < s.length;) { let j = i; while (s[j + 1] === s[j] + 1) j++; out.push(i === j ? `${s[i]}` : `${s[i]}:${s[j]}`); i = j + 1 }
  return out.join(',')
}
const parts = <T>(l: T[], n = STEP) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

type Box = { flags: string; raw: string; name: string }
const boxes = async (cmd: Imap): Promise<Box[]> => (await cmd('LIST "" "*"')).flatMap(r => { const m = r.line.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+)$/i); return m && !/\\Noselect/i.test(m[1]) ? [{ flags: m[1], raw: m[2], name: openName(m[2].replace(/^"|"$/g, '').replace(/\\(.)/g, '$1')) }] : [] })
const marked = (l: Box[], mark: string) => l.find(b => b.flags.toLowerCase().split(' ').includes(mark))?.raw
const mine = (l: Box[]) => l.filter(b => !/\\(all|trash|junk|sent|drafts|flagged|important)/i.test(b.flags) && !/^inbox$/i.test(b.name) && !/^\[(gmail|google mail)\]/i.test(b.name))
/** Everything the person received. Someone who hides "All Mail" from IMAP gets the inbox. */
const whole = (l: Box[]) => marked(l, '\\all') ?? 'INBOX'
const open = async (cmd: Imap, box: string, write = false) => { const r = await cmd(`${write ? 'SELECT' : 'EXAMINE'} ${box}`); return { valid: r.map(x => x.line.match(/UIDVALIDITY (\d+)/i)?.[1]).find(Boolean) ?? '', count: +(r.map(x => x.line.match(/^\* (\d+) EXISTS/i)?.[1]).find(Boolean) ?? 0) } }
const numbers = (r: { line: string }[]) => r.filter(x => /^\* SEARCH/i.test(x.line)).flatMap(x => (x.line.match(/\d+/g) ?? []).map(Number))
const OWN = '-in:sent -in:drafts -in:chats'
const find = async (cmd: Imap, rule: string) => numbers(await cmd('UID SEARCH CHARSET UTF-8 X-GM-RAW ', bytes(rule))).sort((a, b) => b - a)
const short = (s: string | undefined, n: number) => { const x = words(s ?? '').replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim(); return x.length > n ? `${x.slice(0, n)}…` : x }
/** Name and address, each kept in its own direction. The address is always shown, since anyone can write any name. */
const sender = (from = '') => { const w = words(from), at = w.match(/[^\s<>"]+@[^\s<>"]+/)?.[0] ?? '', name = short(w.replace(/<[^>]*>/, '').replace(/"/g, ''), 30); return [...new Set([name, short(at, 50)])].filter(Boolean).map(s => `\u2068${s}\u2069`).join(' · ') }
const heads = async (cmd: Imap, uids: number[]) => uids.length ? (await cmd(`UID FETCH ${spans(uids)} (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`)).filter(r => r.data.length).map(r => headers(latin(r.data[0]))) : []
/** A few from the whole range, not only the newest. */
const spread = (l: number[], n: number) => l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(i * (l.length - 1) / (n - 1))])
const sample = async (cmd: Imap, uids: number[], n: number) => (await heads(cmd, spread(uids, n))).map(h => `• ${sender(h.from)}: ${short(h.subject, 70) || '(من غير عنوان)'}${h.date && !Number.isNaN(Date.parse(h.date)) ? ` (${new Date(h.date).toISOString().slice(0, 10)})` : ''}`).join('\n')

const load = async <T>(db: Pick<Db, 'one'>, k: string): Promise<T | null> => { const r = await db.one<{ v: string }>('select v from setting where k = ?', k); return r ? JSON.parse(r.v) as T : null }
const store = (db: Pick<Db, 'run'>, k: string, v: unknown) => db.run('insert into setting (k, v) values (?, ?) on conflict (k) do update set v = excluded.v', k, JSON.stringify(v))
const keyOf = (kind: string, a: object) => `mail_plan:${hashOf([kind, a]).slice(0, 32)}`
/** The old plan goes first: if Gmail cannot be read now, nothing is left that could be carried out without a yes. */
async function planning(x: Ctx, key: string, make: () => Promise<Plan>) {
  await finish(x, key); await x.db.run("delete from setting where k like 'mail_plan:%' and json_extract(v, '$.at') < ?", Date.now() - 3 * 86_400_000)
  const p = await make(); await store(x.db, key, p); return p
}
const planned = async (x: Ctx, key: string, a: Account) => { const p = await load<Plan>(x.db, key); if (!p || p.user !== a.user) throw new Error('مفيش قايمة موافق عليها: يا إما اتنفذت قبل كده، يا إما Gmail ما ردش، وما اتعملش أي تغيير دلوقتي. نادي الأداة تاني علشان تتعرض على صاحبك ويوافق عليها.'); return p }
const same = (now: string, then: string) => { if (now !== then) throw new Error('Gmail غيّر ترقيم الرسايل من وقت الموافقة، فما اتعملش أي تغيير. اطلبها تاني.') }
const remember = async (x: Ctx, d: Done) => store(x.db, 'mail_undo', [d, ...(await load<Done[]>(x.db, 'mail_undo') ?? []).filter(z => z.id !== d.id)].slice(0, KEEP))
const audit = (x: Ctx, action: string, detail: string) => x.db.run('insert into audit (id, action, detail, at) values (?,?,?,?)', x.uid(), action, detail, Date.now())

/** What is in the mailbox, for proposing folders. */
export const overview = (x: Ctx, a: Account) => imap(x.p, a, async cmd => {
  const l = await boxes(cmd), box = whole(l); await open(cmd, box)
  const all = await find(cmd, OWN), look = all.slice(0, 5000), from = new Map<string, { name: string; n: number; subject: string }>()
  for (const [i, part] of parts(look).entries()) {
    for (const h of await heads(cmd, part)) { const w = words(h.from ?? ''), k = (w.match(/[^\s<>"]+@[^\s<>"]+/)?.[0] ?? w).toLowerCase(), was = from.get(k); if (was) was.n++; else from.set(k, { name: short(w.replace(/<[^>]*>/, ''), 40), n: 1, subject: short(h.subject, 60) }) }
    x.tick?.('بيقرا مين اللي بيبعتلك', Math.min((i + 1) * STEP, look.length), look.length)
  }
  const kinds: string[] = []
  for (const [k, name] of [['promotions', 'إعلانات'], ['social', 'سوشيال'], ['updates', 'تحديثات'], ['forums', 'منتديات']]) kinds.push(`category:${k} (${name}): ${(await find(cmd, `category:${k} ${OWN}`)).length}`)
  const top = [...from].sort((p, q) => q[1].n - p[1].n)
  return [`كل الإيميلات: ${all.length}${all.length > look.length ? ` (المرسلين من أحدث ${look.length})` : ''}${box === 'INBOX' ? '. ده صندوق الوارد بس، لأن "كل البريد" مخفي من إعدادات IMAP في Gmail' : ''}`, `الفولدرات الموجودة: ${mine(l).map(b => b.name).slice(0, 100).join('، ') || 'مفيش'}`, `تقسيم Gmail:\n${kinds.join('\n')}`,
    `أكتر المرسلين (${Math.min(top.length, 120)} من ${top.length}):\n${top.slice(0, 120).map(([k, v]) => `${v.n} | ${k} | ${v.name} | ${v.subject}`).join('\n')}`].join('\n\n')
})

export type Which = { query?: string; ids?: number[] }
export async function askTrash(x: Ctx, a: Account, w: Which) {
  let text = ''
  const plan = await planning(x, keyOf('trash', w), () => imap(x.p, a, async cmd => {
    const box = w.ids ? 'INBOX' : whole(await boxes(cmd)), { valid } = await open(cmd, box)
    const found = w.ids ? numbers(await cmd(`UID SEARCH UID ${spans(w.ids)}`)) : await find(cmd, /\bin:(sent|drafts?|chats?|anywhere)\b/i.test(w.query!) ? w.query! : `(${w.query}) ${OWN}`), uids = found.slice(0, CAP), items: Item[] = []
    for (const part of parts(uids)) for (const r of await cmd(`UID FETCH ${spans(part)} (UID X-GM-MSGID X-GM-LABELS)`)) { const u = r.line.match(/\bUID (\d+)/)?.[1], id = r.line.match(/X-GM-MSGID (\d+)/)?.[1]; if (u && id) items.push([+u, id, box === 'INBOX' || /\\Inbox/i.test(r.line) ? 1 : 0]) }
    text = `نقل ${items.length} إيميل لسلة مهملات Gmail${found.length > CAP ? ` (أحدث ${CAP} من ${found.length})` : ''}. مش حذف نهائي: تقدر ترجعهم خلال 30 يوم.\nعينة منهم:\n${await sample(cmd, items.map(i => i[0]).sort((p, q) => q - p), 8)}`
    return { user: a.user, box, valid, at: Date.now(), items }
  }))
  return plan.items!.length ? text : false
}
export async function trash(x: Ctx, a: Account, w: Which) {
  const key = keyOf('trash', w), plan = await planned(x, key, a), items = plan.items!
  if (!items.length) { await x.db.run('delete from setting where k = ?', key); return 'مفيش إيميلات مطابقة، وما اتنقلش حاجة' }
  await imap(x.p, a, async cmd => {
    const bin = marked(await boxes(cmd), '\\trash'); if (!bin) throw new Error('سلة المهملات مخفية من IMAP. من إعدادات Gmail على الكمبيوتر: التصنيفات، وقدام "سلة المهملات" علّم "إظهار في IMAP"')
    same((await open(cmd, plan.box, true)).valid, plan.valid)
    await remember(x, { id: key, title: `نقل ${items.length} إيميل لسلة المهملات`, at: Date.now(), user: a.user, items })
    for (const [i, part] of parts(items, PART).entries()) { await cmd(`UID MOVE ${spans(part.map(z => z[0]))} ${bin}`); x.tick?.('بينقل لسلة المهملات', Math.min((i + 1) * PART, items.length), items.length) }
  })
  await finish(x, key); await audit(x, 'mail_trashed', String(items.length))
  return `اتنقل ${items.length} إيميل لسلة المهملات. يرجعوا بزرار التراجع في صفحة Gmail في البرنامج، أو قول لي أرجعهم.`
}
/** The plan is spent, and its undo gets a name of its own, so the same request later does not replace it. */
async function finish(x: Ctx, key: string) {
  await x.db.run('delete from setting where k = ?', key)
  await store(x.db, 'mail_undo', (await load<Done[]>(x.db, 'mail_undo') ?? []).map(d => (d.id === key ? { ...d, id: x.uid() } : d)))
}

export const readFolders = (v: unknown): Folder[] => {
  if (!Array.isArray(v) || !v.length || v.length > 15) throw new Error('folders لازم تكون من 1 لـ 15 فولدر')
  const l = v.map(f => ({ name: cleanName(String(f?.name ?? '')), rule: String(f?.rule ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 1000) }))
  for (const f of l) { if (!f.name || RESERVED.test(f.name)) throw new Error(`اسم الفولدر "${f.name}" مش متاح`); if (!f.rule) throw new Error(`الفولدر "${f.name}" محتاج rule`) }
  if (new Set(l.map(f => f.name.toLowerCase())).size < l.length) throw new Error('فيه فولدرين بنفس الاسم')
  return l
}
export async function askSort(x: Ctx, a: Account, folders: Folder[]) {
  let text = ''
  const plan = await planning(x, keyOf('sort', folders), () => imap(x.p, a, async cmd => {
    const box = whole(await boxes(cmd)), { valid } = await open(cmd, box), taken = new Set<number>(), out: { name: string; uids: number[] }[] = [], lines: string[] = []
    // The first folder that fits a message gets it; "*" is what no folder and no older label of theirs has.
    for (const f of [...folders].sort((p, q) => +(p.rule === '*') - +(q.rule === '*'))) {
      const uids = (await find(cmd, f.rule === '*' ? `has:nouserlabels ${OWN}` : `(${f.rule}) ${OWN}`)).filter(u => !taken.has(u)).slice(0, CAP)
      for (const u of uids) taken.add(u)
      out.push({ name: f.name, uids })
    }
    for (const f of folders) { const uids = out.find(o => o.name === f.name)!.uids; lines.push(`📁 ${f.name}: ${uids.length} إيميل${uids.length ? `\n${await sample(cmd, uids, 2)}` : ''}`) }
    text = `ترتيب ${taken.size} إيميل في فولدرات Gmail. مفيش حاجة بتتحذف، والإيميلات بتفضل في الوارد، وفيه تراجع.\n${lines.join('\n')}`
    return { user: a.user, box, valid, at: Date.now(), folders: folders.map(f => out.find(o => o.name === f.name)!) }
  }))
  return plan.folders!.some(f => f.uids.length) ? text : false
}
/** `names` are what the person wrote on the card: a changed name, or empty for a folder they do not want. */
export async function sort(x: Ctx, a: Account, folders: Folder[], names?: string[]) {
  const key = keyOf('sort', folders), plan = await planned(x, key, a)
  // Two folders given the same name become one.
  const want = new Map<string, number[]>()
  for (const [i, f] of plan.folders!.entries()) { const n = names ? cleanName(names[i] ?? '') : f.name; if (!n || !f.uids.length) continue; if (RESERVED.test(n)) throw new Error(`اسم الفولدر "${n}" محجوز في Gmail، فما اتعملش أي تغيير`); want.set(n, [...want.get(n) ?? [], ...f.uids]) }
  const total = [...want.values()].reduce((s, l) => s + l.length, 0)
  if (!total) { await x.db.run('delete from setting where k = ?', key); return 'مفيش إيميلات للفولدرات دي، وما اتغيرش حاجة' }
  const said: string[] = []
  await imap(x.p, a, async cmd => {
    const have = mine(await boxes(cmd)), was = (await load<Done[]>(x.db, 'mail_undo') ?? []).find(d => d.id === key)
    same((await open(cmd, plan.box, true)).valid, plan.valid)
    const jobs: { name: string; uids: number[]; made: boolean; label: string }[] = []
    for (const [name, uids] of want) {
      const old = have.find(b => b.name.toLowerCase() === name.toLowerCase()), label = quote(packName(old?.name ?? name)), before = was?.folders?.find(f => f.name === name)
      // Mail that had this label before is left out, so an undo does not take it away.
      const has = new Set(old && !before ? numbers(await cmd(`UID SEARCH X-GM-LABELS ${label}`)) : [])
      jobs.push({ name: old?.name ?? name, uids: before?.uids ?? uids.filter(u => !has.has(u)), made: before?.made ?? !old, label })
    }
    await remember(x, { id: key, title: `ترتيب ${total} إيميل في ${jobs.length} فولدر`, at: Date.now(), user: a.user, box: plan.box, valid: plan.valid, folders: jobs.map(({ name, uids, made }) => ({ name, uids, made })) })
    let n = 0
    for (const j of jobs) {
      if (!have.some(b => b.name === j.name)) await cmd(`CREATE ${j.label}`)
      for (const part of parts(j.uids, PART)) { await cmd(`UID STORE ${spans(part)} +X-GM-LABELS (${j.label})`); x.tick?.(`بيرتب: ${j.name}`, n += part.length, total) }
      said.push(`${j.name}: ${want.get(j.name)?.length ?? j.uids.length}`)
    }
  })
  await finish(x, key); await audit(x, 'mail_sorted', String(total))
  return `اترتب ${total} إيميل:\n${said.join('\n')}\nهتلاقي الفولدرات في القائمة الجانبية في Gmail. التراجع من صفحة Gmail في البرنامج، أو قول لي أرجعه.`
}

export const undoList = async (db: Pick<Db, 'one'>, user: string) => (await load<Done[]>(db, 'mail_undo') ?? []).filter(d => d.user === user).map(({ id, title, at }) => ({ id, title, at }))
/** Takes back the newest change, or the one named. */
export async function undoMail(x: Ctx, a: Account, id?: string) {
  const all = await load<Done[]>(x.db, 'mail_undo') ?? [], d = all.find(z => z.user === a.user && (!id || z.id === id)); if (!d) throw new ApiError(404, 'مفيش حاجة تتراجع عنها في Gmail')
  let n = 0
  await imap(x.p, a, async cmd => {
    const l = await boxes(cmd)
    if (d.items) {
      const bin = marked(l, '\\trash'); if (!bin) throw new Error('سلة المهملات مخفية من IMAP في إعدادات Gmail')
      if (!(await open(cmd, bin, true)).count) return
      // A moved message gets a new number, so it is found by the id that Gmail never changes.
      const want = new Map(d.items.map(i => [i[1], i[2]])), back: [number[], number[]] = [[], []]
      for (const r of await cmd('UID FETCH 1:* (UID X-GM-MSGID)')) { const u = r.line.match(/\bUID (\d+)/)?.[1], w = want.get(r.line.match(/X-GM-MSGID (\d+)/)?.[1] ?? ''); if (u && w !== undefined) back[w].push(+u) }
      for (const [to, uids] of [['INBOX', back[1]], [whole(l), back[0]]] as const) for (const part of parts(uids, PART)) { await cmd(`UID MOVE ${spans(part)} ${to}`); n += part.length }
    } else {
      same((await open(cmd, d.box!, true)).valid, d.valid!)
      for (const f of d.folders!) {
        const label = quote(packName(f.name)); if (!l.some(b => b.name === f.name)) continue
        for (const part of parts(f.uids, PART)) { await cmd(`UID STORE ${spans(part)} -X-GM-LABELS (${label})`); n += part.length }
        // A folder made for this goes too, unless something else was put in it since.
        if (f.made && /MESSAGES 0\b/i.test((await cmd(`STATUS ${label} (MESSAGES)`)).map(r => r.line).join())) await cmd(`DELETE ${label}`)
      }
    }
  })
  await store(x.db, 'mail_undo', all.filter(z => z !== d)); await audit(x, 'mail_undone', String(n))
  return d.items ? `رجع ${n} إيميل من سلة المهملات${n < d.items.length ? `، و${d.items.length - n} مش موجودين فيها دلوقتي` : ''}` : `اتشال الترتيب من ${n} إيميل، والإيميلات نفسها زي ما هي`
}
