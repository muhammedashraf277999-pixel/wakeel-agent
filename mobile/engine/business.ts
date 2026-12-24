import { localText } from './cron'
import type { Q } from './db'
import { parseLocal, saveEvent } from './planner'
import { ApiError } from './platform'
import type { RunCtx, Tool } from './tools'
import { MASK, SHUT } from './veil'

// Clients, what they were offered, what they owe, posts to publish, and the week in numbers. None of this asks a model.
export type Item = { name: string; qty: number; price: number }
export type Bill = { id: string; space_id: string | null; client: string | null; /** Its client is behind a lock. */ locked: number; kind: 'quote' | 'invoice'; number: number; title: string; items: Item[]; amount: number; currency: string; pays: { at: number; amount: number }[]; status: 'open' | 'accepted' | 'refused'; due: number | null; note: string; created_at: number; paid: number; left: number; state: State }
/** What the screen shows: a quote waits, is accepted or refused; an invoice is paid, part paid, late or waiting. */
type State = 'waiting' | 'accepted' | 'refused' | 'paid' | 'part' | 'late'
type Row = Record<string, any>
const DAY = 86_400_000, round = (n: number) => Math.round(n * 100) / 100
const dayStart = (t = Date.now()) => new Date(t).setHours(0, 0, 0, 0)
const read = (r: Row, now = Date.now()): Bill => {
  const pays = JSON.parse(r.pays) as Bill['pays'], paid = round(pays.reduce((n, x) => n + x.amount, 0)), left = Math.max(0, round(r.amount - paid)), quote = r.kind === 'quote'
  // Late from the day after the due date.
  return { ...r, items: JSON.parse(r.items), pays, paid, left, state: quote ? (r.status === 'open' ? 'waiting' : r.status) : !left ? 'paid' : r.due && dayStart(now) > r.due ? 'late' : paid ? 'part' : 'waiting' } as Bill
}
const BILLS = 'select b.*, s.title as client, coalesce(s.locked, 0) as locked from bill b left join space s on s.id = b.space_id'
export const bills = async (q: Q, space?: string) => (await q.all(`${BILLS}${space ? ' where b.space_id = ?' : ''} order by b.created_at desc limit 1000`, ...(space ? [space] : []))).map(r => read(r))
export const billOf = async (q: Q, id: string) => { const r = await q.one(`${BILLS} where b.id = ?`, id); if (!r) throw new ApiError(404, 'غير موجود'); return read(r) }
export type NewBill = { id: string; space: string | null; kind: Bill['kind']; title: string; items: Item[]; amount?: number; currency: string; due: number | null; note: string }
export async function saveBill(q: Q, b: NewBill) {
  const amount = round(b.items.length ? b.items.reduce((n, i) => n + i.qty * i.price, 0) : b.amount ?? 0); if (!(amount > 0)) throw new ApiError(400, 'اكتب المبلغ أو البنود بأسعارها')
  const old = await q.one('select kind, number, pays from bill where id = ?', b.id)
  if (old && JSON.parse(old.pays).reduce((n: number, p: Row) => n + p.amount, 0) > amount + 0.001) throw new ApiError(409, 'المدفوع أكبر من المبلغ الجديد')
  const number = old?.number ?? ((await q.one<{ n: number | null }>('select max(number) as n from main.bill where kind = ?', b.kind))!.n ?? 0) + 1
  await q.run('insert into bill (id, space_id, kind, number, title, items, amount, currency, due, note, created_at, updated_at) values (?,(select id from space where id = ?),?,?,?,?,?,?,?,?,?,?) on conflict (id) do update set space_id = excluded.space_id, title = excluded.title, items = excluded.items, amount = excluded.amount, currency = excluded.currency, due = excluded.due, note = excluded.note, updated_at = excluded.updated_at',
    b.id, b.space, b.kind, number, b.title, JSON.stringify(b.items), amount, b.currency, b.due === null ? null : dayStart(b.due), b.note, Date.now(), Date.now())
  return billOf(q, b.id)
}
/** One payment. `pay` names it, so the same press sent twice counts once. */
export async function pay(q: Q, id: string, amount: number | null, pay: string) {
  const b = await billOf(q, id); if (b.kind !== 'invoice') throw new ApiError(400, 'ده عرض سعر. حوّله فاتورة الأول')
  if ((b.pays as Row[]).some(p => p.id === pay)) return b
  const n = round(amount ?? b.left); if (!(n > 0) || n > b.left + 0.001) throw new ApiError(400, b.left ? `المتبقي ${b.left} ${b.currency} بس` : 'الفاتورة مدفوعة بالكامل')
  await q.run('update bill set pays = ?, updated_at = ? where id = ?', JSON.stringify([...b.pays, { id: pay, at: Date.now(), amount: n }]), Date.now(), id); return billOf(q, id)
}
export async function unpay(q: Q, id: string) { const b = await billOf(q, id); await q.run('update bill set pays = ?, updated_at = ? where id = ?', JSON.stringify(b.pays.slice(0, -1)), Date.now(), id) }
/** A quote the client agreed to becomes an invoice, once. */
export async function answerQuote(q: Q, id: string, yes: boolean, invoice: string, due: number | null) {
  const b = await billOf(q, id); if (b.kind !== 'quote') throw new ApiError(400, 'دي فاتورة مش عرض سعر')
  if (b.status !== 'accepted') await q.run('update bill set status = ?, updated_at = ? where id = ?', yes ? 'accepted' : 'refused', Date.now(), id)
  else if (!yes) throw new ApiError(409, 'العرض ده اتقبل واتعملت له فاتورة')
  if (!yes) return null
  const had = await q.one<{ id: string }>('select id from bill where quote_id = ?', id); if (had) return had.id
  await saveBill(q, { id: invoice, space: b.space_id, kind: 'invoice', title: b.title, items: b.items, amount: b.amount, currency: b.currency, due: due ?? Date.now() + 14 * DAY, note: b.note }); await q.run('update bill set quote_id = ? where id = ?', id, invoice); return invoice
}
export const totals = (l: Bill[]) => { const out: Record<string, { left: number; late: number; paid: number }> = {}; for (const b of l) if (b.kind === 'invoice') { const t = out[b.currency] ??= { left: 0, late: 0, paid: 0 }; t.left = round(t.left + b.left); t.paid = round(t.paid + b.paid); if (b.state === 'late') t.late = round(t.late + b.left) } return out }
const date = (t: number) => localText(new Date(t)).slice(0, 10), cellOf = (s: string) => s.replace(/[|\n]+/g, ' ').trim()
/** The paper itself, in Markdown, for the PDF. */
export function paper(b: Bill, person: string) {
  const items = b.items.length ? b.items : [{ name: b.title, qty: 1, price: b.amount }]
  return [`# ${b.kind === 'quote' ? 'عرض سعر' : 'فاتورة'} رقم ${b.number}`, `**إلى:** ${b.client ?? 'العميل'}${person ? ` (${person})` : ''}\n\n**الموضوع:** ${b.title}\n\n**التاريخ:** ${date(b.created_at)}${b.due ? `\n\n**${b.kind === 'quote' ? 'ساري لحد' : 'تاريخ الاستحقاق'}:** ${date(b.due)}` : ''}`,
    `| البند | الكمية | السعر | الإجمالي |\n|---|---|---|---|\n${items.map(i => `| ${cellOf(i.name)} | ${i.qty} | ${i.price} | ${round(i.qty * i.price)} |`).join('\n')}\n| **الإجمالي** | | | **${b.amount} ${b.currency}** |`,
    b.kind === 'invoice' && b.paid ? `المدفوع: ${b.paid} ${b.currency}، والمتبقي: ${b.left} ${b.currency}` : '', b.note].filter(Boolean).join('\n\n')
}
const NAMES: Record<State, string> = { waiting: 'مستني', accepted: 'اتقبل', refused: 'اترفض', paid: 'مدفوعة', part: 'مدفوع جزء', late: 'متأخرة' }
const billLine = (b: Bill) => `${b.id} | ${b.kind === 'quote' ? 'عرض سعر' : 'فاتورة'} ${b.number} | ${b.client ?? '-'} | ${b.title} | ${b.amount} ${b.currency}${b.kind === 'invoice' && b.paid && b.left ? ` (متبقي ${b.left})` : ''} | ${NAMES[b.state]}${b.due ? ` | ${date(b.due)}` : ''}`
export const lateBills = async (q: Q) => (await bills(q)).filter(b => b.state === 'late')

