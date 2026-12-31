import { parse } from 'node-html-parser'
import { z } from 'zod'
import type { Q } from './db'
import { tool } from './desk'
import { flat } from './find'
import { dayOf } from './life'
import { ApiError, type Platform, type Row } from './platform'
import { allowedBy } from './site'
import type { Tool } from './tools'
import { calmly, closedSite, refusal, textOf } from './web'

// What is watched for the person with no model: the price of a product, what is about to renew or run out, and medicine times.
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/), coin = z.string().regex(/^[A-Z]{3}$/), hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const KINDS = { subscription: 'اشتراك', warranty: 'ضمان', document: 'مستند' } as const
export const EVERY = { week: 'كل أسبوع', month: 'كل شهر', quarter: 'كل 3 شهور', half: 'كل 6 شهور', year: 'كل سنة' } as const
const price = z.object({ id: z.string(), url: z.string(), name: z.string(), coin: z.string(), target: z.number().nullable(), now: z.number(), first: z.number(), /** The price last spoken of, when no target was given. */ mark: z.number(), low: z.number(), at: z.number(), days: z.array(z.tuple([z.string(), z.number()])), told: z.boolean(), bad: z.number(), why: z.string() })
const renewal = z.object({ id: z.string(), kind: z.enum(['subscription', 'warranty', 'document']), name: z.string(), amount: z.number().nullable(), coin: z.string(), date: day, every: z.enum(['week', 'month', 'quarter', 'half', 'year']).nullable(), before: z.number(), file: z.string().nullable(), told: z.string() })
const med = z.object({ id: z.string(), name: z.string(), who: z.string(), times: z.array(hour), each: z.number(), left: z.number().nullable(), until: day.nullable(), since: z.number(), /** Each dose spoken of: taken, or when to speak of it again (0 for no more). */ log: z.record(z.string(), z.union([z.literal('taken'), z.number()])), low: z.boolean() })
const care = z.object({ prices: z.array(price).default([]), renewals: z.array(renewal).default([]), meds: z.array(med).default([]) })
export type Care = z.infer<typeof care>; export type Renewal = z.infer<typeof renewal>; export type Med = z.infer<typeof med>; export type Watched = z.infer<typeof price>
export const careOf = async (q: Q): Promise<Care> => { let j: unknown = {}; try { j = JSON.parse((await q.one<{ v: string }>("select v from setting where k = 'care'"))?.v ?? '{}') } catch { /* starts empty */ } const r = care.safeParse(j); return r.success ? r.data : care.parse({}) }
const save = (q: Q, c: Care) => q.run("insert into setting (k, v) values ('care', ?) on conflict (k) do update set v = excluded.v", JSON.stringify(c))
export const money = (n: number, c: string) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${c === 'EGP' ? 'جنيه' : c}`
export const named = <T extends { id: string; name: string }>(l: T[], key: string) => { const k = flat(key).trim(), exact = l.filter(x => x.id === key || flat(x.name) === k), near = exact.length || k.length < 3 ? exact : l.filter(x => flat(x.name).includes(k)); if (near.length > 1) throw new ApiError(400, `فيه أكتر من واحد: ${near.map(x => x.name).join('، ')}. اكتب الاسم كامل`); return near[0] }
export const room = (l: unknown[], n: number) => { if (l.length >= n) throw new ApiError(409, `وصلت للحد (${n}). امسح حاجة قديمة الأول`) }

// ---------- the price of a product, as the shop itself writes it for machines to read
/** 1,299.00 and 1.299,00 and ١٢٩٩ are all numbers. */
export function amountOf(v: unknown): number | null {
  if (typeof v === 'number') return v > 0 && Number.isFinite(v) ? v : null
  let s = String(v ?? '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, ',').match(/\d[\d.,]*/)?.[0].replace(/[.,]+$/, '') ?? ''
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',')
  if (dot >= 0 && comma >= 0) s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.')
  else if (comma >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s); return n > 0 && Number.isFinite(n) ? n : null
}
export type Found = { name: string; price: number; coin: string; out: boolean }
export function priceIn(html: string): Found | null {
  const d = parse(html), meta = (...k: string[]) => { for (const n of k) { const v = d.querySelector(`meta[property="${n}"]`) ?? d.querySelector(`meta[name="${n}"]`); if (v?.getAttribute('content')) return v.getAttribute('content')! } return '' }
  const title = parse(meta('og:title') || d.querySelector('title')?.text || d.querySelector('h1')?.text || '').text.replace(/\s+/g, ' ').trim().slice(0, 150), made = (name: unknown, p: unknown, c: unknown, out = false): Found | null => { const n = amountOf(p), k = String(c ?? '').trim().toUpperCase(); return n ? { name: (typeof name === 'string' && name.trim() ? parse(name).text.trim() : title).slice(0, 150) || 'المنتج', price: n, coin: coin.safeParse(k).success ? k : 'EGP', out } : null }
  const products: Row[] = [], walk = (v: unknown, deep = 0) => { if (!v || typeof v !== 'object' || deep > 6) return; if (Array.isArray(v)) return v.forEach(x => walk(x, deep + 1)); const o = v as Row; if ([o['@type']].flat().some(t => /^(?:https?:\/\/schema\.org\/)?Product(?:Group)?$/.test(String(t)))) products.push(o); for (const k of ['@graph', 'mainEntity', 'hasVariant', 'itemListElement']) walk(o[k], deep + 1) }
  for (const s of d.querySelectorAll('script[type="application/ld+json"]')) try { walk(JSON.parse(s.text)) } catch { /* a broken block is passed over */ }
  for (const o of products) for (const f of [o.offers].flat().filter(Boolean) as Row[]) {
    const inner = [f.offers].flat().find(Boolean) as Row | undefined, spec = [f.priceSpecification ?? inner?.priceSpecification].flat()[0] as Row | undefined
    const r = made(o.name, f.price ?? f.lowPrice ?? spec?.price ?? inner?.price, f.priceCurrency ?? spec?.priceCurrency ?? inner?.priceCurrency, /OutOfStock|SoldOut|Discontinued/i.test(String(f.availability ?? inner?.availability ?? ''))); if (r) return r
  }
  const m = made('', meta('product:sale_price:amount', 'product:price:amount', 'og:price:amount'), meta('product:sale_price:currency', 'product:price:currency', 'og:price:currency')); if (m) return m
  const at = d.querySelector('[itemprop="price"]'); return at ? made(d.querySelector('[itemprop="name"]')?.text, at.getAttribute('content') || at.text, d.querySelector('[itemprop="priceCurrency"]')?.getAttribute('content')) : null
}
/** Shops whose terms forbid programs that follow their prices. */
const NO_ROBOTS = /(^|\.)(amazon|amzn)\.[a-z.]{2,6}$/
export async function lookPrice(p: Platform, url: string): Promise<Found> {
  const u = new URL(url), shut = closedSite(url); if (NO_ROBOTS.test(u.hostname)) throw new ApiError(400, 'أمازون شروطه بتمنع البرامج من متابعة أسعاره، فمش هقدر أتابعه. ابعتلي نفس المنتج من متجر تاني.'); if (shut) throw new ApiError(400, shut)
  const robots = await calmly(p, `${u.origin}/robots.txt`, { timeout: 10_000, max: 500_000 }).then(r => (r.status === 200 ? textOf(r) : ''), () => '')
  if (!/<html/i.test(robots.slice(0, 500)) && !allowedBy(robots, u.pathname + u.search)) throw new ApiError(400, 'المتجر ده طالب إن البرامج ما تفتحش صفحات منتجاته، فمش هقدر أتابعه. جرّب نفس المنتج من متجر تاني.')
  const r = await calmly(p, url, { timeout: 25_000, max: 8_000_000 }); if (r.status !== 200) throw new ApiError(400, `${refusal(r.status)}، فمش هقدر أتابع السعر منه. جرّب نفس المنتج من متجر تاني.`)
  const f = priceIn(textOf(r)); if (!f) throw new ApiError(400, 'مالقيتش سعر مكتوب بشكل يتقري في الصفحة دي. اتأكد إن الرابط لصفحة المنتج نفسه، أو جرّب متجر تاني.')
  return f
}
export const tidyUrl = (s: string) => { let u: URL; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { throw new ApiError(400, 'الرابط مش مظبوط') } u.protocol = 'https:'; u.hash = ''; u.username = u.password = ''; for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh)/i.test(k)) u.searchParams.delete(k); if (!u.hostname.includes('.')) throw new ApiError(400, 'الرابط مش مظبوط'); return u.href }
export async function watchPrice(p: Platform, db: Q & { tx<T>(f: (q: Q) => Promise<T>): Promise<T> }, id: string, link: string, target: number | null): Promise<string> {
  const url = tidyUrl(link), had = (await careOf(db)).prices.find(x => x.url === url), f = await lookPrice(p, url)
  const say = target ? (f.price <= target ? `سعره دلوقتي ${money(f.price, f.coin)}، يعني وصل للي عايزه فعلاً. هفضل متابعه وأقولك لو طلع ورجع نزل.` : `سعره دلوقتي ${money(f.price, f.coin)}، وهنبهك أول ما يوصل ${money(target, f.coin)} أو أقل.`) : `سعره دلوقتي ${money(f.price, f.coin)}، وهنبهك كل ما ينزل.`
  await db.tx(async q => { const c = await careOf(q), rest = c.prices.filter(x => x.id !== id && x.url !== url); room(rest, 30); await save(q, { ...c, prices: [...rest, { id: had?.id ?? id, url, name: f.name, coin: f.coin, target, now: f.price, first: had?.first ?? f.price, mark: f.price, low: Math.min(had?.low ?? f.price, f.price), at: Date.now(), days: [...(had?.days ?? []).filter(x => x[0] !== dayOf()), [dayOf(), f.price]], told: !!target && f.price <= target, bad: 0, why: '' }] }) })
  return `تمام، بتابع "${f.name}". ${say}${f.out ? ' المتجر كاتب إنه خلصان دلوقتي.' : ''} بشوف السعر كل 6 ساعات تقريباً، ومن غير ما أستهلك من مفاتيحك.`
}
const LOOK = 6 * 3600_000
/** One look at a price: what is kept, and what is said, if anything. */
export function seenPrice(x: Watched, f: Found | string, now = Date.now()): { x: Watched; say: string } {
  if (typeof f !== 'string' && f.coin !== x.coin) f = `عملة السعر بقت ${f.coin} بدل ${x.coin}`
  if (typeof f === 'string') { const bad = x.bad + 1; return { x: { ...x, at: now, bad, why: f }, say: bad === 4 ? `⚠️ مش عارف أقرا سعر "${x.name}" بقالي كام مرة: ${f}` : '' } }
  const hit = x.target ? f.price <= x.target && !x.told : f.price < x.mark * 0.99, today = dayOf(now), was = x.target ? x.now : x.mark
  return { x: { ...x, now: f.price, low: Math.min(x.low, f.price), at: now, bad: 0, why: f.out ? 'خلصان من المتجر دلوقتي' : '', told: x.target ? f.price <= x.target : false, mark: hit || f.price > x.mark ? f.price : x.mark, days: [...x.days.filter(d => d[0] !== today), [today, f.price] as [string, number]].slice(-120) }, say: hit ? `🏷️ "${x.name}" نزل: ${money(f.price, x.coin)}${was > f.price ? ` بدل ${money(was, x.coin)}` : ''}${f.out ? '. بس المتجر كاتب إنه خلصان' : ''}\n${x.url}` : '' }
}
export async function duePrices(p: Platform, db: Q & { tx<T>(f: (q: Q) => Promise<T>): Promise<T> }): Promise<string[]> {
  const out: string[] = []
  for (const x of (await careOf(db)).prices.filter(x => Date.now() - x.at > LOOK).slice(0, 5)) {
    const f = await lookPrice(p, x.url).catch((e: unknown) => (e instanceof ApiError ? e.message : null)); if (f === null) break // no connection: looked at again soon
    // Written before it is said, and only if it is still followed.
    out.push(await db.tx(async q => { const c = await careOf(q), i = c.prices.findIndex(z => z.id === x.id); if (i < 0) return ''; const r = seenPrice(c.prices[i], f); c.prices[i] = r.x; await save(q, c); return r.say }))
  }
  return out.filter(Boolean)
}

// ---------- subscriptions, warranties and papers with an end
const two = (n: number) => String(n).padStart(2, '0')
/** The same day some months on. The 31st becomes the last day of a shorter month. */
export function addMonths(d: string, n: number) { const [y, m, k] = d.split('-').map(Number), t = new Date(y, m - 1 + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(Math.min(k, last))}` }
export const daysTo = (d: string, today = dayOf()) => Math.round((+new Date(`${d}T12:00:00`) - +new Date(`${today}T12:00:00`)) / 86_400_000)
export const goodDay = (d: string) => day.safeParse(d).success && addMonths(d, 0) === d && +d.slice(0, 4) > 1990 && +d.slice(0, 4) < 2100
/** The next time it falls due. Counted from the first date, so the 31st stays the 31st. */
export function nextOn(r: Pick<Renewal, 'date' | 'every'>, today = dayOf()) {
  if (!r.every || r.date >= today) return r.date
  if (r.every === 'week') { const n = Math.ceil(-daysTo(r.date, today) / 7), d = new Date(`${r.date}T12:00:00`); d.setDate(d.getDate() + n * 7); return dayOf(+d) }
  const step = { month: 1, quarter: 3, half: 6, year: 12 }[r.every]; for (let i = 1; ; i++) { const d = addMonths(r.date, i * step); if (d >= today) return d }
}
export type NewRenewal = { id: string; kind: Renewal['kind']; name: string; amount?: number | null; coin?: string; date: string; every?: Renewal['every']; before?: number; file?: string | null }
export async function addRenewal(q: Q, r: NewRenewal) {
  const c = await careOf(q), name = r.name.trim().slice(0, 100); if (name.length < 2) throw new ApiError(400, 'اكتب الاسم'); if (!goodDay(r.date)) throw new ApiError(400, 'التاريخ مش مظبوط. اكتبه زي 2027-03-15')
  const every = r.kind === 'subscription' ? r.every ?? null : null, before = Math.min(90, Math.max(0, Math.round(r.before ?? (r.kind === 'subscription' ? 3 : 30)))); if (!every && r.date < dayOf()) throw new ApiError(400, `التاريخ ده (${r.date}) فات خلاص`)
  const rest = c.renewals.filter(x => x.id !== r.id && !(x.kind === r.kind && flat(x.name) === flat(name) && x.date === r.date)); room(rest, 100)
  const x: Renewal = { id: r.id, kind: r.kind, name, amount: r.amount ?? null, coin: r.coin ?? 'EGP', date: r.date, every, before, file: r.file ?? null, told: '' }; await save(q, { ...c, renewals: [...rest, x] })
  return `تمام، سجلت ${KINDS[x.kind]} "${name}"${x.amount ? ` بـ ${money(x.amount, x.coin)}` : ''}: ${every ? `بيتجدد ${EVERY[every]}، والجاي يوم` : 'بيخلص يوم'} ${nextOn(x)}.${before ? ` هفكرك قبلها بـ ${before} يوم، وفي يومها.` : ' هفكرك في يومها.'}`
}
/** What to say of each one now: once some days before, and once on the day. */
export async function dueRenewals(q: Q, today = dayOf()): Promise<string[]> {
  const c = await careOf(q), out: string[] = []; let changed = false
  for (const r of c.renewals) {
    const on = nextOn(r, today), n = daysTo(on, today), stage = n < 0 ? '' : n === 0 ? 'day' : n <= r.before ? 'soon' : '', key = `${on} ${stage}`; if (!stage || r.told === key) continue
    r.told = key; changed = true; out.push(`${r.kind === 'subscription' ? '🔁' : r.kind === 'warranty' ? '🛡️' : '📄'} ${KINDS[r.kind]} "${r.name}" ${r.every ? 'بيتجدد' : 'بيخلص'} ${n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : `بعد ${n} يوم (${on})`}${r.amount ? `، بـ ${money(r.amount, r.coin)}` : ''}.${r.kind === 'subscription' && n ? ' لو مش محتاجه ألغيه قبلها.' : r.kind === 'warranty' && n ? ' لو فيه أي عيب اتحرك دلوقتي.' : ''}`)
  }
  if (changed) await save(q, c); return out
}
/** What the subscriptions cost in a month, for each currency. */
export const monthly = (l: Renewal[]) => { const m: Record<string, number> = {}; for (const r of l) if (r.amount && r.every) m[r.coin] = (m[r.coin] ?? 0) + r.amount * { week: 52 / 12, month: 1, quarter: 1 / 3, half: 1 / 6, year: 1 / 12 }[r.every]; return Object.entries(m).map(([k, n]) => money(Math.round(n), k)) }
const renewalsText = (c: Care) => { const l = c.renewals.map(r => ({ r, on: nextOn(r) })).sort((a, b) => a.on.localeCompare(b.on)), cost = monthly(c.renewals); return l.length ? `| النوع | الاسم | الميعاد | المبلغ |\n|---|---|---|---|\n${l.map(({ r, on }) => `| ${KINDS[r.kind]} | ${r.name.replace(/\|/g, '/')} | ${on}${daysTo(on) < 0 ? ' (خلص)' : r.every ? ` (${EVERY[r.every]})` : ''} | ${r.amount ? money(r.amount, r.coin) : '-'} |`).join('\n')}${cost.length ? `\n\nاشتراكاتك حوالي ${cost.join(' + ')} في الشهر.` : ''}` : 'لسه مفيش اشتراكات ولا ضمانات. صوّر الفاتورة وقولي "سجل الضمان".' }

// ---------- medicine
const REPEAT = 15 * 60_000, LATE = 3 * 3600_000
const doseAt = (d: string, time: string) => +new Date(`${d}T${time}:00`)
export const daysLeft = (m: Med) => (m.left === null ? null : Math.floor(m.left / (m.each * m.times.length) + 1e-9))
const forWhom = (m: Med) => (m.who ? ` لـ${m.who}` : '')
export type NewMed = { id: string; name: string; who?: string; times: string[]; each?: number; left?: number | null; until?: string | null }
export async function addMed(q: Q, m: NewMed) {
  const c = await careOf(q), name = m.name.trim().slice(0, 80), who = (m.who ?? '').trim().slice(0, 40), times = [...new Set(m.times)].filter(t => hour.safeParse(t).success).sort(), each = m.each ?? 1; if (name.length < 2) throw new ApiError(400, 'اكتب اسم الدوا'); if (!times.length || times.length > 12) throw new ApiError(400, 'اكتب مواعيد الدوا، زي 08:00 و20:00'); if (!(each > 0 && each <= 100)) throw new ApiError(400, 'الجرعة مش مظبوطة'); if (m.until && (!goodDay(m.until) || m.until < dayOf())) throw new ApiError(400, 'آخر يوم في العلاج مش مظبوط')
  const old = c.meds.find(x => x.id === m.id) ?? c.meds.find(x => flat(x.name) === flat(name) && flat(x.who) === flat(who)), rest = c.meds.filter(x => x !== old); room(rest, 40)
  const x: Med = { id: old?.id ?? m.id, name, who, times, each, left: m.left === undefined ? old?.left ?? null : m.left, until: m.until ?? null, since: Date.now(), log: old?.log ?? {}, low: false }; await save(q, { ...c, meds: [...rest, x] }); const n = daysLeft(x)
  return `تمام، ${old ? 'عدّلت' : 'سجلت'} "${name}"${forWhom(x)}: ${each === 1 ? '' : `${each} في المرة، `}الساعة ${times.join(' و')}${x.until ? ` لحد ${x.until}` : ''}.${n === null ? '' : ` اللي معاك يكفي ${n} يوم.`} ${nextText(x)} راجع المواعيد على كلام الدكتور أو الروشتة.`
}
const doses = (m: Med, d: string) => (m.until && d > m.until ? [] : m.times.map(t => ({ key: `${d} ${t}`, at: doseAt(d, t), t })).filter(x => m.log[x.key] !== undefined || x.at >= m.since - 60_000))
export const today = (c: Care, d = dayOf()) => c.meds.flatMap(m => doses(m, d).map(x => ({ ...x, id: m.id, name: m.name, who: m.who, each: m.each, taken: m.log[x.key] === 'taken' }))).sort((a, b) => a.at - b.at)
const yesterday = (now: number) => { const d = new Date(now); d.setDate(d.getDate() - 1); return dayOf(+d) }, tomorrow = (now: number) => { const d = new Date(now); d.setDate(d.getDate() + 1); return dayOf(+d) }
/** When the device has to be awake for the next dose, or to speak again of one not answered. */
export function nextDose(c: Care, now = Date.now()) { const l = c.meds.flatMap(m => [yesterday(now), dayOf(now), tomorrow(now)].flatMap(d => doses(m, d).flatMap(x => { const s = m.log[x.key]; return s === 'taken' ? [] : typeof s === 'number' ? (s > now ? [s] : []) : x.at > now ? [x.at] : [] }))); return l.length ? Math.min(...l) : null }
const nextText = (m: Med) => { const at = nextDose({ prices: [], renewals: [], meds: [m] }); return at === null ? 'مفيش مواعيد جاية ليه.' : `التنبيه الجاي ${dayOf(at) === dayOf() ? 'النهارده' : 'بكرة'} الساعة ${m.times.find(t => doseAt(dayOf(at), t) === at) ?? ''}، وبعدها في كل ميعاد.` }
/** The doses to speak of now. Each is said at its time, and once more after a quarter of an hour if it was not answered. */
export async function dueDoses(q: Q, now = Date.now()) {
  const c = await careOf(q), out: { id: string; key: string; say: string }[] = []; let changed = false
  for (const m of c.meds) for (const x of [...doses(m, yesterday(now)), ...doses(m, dayOf(now))]) {
    const s = m.log[x.key]; if (s === 'taken' || s === 0 || x.at > now || now - x.at > LATE || (typeof s === 'number' && s > now)) continue
    const late = Math.round((now - x.at) / 60_000); m.log[x.key] = s === undefined ? now + REPEAT : 0; changed = true
    out.push({ id: m.id, key: x.key, say: `💊 ${s === undefined ? 'ميعاد' : 'لسه ما علّمتش على'} "${m.name}"${forWhom(m)}: ${m.each === 1 ? 'جرعة' : m.each} الساعة ${x.t}${late > 20 ? ` (فات ${late < 90 ? `${late} دقيقة` : `${Math.round(late / 60)} ساعات`}، ولو مش متأكد تاخدها دلوقتي اسأل الدكتور أو الصيدلي)` : ''}` })
  }
  if (changed) await save(q, c); return out
}
export async function takeDose(q: Q, id: string, key: string, taken: boolean) {
  const c = await careOf(q), m = c.meds.find(x => x.id === id); if (!m || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(key)) throw new ApiError(404, 'الدوا ده مش موجود'); const was = m.log[key] === 'taken'; if (was === taken) return `${m.name}: متسجل خلاص.`
  if (m.left !== null) m.left = Math.max(0, Math.round((m.left + (taken ? -m.each : m.each)) * 1000) / 1000)
  m.log = Object.fromEntries(Object.entries({ ...m.log, [key]: taken ? 'taken' as const : 0 }).sort(([a], [b]) => a.localeCompare(b)).slice(-600)); await save(q, c); const n = daysLeft(m); return taken ? `✅ ${m.name}${n === null ? '' : `، فاضل يكفي ${n} يوم`}` : `شلت العلامة من ${m.name}.`
}
/** "Later" on a dose: spoken of again after these minutes. */
export async function laterDose(q: Q, id: string, key: string, minutes: number) { const c = await careOf(q), m = c.meds.find(x => x.id === id); if (!m || m.log[key] === undefined || m.log[key] === 'taken') return; m.log[key] = Date.now() + minutes * 60_000; await save(q, c) }
/** The dose meant by "I took it": the latest one today whose time has come, or is within the hour. */
export function meant(c: Care, name: string, now = Date.now()) { const l = today(c, dayOf(now)).filter(x => !x.taken && x.at < now + 3600_000), k = flat(name), some = k ? l.filter(x => flat(x.name) === k || (k.length > 2 && flat(x.name).includes(k))) : l; const ids = new Set(some.map(x => x.id)); return ids.size === 1 ? some.at(-1)! : null }
export async function refill(q: Q, id: string, left: number | null) { const c = await careOf(q), m = c.meds.find(x => x.id === id); if (!m) throw new ApiError(404, 'الدوا ده مش موجود'); m.left = left; m.low = false; await save(q, c); const n = daysLeft(m); return `${m.name}: ${n === null ? 'بطلت أعد اللي فاضل.' : `اللي معاك ${left} ويكفي ${n} يوم.`}` }
/** Medicines about to run out, said once until they are filled again. */
export async function lowMeds(q: Q) { const c = await careOf(q), l = c.meds.filter(m => { const n = daysLeft(m); return n !== null && n <= 4 && !m.low && (!m.until || daysTo(m.until) >= n) }); if (!l.length) return []; for (const m of l) m.low = true; await save(q, c); return l.map(m => `💊 "${m.name}"${forWhom(m)} قرب يخلص: فاضل ${m.left} يكفي ${daysLeft(m)} يوم. هات علبة جديدة وقولي معاك كام.`) }
const medsText = (c: Care) => (c.meds.length ? `${c.meds.map(m => { const n = daysLeft(m); return `- 💊 **${m.name}**${forWhom(m)}: ${m.each === 1 ? '' : `${m.each} في المرة، `}الساعة ${m.times.join(' و')}${m.until ? `، لحد ${m.until}` : ''}${n === null ? '' : `، فاضل ${m.left} يكفي ${n} يوم`}` }).join('\n')}\n\nالنهارده: ${today(c).map(x => `${x.taken ? '✅' : '⬜'} ${x.name} ${x.t}`).join('، ') || 'مفيش جرعات'}` : 'لسه مفيش أدوية. قولي "فكرني بدوا الضغط الساعة 8 الصبح و8 بالليل، ومعايا 30 حباية".')