// ---- posts to publish
export const PLACES = ['فيسبوك', 'إنستجرام', 'تيك توك', 'يوتيوب', 'لينكدإن', 'X', 'واتساب', 'موقع'] as const
export type Post = { id: string; title: string; body: string; place: string; at: number; done: number }
export async function savePost(q: Q, p: { id: string; title: string; body: string; place: string; at: number }) {
  if (p.at < Date.now() - 60_000) throw new ApiError(400, 'الميعاد ده فات')
  if ((await q.one<{ n: number }>('select count(*) as n from post where done = 0'))!.n >= 500) throw new ApiError(409, 'عندك 500 منشور مستني')
  await q.run('insert into post (id, title, body, place, at, created_at) values (?,?,?,?,?,?) on conflict (id) do update set title = excluded.title, body = excluded.body, place = excluded.place, at = excluded.at, told = case when excluded.at = post.at then post.told else 0 end', p.id, p.title, p.body, p.place, p.at, Date.now())
}
/** Posts whose time has come. Marked first, so each is told once. */
export async function duePosts(q: Q) { const l = await q.all<Post>('select * from post where done = 0 and told = 0 and at <= ? order by at limit 10', Date.now()); for (const p of l) await q.run('update post set told = 1 where id = ?', p.id); return l }

// ---- the week
export type Week = Awaited<ReturnType<typeof week>>
/** Seven days ending at `to`, beside the seven before them. */
export async function week(q: Q, to = Date.now()) {
  const from = to - 7 * DAY, prev = from - 7 * DAY, one = async (s: string, ...a: (string | number)[]) => Number((await q.one<{ n: number | null }>(s, ...a))?.n ?? 0)
  const done = (a: number, b: number) => one("select count(*) as n from run where status = 'done' and finished_at > ? and finished_at <= ?", a, b), spent = (a: number, b: number) => q.all<{ category: string; currency: string; total: number }>('select category, currency, round(sum(amount), 2) as total from expense where at > ? and at <= ? group by category, currency order by total desc', a, b)
  const used = (await q.all<{ used: string }>('select used from run where used is not null and finished_at > ? and finished_at <= ?', from, to)).reduce((n, r) => { for (const x of Object.values(JSON.parse(r.used)) as { calls: number; tokens: number }[]) { n.calls += x.calls; n.tokens += x.tokens } return n }, { calls: 0, tokens: 0 })
  const all = await bills(q), sum = (l: { currency: string; total: number }[]) => l.reduce<Record<string, number>>((a, x) => ({ ...a, [x.currency]: round((a[x.currency] ?? 0) + x.total) }), {}), now = await spent(from, to)
  const got = all.flatMap(b => b.pays.filter(p => p.at > from && p.at <= to).map(p => ({ currency: b.currency, total: p.amount }))), late = all.filter(b => b.state === 'late')
  return { from, to, done: await done(from, to), before: await done(prev, from), failed: await one("select count(*) as n from run where status = 'failed' and finished_at > ? and finished_at <= ?", from, to), files: await one('select count(*) as n from file where created_at > ? and created_at <= ?', from, to),
    top: (await q.all<{ title: string }>("select coalesce(c.title, t.title) as title from run r join task t on t.id = r.task_id left join chat c on c.id = t.chat_id where r.status = 'done' and r.finished_at > ? and r.finished_at <= ? and coalesce(c.space_id, t.space_id, '') not in (select id from space where locked = 1) group by coalesce(c.id, t.id) order by max(r.finished_at) desc limit 6", from, to)).map(r => r.title),
    used, spent: now, total: sum(now), last: sum(await spent(prev, from)), income: sum(got), late: late.map(b => ({ id: b.id, client: b.client, title: b.title, left: b.left, currency: b.currency })), owed: Object.fromEntries(Object.entries(totals(all)).filter(([, t]) => t.left).map(([k, t]) => [k, t.left])),
    posts: await one('select count(*) as n from post where done = 1 and at > ? and at <= ?', from, to), next: (await q.all<{ title: string; at: number }>(`select case when space_id in (select id from space where locked = 1) then '${MASK}' else title end as title, at from event where done = 0 and at > ? and at <= ? order by at limit 6`, to, to + 7 * DAY)) }
}
const money = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${v} ${k}`).join(' و')
export function weekText(w: Week) {
  const change = (k: string) => { const a = w.total[k], b = w.last[k]; if (!a || !b) return ''; const p = Math.round((a / b - 1) * 100); return p ? ` (${p > 0 ? 'أكتر' : 'أقل'} ${Math.abs(p)}% من الأسبوع اللي قبله)` : '' }
  return [`خلصت ${w.done} ${w.done > 2 && w.done < 11 ? 'مهام' : 'مهمة'}${w.before ? ` (اللي قبله ${w.before})` : ''}${w.failed ? `، و${w.failed} ما كملتش` : ''}${w.files ? `، وعملنا ${w.files} ملف` : ''}.`,
    w.spent.length ? `المصاريف: ${Object.entries(w.total).map(([k, v]) => `${v} ${k}${change(k)}`).join(' و')}. الأعلى: ${w.spent.slice(0, 3).map(s => `${s.category} ${s.total}`).join('، ')}.` : '', Object.keys(w.income).length ? `دخل من الفواتير: ${money(w.income)}.` : '', Object.keys(w.owed).length ? `ليك عند العملاء: ${money(w.owed)}${w.late.length ? `، منها ${w.late.length} متأخرة` : ''}.` : '',
    w.posts ? `نشرت ${w.posts} منشور.` : '', w.next.length ? `الأسبوع الجاي: ${w.next.map(e => e.title).join('، ')}.` : ''].filter(Boolean).join('\n')
}
export const busyWeek = (w: Week) => !!(w.done || w.spent.length || w.posts || w.late.length || Object.keys(w.income).length)

// ---- for the agent
const S = (description: string) => ({ type: 'string', description }), word = (a: Row, k: string, max: number) => (typeof a[k] === 'string' ? a[k].trim().slice(0, max) : '')
async function clientOf(x: RunCtx, name: string, make: boolean) {
  const all = await x.db.all<{ id: string; title: string; seen: number }>('select id, title, id in (select id from space) as seen from main.space order by updated_at desc'), flat = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().trim(), n = flat(name)
  const hit = all.find(s => flat(s.title) === n) ?? (all.filter(s => flat(s.title).includes(n)).length === 1 ? all.find(s => flat(s.title).includes(n)) : undefined); if (hit && !hit.seen) throw new ApiError(423, SHUT); if (hit) return hit.id
  if (!make) throw new Error(`مفيش عميل بالاسم ده. العملاء: ${all.filter(s => s.seen).slice(0, 30).map(s => s.title).join('، ') || 'مفيش'}`)
  const id = x.uid(); await x.db.run('insert into space (id, title, about, created_at, updated_at) values (?,?,?,?,?)', id, name.slice(0, 100), '', Date.now(), Date.now()); return id
}
const at = (v: unknown, what: string) => { const t = parseLocal(v); if (!t) throw new Error(`اكتب ${what} بالشكل YYYY-MM-DDTHH:mm`); return t }
export const businessTools: Tool[] = [
  { title: 'العملاء والفواتير', def: { type: 'function', function: { name: 'clients', description: "The user's clients, quotes and invoices, kept on the device. list: all of them with what is owed and what is late (or one client's). quote / invoice: save one (a client that does not exist is made). paid: record a payment. follow_up: remind the user to contact a client. Nothing is sent to the client.", parameters: { type: 'object', required: ['action'], properties: {
    action: { type: 'string', enum: ['list', 'quote', 'invoice', 'paid', 'follow_up'] }, client: S('client name'), title: S('what it is for'), items: { type: 'array', maxItems: 50, items: { type: 'object', required: ['name', 'price'], properties: { name: S('item'), qty: { type: 'number' }, price: { type: 'number', description: 'for one' } } } }, amount: { type: 'number', description: 'total when there are no items; for paid: the amount, or leave out for all that is left' }, currency: S('default EGP'), date: S('due date, or the time of the follow-up: YYYY-MM-DDTHH:mm'), note: S('terms or details'), id: S('for paid: id from list') } } } }, run: async (a, x) => {
    const client = word(a, 'client', 100)
    if (a.action === 'list') { const l = await bills(x.db, client ? await clientOf(x, client, false) : undefined); return `${Object.entries(totals(l)).map(([k, t]) => `ليك ${t.left} ${k}، منها متأخر ${t.late}، واتدفع ${t.paid}`).join('\n')}\n${l.slice(0, 200).map(billLine).join('\n')}`.trim() || 'مفيش فواتير ولا عروض' }
    if (a.action === 'follow_up') { const t = at(a.date, 'ميعاد المتابعة'); if (!client) throw new Error('اكتب اسم العميل'); const s = await clientOf(x, client, true), id = x.uid(); await saveEvent(x.db, { id, title: `متابعة مع ${client}`, note: word(a, 'note', 2000), at: t }); await x.db.run('update event set space_id = ? where id = ?', s, id); return `هفكرك تتابع مع ${client}: ${localText(new Date(t))}` }
    if (a.action === 'paid') {
      const id = word(a, 'id', 60) || await (async () => { const l = (await bills(x.db, await clientOf(x, client, false))).filter(b => b.kind === 'invoice' && b.left); if (l.length !== 1) throw new Error(l.length ? `عنده أكتر من فاتورة، حدد id:\n${l.map(billLine).join('\n')}` : 'مفيش فواتير مفتوحة للعميل ده'); return l[0].id })()
      const b = await x.db.tx(q => pay(q, id, a.amount === undefined ? null : Number(a.amount), x.uid())); return `اتسجل. ${b.left ? `المتبقي ${b.left} ${b.currency}` : 'الفاتورة اتدفعت بالكامل'}`
    }
    if (a.action !== 'quote' && a.action !== 'invoice') throw new Error('action غير صحيح')
    if (!client) throw new Error('اكتب اسم العميل')
    const items = (Array.isArray(a.items) ? a.items as Row[] : []).slice(0, 50).map(i => ({ name: String(i.name ?? '').slice(0, 200), qty: Number(i.qty ?? 1), price: Number(i.price) })); if (items.some(i => !i.name || !(i.qty > 0) || !(i.price >= 0) || i.price > 1e12)) throw new Error('كل بند محتاج name وprice')
    const cur = word(a, 'currency', 3).toUpperCase(), space = await clientOf(x, client, true), kind = a.action
    const b = await x.db.tx(q => saveBill(q, { id: x.uid(), space, kind, title: word(a, 'title', 200) || items[0]?.name || 'خدمة', items, amount: Number(a.amount) || undefined, currency: /^[A-Z]{3}$/.test(cur) ? cur : 'EGP', due: a.date ? at(a.date, 'الميعاد') : kind === 'invoice' ? Date.now() + 14 * DAY : null, note: word(a, 'note', 2000) }))
    return `اتسجل: ${billLine(b).split(' | ').slice(1).join(' | ')}. يقدر يطلعها PDF من شاشة العملاء.`
  } },
  { title: 'تقويم المنشورات', def: { type: 'function', function: { name: 'post_calendar', description: "The user's calendar of posts to publish. add: save posts with their full text and time, and the user is reminded at that time to publish them. list: what is planned. It never publishes by itself.", parameters: { type: 'object', required: ['action'], properties: { action: { type: 'string', enum: ['add', 'list'] }, posts: { type: 'array', maxItems: 40, items: { type: 'object', required: ['title', 'text', 'at'], properties: { title: S('short title'), text: S('the whole post, ready to publish'), place: { type: 'string', enum: [...PLACES] }, at: S('local time, YYYY-MM-DDTHH:mm') } } } } } } }, run: async (a, x) => {
    if (a.action === 'add') {
      const l = (Array.isArray(a.posts) ? a.posts as Row[] : []).slice(0, 40).map(p => ({ id: x.uid(), title: word(p, 'title', 200), body: word(p, 'text', 10_000), place: (PLACES as readonly string[]).includes(p.place) ? String(p.place) : 'فيسبوك', at: at(p.at, 'ميعاد المنشور') })); if (!l.length || l.some(p => !p.title || !p.body)) throw new Error('كل منشور محتاج title وtext وat')
      await x.db.tx(async q => { for (const p of l) await savePost(q, p) }); return `اتحط في التقويم ${l.length} منشور، وهفكره بكل واحد في ميعاده`
    }
    return (await x.db.all<Post>('select * from post where done = 0 order by at limit 100')).map(p => `${localText(new Date(p.at))} | ${p.place} | ${p.title}`).join('\n') || 'التقويم فاضي'
  } },
]