export type Part = 'prices' | 'renewals' | 'meds'
export async function dropCare(q: Q, part: Part, id: string) { const c = await careOf(q), n = (c[part] as { id: string }[]).length; await save(q, { ...c, [part]: (c[part] as { id: string }[]).filter(x => x.id !== id) }); return n !== ((await careOf(q))[part] as unknown[]).length }
/** What the morning says of these. */
export async function careLine(q: Q) { const c = await careOf(q), d = today(c).filter(x => !x.taken), soon = c.renewals.map(r => ({ r, n: daysTo(nextOn(r)) })).filter(x => x.n >= 0 && x.n <= 3); return [d.length ? `💊 أدوية النهارده: ${d.map(x => `${x.name} ${x.t}`).join('، ')}` : '', soon.length ? `🔁 قريب: ${soon.map(({ r, n }) => `${r.name} ${n ? `بعد ${n} يوم` : 'النهارده'}`).join('، ')}` : ''].filter(Boolean).join('\n') }

// ---------- tools
export const S = (description: string, more: object = {}) => ({ type: 'string', description, ...more }), N = (description: string) => ({ type: 'number', description }), act = (l: string[]) => S('', { enum: l }), str = (a: Row, k: string) => (typeof a[k] === 'string' ? String(a[k]).trim() : ''), numb = (a: Row, k: string) => (a[k] === undefined || a[k] === null || a[k] === '' ? undefined : Number.isFinite(Number(a[k])) ? Number(a[k]) : undefined)
export const must = (s: string, why: string) => { if (!s) throw new ApiError(400, why); return s }, money3 = (s: string) => { const c = s.toUpperCase(); return coin.safeParse(c).success ? c : 'EGP' }
export const careTools: Tool[] = [
  tool('متابعة سعر منتج', 'price_watch', "Follow the price of one product from its page in a shop, with no model, and tell the user when it drops: to target or below, or on any drop when there is no target. Use it and not schedule_task or daily_follow for the price of a product with a link. The link must be one the user gave or one just found by a search. Also lists and removes.", { action: act(['add', 'list', 'remove']), url: S('product page'), target: N('the price the user wants'), name: S('for remove: the product name or id') }, ['action'], async (a, x) => {
    const c = await careOf(x.db)
    if (a.action === 'list') return c.prices.map(p => `- [${p.name.replace(/[[\]]/g, '')}](${p.url}): ${money(p.now, p.coin)}${p.target ? `، مستني ${money(p.target, p.coin)}` : ''}، أقل سعر شفته ${money(p.low, p.coin)}${p.why ? ` (${p.why})` : ''}`).join('\n') || 'مش بتابع سعر أي منتج دلوقتي.'
    if (a.action === 'remove') { const p = named(c.prices, must(str(a, 'name'), 'اكتب اسم المنتج')); if (!p) throw new ApiError(400, 'مش بتابع منتج بالاسم ده'); await x.db.tx(q => dropCare(q, 'prices', p.id)); return `بطلت متابعة "${p.name}".` }
    const target = numb(a, 'target'); if (target !== undefined && !(target > 0)) throw new ApiError(400, 'السعر المطلوب مش مظبوط'); return watchPrice(x.p, x.db, x.uid(), must(str(a, 'url'), 'محتاج رابط صفحة المنتج'), target ?? null)
  }, { web: true }),
  tool('الاشتراكات والضمانات', 'renewals', "Subscriptions (with their price and how often they renew), warranties, and papers with an expiry date (passport, licence, contract), kept in this app; the user is reminded some days before and on the day. From a photo of a receipt, take only what is written: for a warranty give bought and months. If the length of the warranty or the date is not written or said, ask, never guess. Also lists and removes.", { action: act(['add', 'list', 'remove']), kind: act(Object.keys(KINDS)), name: S('what it is'), date: S('YYYY-MM-DD: next renewal, or the end'), bought: S('YYYY-MM-DD, for a warranty counted from the purchase'), months: { type: 'integer', description: 'length of the warranty' }, amount: N('price'), currency: S('three letters, EGP by default'), every: act(Object.keys(EVERY)), remind_before: { type: 'integer', description: 'days; 3 for a subscription and 30 for the rest by default' } }, ['action'], (a, x) => x.db.tx(async q => {
    const c = await careOf(q); if (a.action === 'list') return renewalsText(c)
    const name = must(str(a, 'name'), 'اكتب الاسم'); if (a.action === 'remove') { const r = named(c.renewals, name); if (!r) throw new ApiError(400, 'مفيش حاجة متسجلة بالاسم ده'); await dropCare(q, 'renewals', r.id); return `مسحت "${r.name}".` }
    const bought = str(a, 'bought'), months = numb(a, 'months'), end = str(a, 'date') || (goodDay(bought) && months && months > 0 && months <= 600 ? addMonths(bought, Math.round(months)) : ''); if (!end) throw new ApiError(400, 'محتاج تاريخ النهاية، أو تاريخ الشرا ومدة الضمان بالشهور')
    return addRenewal(q, { id: x.uid(), kind: Object.hasOwn(KINDS, str(a, 'kind')) ? str(a, 'kind') as Renewal['kind'] : 'subscription', name, date: end, amount: numb(a, 'amount') ?? null, coin: money3(str(a, 'currency')), every: Object.hasOwn(EVERY, str(a, 'every')) ? str(a, 'every') as Renewal['every'] : null, before: numb(a, 'remind_before') })
  })),
  tool('مواعيد الدوا', 'medicines', "Medicine times of the user or of someone they care for: an alert at each dose, and a count of what is left. Write only the name, times and amount that the user said or that a photographed prescription clearly shows; never suggest or change a dose or a time. When times are missing, ask. Adding a name again replaces its times. Use it and not add_event for medicine.", { action: act(['add', 'taken', 'refill', 'list', 'remove']), name: S('medicine'), who: S('whose, if not the user, like ماما'), times: { type: 'array', items: S('HH:MM, 24 hours') }, each: N('pills in one dose, 1 by default'), left: N('pills they have now'), until: S('YYYY-MM-DD, last day') }, ['action'], (a, x) => x.db.tx(async q => {
    const c = await careOf(q), name = str(a, 'name'); if (a.action === 'list') return medsText(c)
    if (a.action === 'taken') { const d = meant(c, name); if (!d) throw new ApiError(400, name ? `مفيش جرعة مستنية دلوقتي من "${name}"` : 'أنهي دوا؟ اكتب اسمه'); return takeDose(q, d.id, d.key, true) }
    if (a.action === 'add') return addMed(q, { id: x.uid(), name: must(name, 'اكتب اسم الدوا'), who: str(a, 'who'), times: (Array.isArray(a.times) ? a.times : []).map(String).map(s => s.padStart(5, '0')), each: numb(a, 'each'), left: numb(a, 'left'), until: str(a, 'until') || null })
    const m = named(c.meds, must(name, 'اكتب اسم الدوا')); if (!m) throw new ApiError(400, 'مفيش دوا متسجل بالاسم ده'); if (a.action === 'remove') { await dropCare(q, 'meds', m.id); return `مسحت "${m.name}" ومش هفكرك بيه تاني.` }
    const left = numb(a, 'left'); if (left === undefined || left < 0 || left > 10_000) throw new ApiError(400, 'معاك كام حباية دلوقتي؟'); return refill(q, m.id, left)
  })) ]

/** Short plain orders for these, answered with no model. */
export function careAsk(text: string): { tool: string; args: Row } | null {
  if (text.length > 700) return null
  const links = text.match(/https?:\/\/[^\s<>"'،]+/g) ?? [], s = text.replace(/https?:\/\/[^\s<>"'،]+/g, ' ').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\u064b-\u0652]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!؟?]+$/, '').trim()
  if (links.length === 1 && s.length < 140 && (/(?<!\p{L})(?:تابع|راقب)\S* .{0,20}سعر/u.test(s) || (/(?<!\p{L})(?:نبهني|بلغني|عرفني|قولي)(?!\p{L})/u.test(s) && /(?<!\p{L})(?:نزل|ينزل|رخص|يرخص|وصل|يوصل|قل|يقل|بقى|يبقى)(?!\p{L})/u.test(s)))) { const l = s.match(/\d[\d.,]*/g) ?? [], target = l.length === 1 ? amountOf(l[0]) : null; return l.length > 1 || /%|في المي[ةه]|نص/.test(s) ? null : { tool: 'price_watch', args: { action: 'add', url: links[0], ...(target ? { target } : {}) } } }
  if (links.length || text.length > 80) return null
  const show = '^(?:(?:[اأإ]?عرض|وريني|هات|هاتلي|شوف|[اأإ]يه)(?: لي)? )?'
  if (new RegExp(`${show}(?:كل )?(?:اشتراكاتي|ضماناتي|الاشتراكات والضمانات)$`).test(s)) return { tool: 'renewals', args: { action: 'list' } }
  if (new RegExp(`${show}(?:مواعيد )?(?:أدويتي|ادويتي|الأدوية بتاعتي|الادوية بتاعتي)(?: النهارد[ةه])?$`).test(s)) return { tool: 'medicines', args: { action: 'list' } }
  if (new RegExp(`${show}(?:الأسعار|الاسعار|المنتجات) اللي (?:بتابعها|بتتابعها)$`).test(s)) return { tool: 'price_watch', args: { action: 'list' } }
  return null
}
/** "I took the medicine": known only when one dose is waiting. */
export async function doseTaken(q: Q, text: string) { const m = text.trim().replace(/[.!]+$/, '').match(/^(?:[اأ]?خ[دذ]ت|[اأ]خدت)\s+(?:(?:ال)?(?:دوا|دواء|علاج|حباي[ةه]|جرع[ةه])(?:\s+بتاع)?\s*)?(.{0,60})$/); if (!m) return null; const c = await careOf(q); if (!c.meds.length) return null; const d = meant(c, m[1]); return d ? { tool: 'medicines', args: { action: 'taken', name: d.name } as Row } : null }
export const CARE = /سعر|اشتراك|ضمان|بيتجدد|هيخلص|صلاحي[ةه]|جواز|رخص[ةه]|دوا(?!\p{L}{2})|دواء|[أا]دوي[ةه]|علاج|حباي|جرع[ةه]|روشت|برشام|\b(?:price|subscription|warranty|expir\w*|renew\w*|medicine|pills?|dose|passport)\b/iu
export const CARE_NOTE = 'متابعة سعر منتج برابطه بـ price_watch، والاشتراكات والضمانات وتواريخ انتهاء المستندات بـ renewals، ومواعيد الأدوية بـ medicines. نفّذ بيهم ومش بـ schedule_task. المواعيد والجرعات والتواريخ زي ما اتقالت أو اتكتبت بالظبط، والناقص اسأل عنه.'
