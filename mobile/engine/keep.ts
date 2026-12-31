import { z } from 'zod'
import { act, addMonths, daysTo, goodDay, money, must, N, named, room, S } from './care'
import type { Q } from './db'
import { tool } from './desk'
import { flat } from './find'
import { dayOf } from './life'
import { gold, karat, rates } from './live'
import { ApiError, type Platform, type Row } from './platform'
import { dayz } from './side'
import type { Tool } from './tools'

// What a home keeps in mind, with no model: what is owed, a saving goal, home bills, upkeep, occasions, zakat and the daily wird.
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/), hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), pair = z.array(z.tuple([day, z.number()]))
export const DUES = { loan: 'قسط', circle: 'جمعية', owe: 'سلفة عليك', lent: 'سلفة ليك' } as const
export const BILLS = { electricity: 'الكهربا', water: 'المية', gas: 'الغاز', internet: 'النت', phone: 'التليفون', other: 'فاتورة تانية' } as const
/** For a loan or a circle the amount is of one payment, a month apart from `date`, and `paid` counts them. For a debt the amount is the whole, and `paid` is money. */
const due = z.object({ id: z.string(), kind: z.enum(['loan', 'circle', 'owe', 'lent']), name: z.string(), amount: z.number(), coin: z.string(), date: day.nullable(), count: z.number(), paid: z.number(), turn: z.number().nullable(), got: z.boolean(), told: z.string(), toldTurn: z.string() })
const goal = z.object({ id: z.string(), name: z.string(), target: z.number(), coin: z.string(), by: day.nullable(), log: pair, told: z.string() })
const bill = z.object({ id: z.string(), kind: z.enum(['electricity', 'water', 'gas', 'internet', 'phone', 'other']), month: z.string(), amount: z.number().nullable(), coin: z.string(), reading: z.number().nullable() })
const job = z.object({ id: z.string(), thing: z.string(), job: z.string(), last: day, at: z.number().nullable(), months: z.number().nullable(), km: z.number().nullable(), log: z.array(z.object({ day, cost: z.number().nullable(), km: z.number().nullable() })), told: z.string() })
const occasion = z.object({ id: z.string(), name: z.string(), what: z.string(), md: z.string(), year: z.number().nullable(), before: z.number(), budget: z.number().nullable(), told: z.string() })
const sums = z.object({ cash: z.number(), g24: z.number(), g21: z.number(), g18: z.number(), trade: z.number(), owed: z.number(), debts: z.number() })
const NOTHING = { cash: 0, g24: 0, g21: 0, g18: 0, trade: 0, owed: 0, debts: 0 }, WIRD = { morning: null, evening: null, quran: null, pages: 2, page: 0, ends: 0, days: {}, told: [] }
const keep = z.object({ dues: z.array(due).default([]), goals: z.array(goal).default([]), bills: z.array(bill).default([]), jobs: z.array(job).default([]), km: z.record(z.string(), z.number()).default({}), occasions: z.array(occasion).default([]), zakat: z.object({ sums, on: day.nullable(), told: z.string() }).default({ sums: NOTHING, on: null, told: '' }),
  wird: z.object({ morning: hour.nullable(), evening: hour.nullable(), quran: hour.nullable(), pages: z.number(), /** The last page read, of 604. */ page: z.number(), ends: z.number(), days: z.record(z.string(), z.array(z.enum(['morning', 'evening', 'quran']))), told: z.array(z.string()) }).default(WIRD) })
export type Keep = z.infer<typeof keep>; export type Due = z.infer<typeof due>; export type Goal = z.infer<typeof goal>; export type HomeBill = z.infer<typeof bill>; export type Job = z.infer<typeof job>; export type Occasion = z.infer<typeof occasion>; export type Sums = z.infer<typeof sums>; export type Wird = 'morning' | 'evening' | 'quran'
export const keepOf = async (q: Q): Promise<Keep> => { let j: unknown = {}; try { j = JSON.parse((await q.one<{ v: string }>("select v from setting where k = 'keep'"))?.v ?? '{}') } catch { /* starts empty */ } const r = keep.safeParse(j); return r.success ? r.data : keep.parse({}) }
const save = (q: Q, k: Keep) => q.run("insert into setting (k, v) values ('keep', ?) on conflict (k) do update set v = excluded.v", JSON.stringify(k))
const later = (d: string, n: number) => { const t = new Date(`${d}T12:00:00`); t.setDate(t.getDate() + n); return dayOf(+t) }, round = (n: number) => Math.round(n * 100) / 100, dated = (d: string, what = 'التاريخ') => { if (!goodDay(d)) throw new ApiError(400, `${what} مش مظبوط. اكتبه زي 2027-03-15`); return d }
const inDays = (n: number, on: string) => (n < 0 ? `فات من ${dayz(-n)}` : n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : `بعد ${dayz(n)} (${on})`), cell = (s: string) => s.replace(/\|/g, '/')

// ---------- what is owed, either way
const timed = (d: Due) => d.kind === 'loan' || d.kind === 'circle'
export const dueLeft = (d: Due) => round(timed(d) ? (d.count - d.paid) * d.amount : d.amount - d.paid)
export const nextPay = (d: Due) => (dueLeft(d) <= 0 ? null : timed(d) ? addMonths(d.date!, d.paid) : d.date)
/** The day the person's own turn in a circle comes. */
export const turnOn = (d: Due) => (d.kind === 'circle' && d.turn && !d.got ? addMonths(d.date!, d.turn - 1) : null)
export const dueDone = (d: Due) => dueLeft(d) <= 0 && !turnOn(d)
export function dueTotals(k: Keep, today = dayOf()) {
  const coins = [...new Set(k.dues.map(d => d.coin))], month = today.slice(0, 7), sum = (f: (d: Due) => number) => coins.map(c => [c, k.dues.filter(d => d.coin === c).reduce((n, d) => n + f(d), 0)] as const).filter(x => x[1] > 0).map(([c, n]) => money(round(n), c)).join(' + ')
  return { owe: sum(d => (d.kind === 'loan' || d.kind === 'owe' ? dueLeft(d) : 0)), lent: sum(d => (d.kind === 'lent' ? dueLeft(d) : 0)), month: sum(d => { const n = nextPay(d); return timed(d) && n && n.slice(0, 7) <= month ? d.amount : 0 }) }
}
const duesText = (k: Keep) => {
  const l = k.dues.filter(d => !dueDone(d)).sort((a, b) => (nextPay(a) ?? '9').localeCompare(nextPay(b) ?? '9')), t = dueTotals(k); if (!l.length) return 'مفيش أقساط ولا جمعيات ولا سلف متسجلة. قولي "عليا قسط الموبايل 1200 كل شهر، 10 أقساط، أولهم 2027-01-05".'
  return `| النوع | الاسم | الدفعة الجاية | المبلغ | الفاضل |\n|---|---|---|---|---|\n${l.map(d => `| ${DUES[d.kind]} | ${cell(d.name)}${turnOn(d) ? ` (دورك ${turnOn(d)})` : ''} | ${nextPay(d) ?? '-'} | ${timed(d) ? money(d.amount, d.coin) : '-'} | ${money(dueLeft(d), d.coin)}${timed(d) ? ` (${d.count - d.paid} من ${d.count})` : ''} |`).join('\n')}\n\n${[t.owe && `عليك: ${t.owe}`, t.lent && `ليك: ${t.lent}`, t.month && `المطلوب الشهر ده: ${t.month}`].filter(Boolean).join('، ')}.`
}

// ---------- the saving goal
export const savedOf = (g: Goal) => round(g.log.reduce((n, x) => n + x[1], 0))
/** What is to be put aside each month to be there on time. */
export const eachMonth = (g: Goal, today = dayOf()) => { const left = g.target - savedOf(g); return left <= 0 ? 0 : g.by ? Math.ceil(left / Math.max(1, Math.ceil(daysTo(g.by, today) / 30.44))) : null }
/** Where the money went in the last three whole months, and what a fifth off the biggest parts gives. */
export async function spendTip(q: Q, coin: string, now = new Date()) {
  const a = +new Date(now.getFullYear(), now.getMonth() - 3, 1), b = +new Date(now.getFullYear(), now.getMonth(), 1), rows = await q.all<{ amount: number; category: string; at: number }>('select amount, category, at from expense where currency = ? and at >= ? and at < ?', coin, a, b), months = new Set(rows.map(r => dayOf(r.at).slice(0, 7))).size; if (!months) return ''
  const by: Record<string, number> = {}; for (const r of rows) by[r.category] = (by[r.category] ?? 0) + r.amount / months; const top = Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 3), all = Object.values(by).reduce((n, v) => n + v, 0)
  return `بتصرف حوالي ${money(Math.round(all), coin)} في الشهر، وأكبرها ${top.map(([k, v]) => `${k} ${money(Math.round(v), coin)}`).join('، ')}. لو قللت خُمس دول توفر حوالي ${money(Math.round(top.reduce((n, x) => n + x[1], 0) / 5), coin)} في الشهر.`
}
const goalText = (g: Goal) => { const s = savedOf(g), n = eachMonth(g); return `🎯 **${g.name}**: ${money(s, g.coin)} من ${money(g.target, g.coin)} (${Math.min(100, Math.floor(s / g.target * 100))}%)${n === 0 ? '. وصلت 🎉' : n ? `، محتاج ${money(n, g.coin)} في الشهر لحد ${g.by}` : `، فاضل ${money(round(g.target - s), g.coin)}`}` }

// ---------- home bills
/** A bill beside the ones before it: the amount and, with two readings, what was used. */
export function billBeside(l: HomeBill[], b: HomeBill) {
  const before = l.filter(x => x.kind === b.kind && x.coin === b.coin && x.month < b.month).sort((x, y) => y.month.localeCompare(x.month)), had = before.filter(x => x.amount !== null).slice(0, 3), usual = had.length ? had.reduce((n, x) => n + x.amount!, 0) / had.length : null, prev = before.find(x => x.reading !== null)
  return { usual: usual && round(usual), up: usual && b.amount !== null ? Math.round((b.amount / usual - 1) * 100) : null, used: prev && b.reading !== null && b.reading >= prev.reading! ? round(b.reading - prev.reading!) : null, since: prev?.month ?? null }
}
const billSay = (l: HomeBill[], b: HomeBill) => { const x = billBeside(l, b); return `${BILLS[b.kind]} ${b.month}${b.amount !== null ? `: ${money(b.amount, b.coin)}` : ''}${b.reading !== null ? `، القراية ${b.reading}` : ''}${x.used !== null ? `، استهلاك ${x.used} من ${x.since}` : ''}${x.up !== null ? `، ${x.up > 0 ? `أعلى ${x.up}%` : x.up < 0 ? `أقل ${-x.up}%` : 'زي'} ${x.up ? 'من' : ''} متوسط اللي قبلها (${money(x.usual!, b.coin)})`.replace('  ', ' ') : ''}` }

// ---------- upkeep
export const jobOn = (j: Job) => (j.months ? addMonths(j.last, j.months) : null)
/** Kilometres left, when the car's counter is known. */
export const jobKm = (k: Keep, j: Job) => (j.km && j.at !== null && k.km[flat(j.thing)] !== undefined ? j.at + j.km - k.km[flat(j.thing)] : null)
const jobText = (k: Keep, j: Job) => { const on = jobOn(j), left = jobKm(k, j), cost = j.log.reduce((n, x) => n + (x.cost ?? 0), 0); return `- 🔧 **${j.job}** (${j.thing}): آخر مرة ${j.last}${on ? `، الجاية ${inDays(daysTo(on), on)}` : ''}${left !== null ? (left > 0 ? `، فاضل ${left.toLocaleString('en-US')} كم` : `، عدّت بـ ${(-left).toLocaleString('en-US')} كم`) : ''}${cost ? `، صرفت عليها ${money(cost, 'EGP')}` : ''}` }

// ---------- occasions
export const nextOccasion = (o: Pick<Occasion, 'md'>, today = dayOf()) => { const y = +today.slice(0, 4), at = (n: number) => { const d = `${n}-${o.md}`; return goodDay(d) ? d : `${n}-02-28` }; return at(y) >= today ? at(y) : at(y + 1) }
const wish = (o: Occasion) => (/ميلاد/.test(o.what) ? `كل سنة وانت طيب يا ${o.name} 🎂 ربنا يديك الصحة والسعادة ويحقق كل اللي بتتمناه.` : /جواز|زواج|خطوب/.test(o.what) ? `كل سنة وانتوا طيبين يا ${o.name} 💐 ربنا يديم بينكم المودة والفرحة.` : `كل سنة وانت طيب يا ${o.name} 🌷 ينعاد عليك بالخير والصحة.`)
const occasionText = (o: Occasion) => { const on = nextOccasion(o); return `- 🎉 ${o.what} **${o.name}**: ${inDays(daysTo(on), on)}${o.year ? `، ${+on.slice(0, 4) - o.year} سنة` : ''}` }

// ---------- zakat: 85 grams of 21 karat gold, a quarter of a tenth (Dar al-Ifta al-Misriyyah)
export function zakatOf(s: Sums, gram24: number) { const total = round(Math.max(0, s.cash + s.trade + s.owed - s.debts + karat(gram24, 24) * s.g24 + karat(gram24, 21) * s.g21 + karat(gram24, 18) * s.g18)), least = round(karat(gram24, 21) * 85); return { total, least, due: total >= least ? round(total * 0.025) : 0 } }
export const ZAKAT_NOTE = 'النصاب 85 جرام دهب عيار 21 ومرور سنة هجرية، والنسبة 2.5%، حسب [دار الإفتاء المصرية](https://www.dar-alifta.org/ar/fatwa/details/11653). دهب الزينة اللي بيتلبس فيه خلاف، فضيفه لو بتاخد بالرأي اللي بيوجب زكاته. سعر الدهب عالمي استرشادي، وأي حالة خاصة اسأل فيها دار الإفتاء.'
export async function zakatNow(p: Platform, s: Sums) { const [g, r] = await Promise.all([gold(p), rates(p)]), gram = g.gram * r.rates.EGP / r.rates.USD; return { ...zakatOf(s, gram), gram21: round(karat(gram, 21)) } }

// ---------- the wird
export const WIRDS = { morning: 'أذكار الصباح', evening: 'أذكار المساء', quran: 'ورد القرآن' } as const, PAGES = 604
const wirdKinds = Object.keys(WIRDS) as Wird[]
/** Days in a row with everything that was asked for done. Today may still be open. */
export function wirdStreak(w: Keep['wird'], today = dayOf()) { const want = wirdKinds.filter(k => w[k]), full = (d: string) => want.length > 0 && want.every(k => w.days[d]?.includes(k)); let n = 0; for (let i = full(today) ? 0 : 1; full(later(today, -i)); i++) n++; return n }
/** Days to the end of the Quran at this pace. */
export const wirdEnds = (w: Keep['wird']) => Math.ceil((PAGES - w.page) / w.pages)
const wirdText = (w: Keep['wird'], today = dayOf()) => { const on = wirdKinds.filter(k => w[k]); return on.length ? `${on.map(k => `- ${w.days[today]?.includes(k) ? '✅' : '⬜'} ${WIRDS[k]} ${w[k]}${k === 'quran' ? ` (من صفحة ${w.page + 1}، ${w.pages} صفحات، والختمة بعد ${dayz(wirdEnds(w))})` : ''}`).join('\n')}${wirdStreak(w) > 1 ? `\n\n${dayz(wirdStreak(w))} ورا بعض 🔥` : ''}` : 'لسه مفيش ورد. قولي "فكرني بأذكار الصباح الساعة 6 والمساء 5 العصر، وصفحتين قرآن الساعة 9 بالليل".' }
const wirdAt = (w: Keep['wird'], d: string) => wirdKinds.flatMap(k => (w[k] && !w.days[d]?.includes(k) ? [{ k, at: +new Date(`${d}T${w[k]}:00`), key: `${d} ${k}` }] : []))
export const nextWird = (k: Keep, now = Date.now()) => { const l = [dayOf(now), later(dayOf(now), 1)].flatMap(d => wirdAt(k.wird, d)).filter(x => x.at > now).map(x => x.at); return l.length ? Math.min(...l) : null }

// ---------- what is said by itself
/** `press` is what a button under it in Telegram does. */
export type Say = { say: string; press?: { title: string; data: string } }
/** The wird at its hour: once, and not when it is hours late. */
export async function dueWird(q: Q, now = Date.now()): Promise<Say[]> {
  const k = await keepOf(q), w = k.wird, d = dayOf(now), l = wirdAt(w, d).filter(x => x.at <= now && now - x.at < 3 * 3600_000 && !w.told.includes(x.key)); if (!l.length) return []
  w.told = [...w.told, ...l.map(x => x.key)].slice(-12); await save(q, k)
  return l.map(x => ({ say: x.k === 'quran' ? `📖 ورد القرآن: من صفحة ${w.page + 1} لـ ${Math.min(PAGES, w.page + w.pages)}` : `🤲 ميعاد ${WIRDS[x.k]}`, press: { title: 'تم ✅', data: `kw:${x.k}:${d.replace(/-/g, '')}` } }))
}
export async function dueKeep(q: Q, today = dayOf()): Promise<Say[]> {
  const k = await keepOf(q), out: Say[] = [], tell = <F extends string>(x: { [P in F]: string }, f: F, key: string, s: Say) => { if (x[f] === key) return; (x as Record<string, string>)[f] = key; out.push(s) }
  for (const d of k.dues) {
    const on = nextPay(d), n = on ? daysTo(on, today) : null, turn = turnOn(d), m = turn ? daysTo(turn, today) : null
    if (on && n !== null && n <= 2) tell(d, 'told', `${on} ${n < 0 ? 'late' : n === 0 ? 'day' : 'soon'}`, { say: d.kind === 'lent' ? `💰 ${d.name}: ليك ${money(dueLeft(d), d.coin)}، ميعادها ${inDays(n, on)}.` : `💳 ${d.kind === 'owe' ? `سلفة ${d.name}` : `${DUES[d.kind]} ${d.name}`}: ${money(timed(d) ? d.amount : dueLeft(d), d.coin)}، ميعادها ${inDays(n, on)}.`, press: { title: d.kind === 'lent' ? 'رجعت ✅' : 'دفعتها ✅', data: `kd:${d.id}:${d.paid}` } })
    if (turn && m !== null && m <= 3) tell(d, 'toldTurn', `${turn} ${m <= 0 ? 'day' : 'soon'}`, { say: `🤝 دورك في جمعية ${d.name} ${inDays(m, turn)}: هتقبض ${money(d.amount * d.count, d.coin)}.` })
  }
  for (const g of k.goals) { const n = eachMonth(g, today), month = today.slice(0, 7); if (n && +today.slice(8) <= 5) tell(g, 'told', month, { say: `🎯 ${g.name}: حوّش ${money(n, g.coin)} الشهر ده. معاك ${money(savedOf(g), g.coin)} من ${money(g.target, g.coin)}.` }) }
  for (const j of k.jobs) { const on = jobOn(j), n = on ? daysTo(on, today) : null, km = jobKm(k, j), stage = (n !== null && n <= 0) || (km !== null && km <= 0) ? 'now' : (n !== null && n <= 7) || (km !== null && km <= 500) ? 'soon' : ''; if (stage) tell(j, 'told', `${j.last} ${stage}`, { say: `🔧 ${j.job} (${j.thing}) ${stage === 'now' ? 'ميعادها جه' : 'قربت'}${on ? `: ${inDays(n!, on)}` : ''}${km !== null ? `${on ? '، ' : ': '}${km > 0 ? `فاضل ${km} كم` : `عدّت بـ ${-km} كم`}` : ''}.` }) }
  for (const o of k.occasions) { const on = nextOccasion(o, today), n = daysTo(on, today); if (n <= o.before) tell(o, 'told', `${on} ${n ? 'soon' : 'day'}`, { say: n ? `🎁 ${o.what} ${o.name} ${inDays(n, on)}${o.year ? ` (${+on.slice(0, 4) - o.year} سنة)` : ''}. قولي "اقترح هدية لـ${o.name}${o.budget ? ` في حدود ${o.budget}` : ''}".` : `🎉 النهارده ${o.what} ${o.name}. تهنئة جاهزة تنسخها:\n${wish(o)}` }) }
  if (k.zakat.on) { const n = daysTo(k.zakat.on, today); if (n <= 7) tell(k.zakat, 'told', `${k.zakat.on} ${n <= 0 ? 'day' : 'soon'}`, { say: `🕌 ميعاد زكاة المال ${inDays(n, k.zakat.on)}. افتح "حاسبة الزكاة" واحسبها بسعر الدهب وقتها.` }); if (n < -3) k.zakat.on = later(k.zakat.on, 354) } // shortcut: a lunar year is taken as 354 days, a day may slip every few years
  if (out.length || k.zakat.on !== (await keepOf(q)).zakat.on) await save(q, k); return out
}
export async function keepLine(q: Q) {
  const k = await keepOf(q), pay = k.dues.map(d => ({ d, on: nextPay(d) })).filter(x => x.on && daysTo(x.on) <= 3), cheer = k.occasions.filter(o => daysTo(nextOccasion(o)) <= 1)
  return [pay.length ? `💳 دفعات قريبة: ${pay.map(({ d, on }) => `${d.name} ${money(timed(d) ? d.amount : dueLeft(d), d.coin)} ${inDays(daysTo(on!), on!)}`).join('، ')}` : '', cheer.length ? `🎉 ${cheer.map(o => `${o.what} ${o.name} ${inDays(daysTo(nextOccasion(o)), nextOccasion(o))}`).join('، ')}` : ''].filter(Boolean).join('\n')
}

// ---------- one way in, for the screens and for the agent
const n = z.number().finite().min(0).max(1e12), name = z.string().trim().max(100), coin = z.string().regex(/^[A-Z]{3}$/), whole = z.number().int().min(0).max(10_000_000)
export const SHAPES = {
  dues: z.object({ action: z.enum(['add', 'pay', 'got', 'list', 'remove']), kind: z.enum(['loan', 'circle', 'owe', 'lent']), name, amount: n, currency: coin, date: z.string(), count: whole, paid: n, turn: whole, was: n }),
  goals: z.object({ action: z.enum(['add', 'save', 'list', 'remove']), name, target: n, amount: z.number().finite().min(-1e12).max(1e12), currency: coin, by: z.string() }),
  bills: z.object({ action: z.enum(['add', 'list', 'remove']), kind: z.enum(['electricity', 'water', 'gas', 'internet', 'phone', 'other']), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), amount: n, currency: coin, reading: n, name }),
  jobs: z.object({ action: z.enum(['add', 'done', 'km', 'list', 'remove']), thing: name, name, date: z.string(), months: whole, every_km: whole, km: whole, cost: n }),
  occasions: z.object({ action: z.enum(['add', 'list', 'remove']), name, what: name, date: z.string(), before: whole, budget: n }),
  zakat: z.object({ action: z.enum(['count', 'remind', 'stop']), cash: n, g24: n, g21: n, g18: n, trade: n, owed: n, debts: n, on: z.string() }),
  wird: z.object({ action: z.enum(['set', 'done', 'undo', 'list']), what: z.enum(['morning', 'evening', 'quran']), morning: z.string(), evening: z.string(), quran: z.string(), pages: whole, page: whole }) }
export type Part = keyof typeof SHAPES
/** Only the action is a must here; each action asks for what it lacks. */
export const shapeOf = (part: Part) => { const s = SHAPES[part] as z.ZodObject<z.ZodRawShape>; return s.partial().required({ action: true }).strict() }
type In = { action: string } & Partial<Record<'kind' | 'name' | 'currency' | 'date' | 'by' | 'month' | 'thing' | 'what' | 'on' | 'morning' | 'evening' | 'quran', string> & Record<'amount' | 'count' | 'paid' | 'turn' | 'was' | 'target' | 'reading' | 'months' | 'every_km' | 'km' | 'cost' | 'before' | 'budget' | 'cash' | 'g24' | 'g21' | 'g18' | 'trade' | 'owed' | 'debts' | 'pages' | 'page', number>>
const one = <T extends { id: string; name: string }>(l: T[], key: string | undefined, what: string) => { const x = named(l, must(key ?? '', 'اكتب الاسم')); if (!x) throw new ApiError(404, `مفيش ${what} بالاسم ده`); return x }, put = <T extends { id: string }>(l: T[], x: T, most: number) => { const rest = l.filter(y => y.id !== x.id); room(rest, most); return [...rest, x] }
const most = (v: number | undefined, why: string) => { if (!v || !(v > 0)) throw new ApiError(400, why); return v }

export async function keepDo(q: Q, part: Exclude<Part, 'zakat'>, a: In, id: string): Promise<string> {
  const k = await keepOf(q), label = (a.name ?? '').trim(), cur = a.currency ?? 'EGP', today = dayOf(), done = async (s: string) => { await save(q, k); return s }
  if (part === 'dues') {
    if (a.action === 'list') return duesText(k)
    if (a.action === 'add') {
      const kind = (a.kind ?? 'loan') as Due['kind'], amount = most(a.amount, 'المبلغ كام؟'), many = kind === 'loan' || kind === 'circle', count = many ? most(a.count, kind === 'loan' ? 'كام قسط؟' : 'كام واحد في الجمعية؟') : 1; if (label.length < 2) throw new ApiError(400, 'اكتب الاسم'); if (many && count > 600) throw new ApiError(400, 'العدد كبير زيادة')
      const date = a.date ? dated(a.date) : null; if (many && !date) throw new ApiError(400, 'أول دفعة كانت أو هتبقى يوم كام؟'); if (kind === 'circle' && a.turn !== undefined && (a.turn < 1 || a.turn > count)) throw new ApiError(400, `دورك لازم يبقى من 1 لـ ${count}`)
      const paid = a.paid ?? 0; if (paid > (many ? count : amount) || (many && !Number.isInteger(paid))) throw new ApiError(400, many ? 'عدد اللي اتدفع أكبر من العدد كله' : 'اللي اتدفع أكبر من المبلغ')
      const x: Due = { id, kind, name: label, amount, coin: cur, date, count, paid, turn: kind === 'circle' ? a.turn ?? null : null, got: false, told: '', toldTurn: '' }, on = nextPay(x), turn = turnOn(x); k.dues = put(k.dues, x, 100)
      return done(`تمام، سجلت ${DUES[kind]} "${label}": ${many ? `${money(amount, cur)} كل شهر، فاضل ${count - paid} من ${count}` : money(dueLeft(x), cur)}${on ? `، الجاي ${on}` : ''}.${turn ? ` دورك ${turn} وهتقبض ${money(amount * count, cur)}.` : ''}${on ? ' هفكرك قبلها بيومين وفي يومها.' : ''}`)
    }
    const d = one(k.dues, a.name, 'قسط ولا سلفة ولا جمعية'); if (a.action === 'remove') { k.dues = k.dues.filter(x => x !== d); return done(`مسحت "${d.name}".`) }
    if (a.action === 'got') { if (d.kind !== 'circle') throw new ApiError(400, 'ده مش جمعية'); d.got = true; return done(`مبروك، قبضت ${money(d.amount * d.count, d.coin)} من جمعية ${d.name}.`) }
    // A press on an older reminder changes nothing.
    if (a.was !== undefined && a.was !== d.paid) return `${d.name}: متسجلة خلاص.`
    if (dueLeft(d) <= 0) return `${d.name}: خلصت خلاص ✅`; const by = timed(d) ? Math.round(a.count ?? 1) : a.amount ?? dueLeft(d); if (!(by > 0) || by > (timed(d) ? d.count - d.paid : dueLeft(d))) throw new ApiError(400, `الفاضل ${timed(d) ? `${d.count - d.paid} دفعة` : money(dueLeft(d), d.coin)} بس`)
    d.paid = round(d.paid + by); const on = nextPay(d); return done(`✅ ${d.name}: ${dueLeft(d) <= 0 ? 'خلصت كلها 🎉' : `فاضل ${money(dueLeft(d), d.coin)}${timed(d) ? ` (${d.count - d.paid} دفعة)` : ''}${on ? `، الجاية ${on}` : ''}`}.`)
  }
  if (part === 'goals') {
    if (a.action === 'list') return k.goals.length ? `${k.goals.map(goalText).join('\n')}\n\n${await spendTip(q, k.goals[0].coin)}`.trim() : 'لسه مفيش هدف. قولي "عايز أحوش 20 ألف لحد شهر 6".'
    if (a.action === 'add') { if (label.length < 2) throw new ApiError(400, 'بتحوش لإيه؟'); const by = a.by ? dated(a.by) : null; if (by && by <= today) throw new ApiError(400, 'الميعاد ده فات'); const old = k.goals.find(x => x.id === id || flat(x.name) === flat(label)), g: Goal = { id: old?.id ?? id, name: label, target: most(a.target, 'عايز تحوش كام؟'), coin: cur, by, log: old?.log ?? (a.amount && a.amount > 0 ? [[today, a.amount]] : []), told: '' }; k.goals = put(k.goals, g, 20); return done(`${goalText(g)}\n\n${await spendTip(q, cur)}`.trim()) }
    const g = a.action === 'save' && !a.name && k.goals.length === 1 ? k.goals[0] : one(k.goals, a.name, 'هدف'); if (a.action === 'remove') { k.goals = k.goals.filter(x => x !== g); return done(`مسحت هدف "${g.name}".`) }
    if (!a.amount) throw new ApiError(400, 'حوشت كام؟'); if (savedOf(g) + a.amount < 0) throw new ApiError(400, `معاك ${money(savedOf(g), g.coin)} بس`); g.log = [...g.log, [today, a.amount] as [string, number]]; if (g.log.length > 400) g.log = [[g.log[0][0], g.log[0][1] + g.log[1][1]], ...g.log.slice(2)]; return done(goalText(g))
  }
  if (part === 'bills') {
    if (a.action === 'list') return k.bills.length ? [...k.bills].sort((x, y) => y.month.localeCompare(x.month)).slice(0, 24).map(b => `- ${billSay(k.bills, b)}`).join('\n') : 'لسه مفيش فواتير. صوّر فاتورة الكهربا أو المية أو الغاز وقولي "سجلها".'
    if (a.action === 'remove') { const n = k.bills.length; k.bills = k.bills.filter(b => (a.name ? b.id !== a.name : !(b.kind === a.kind && b.month === a.month))); if (n === k.bills.length) throw new ApiError(404, 'الفاتورة دي مش متسجلة'); return done('مسحت الفاتورة.') }
    if (!a.kind) throw new ApiError(400, 'فاتورة إيه؟ كهربا ولا مية ولا غاز؟'); if (a.amount === undefined && a.reading === undefined) throw new ApiError(400, 'اكتب المبلغ أو قراية العداد')
    const old = k.bills.find(b => b.kind === a.kind && b.month === (a.month ?? today.slice(0, 7)) && a.kind !== 'other'), b: HomeBill = { id: old?.id ?? id, kind: a.kind as HomeBill['kind'], month: a.month ?? today.slice(0, 7), amount: a.amount ?? old?.amount ?? null, coin: cur, reading: a.reading ?? old?.reading ?? null }, up = billBeside(k.bills, b).up; k.bills = put(k.bills, b, 600)
    return done(`${up !== null && up >= 25 ? '⚠️' : '🧾'} ${billSay(k.bills, b)}.${up !== null && up >= 25 ? ' زيادة كبيرة: راجع القراية، والأجهزة اللي شغالة طول اليوم، وأي تسريب.' : ''}`)
  }
  if (part === 'jobs') {
    const thing = (a.thing ?? '').trim(); if (a.action === 'list') return k.jobs.length ? k.jobs.map(j => jobText(k, j)).join('\n') : 'لسه مفيش صيانة متسجلة. قولي "غيرت زيت العربية النهارده على 85000 كم، كل 10000 كم أو 6 شهور".'
    const seen = (t: string, km: number) => { const f = flat(t); k.km[f] = Math.max(k.km[f] ?? 0, km) }
    if (a.action === 'km') { if (thing.length < 2) throw new ApiError(400, 'أنهي عربية؟'); most(a.km, 'العداد كام دلوقتي؟'); k.km[flat(thing)] = a.km!; const l = k.jobs.filter(j => flat(j.thing) === flat(thing) && jobKm(k, j) !== null); return done(`عداد ${thing}: ${a.km!.toLocaleString('en-US')} كم.${l.length ? `\n${l.map(j => jobText(k, j)).join('\n')}` : ''}`) }
    const jobs = k.jobs.map(j => ({ ...j, name: j.job })), last = a.date ? dated(a.date) : today; if (last > today) throw new ApiError(400, 'تاريخ آخر مرة لسه ما جاش')
    if (a.action === 'add') { if (label.length < 2 || thing.length < 2) throw new ApiError(400, 'اكتب الجهاز أو العربية، والصيانة نفسها'); if (!a.months && !a.every_km) throw new ApiError(400, 'كل كام شهر أو كام كيلو؟'); if ((a.months ?? 0) > 240) throw new ApiError(400, 'المدة كبيرة زيادة'); if (a.every_km && a.km === undefined) throw new ApiError(400, 'العداد كان كام في آخر مرة؟'); if (a.km !== undefined) seen(thing, a.km); const j: Job = { id, thing, job: label, last, at: a.km ?? null, months: a.months || null, km: a.every_km || null, log: [{ day: last, cost: a.cost ?? null, km: a.km ?? null }], told: '' }; k.jobs = put(k.jobs, j, 100); return done(`تمام، هفكرك قبل الميعاد.\n${jobText(k, j)}`) }
    const j = k.jobs.find(x => x.id === one(jobs, a.name, 'صيانة').id)!; if (a.action === 'remove') { k.jobs = k.jobs.filter(x => x !== j); return done(`مسحت "${j.job}".`) }
    if (j.km && a.km === undefined) throw new ApiError(400, 'العداد كام دلوقتي؟'); j.last = last; if (a.km !== undefined) { j.at = a.km; seen(j.thing, a.km) } j.log = [...j.log, { day: last, cost: a.cost ?? null, km: a.km ?? null }].slice(-200); return done(`✅ سجلتها.\n${jobText(k, j)}`)
  }
  if (part === 'occasions') {
    if (a.action === 'list') return k.occasions.length ? [...k.occasions].sort((x, y) => nextOccasion(x).localeCompare(nextOccasion(y))).map(occasionText).join('\n') : 'لسه مفيش مناسبات. قولي "عيد ميلاد ماما 14 مارس".'
    if (a.action === 'remove') { const o = one(k.occasions, a.name, 'مناسبة'); k.occasions = k.occasions.filter(x => x !== o); return done(`مسحت ${o.what} ${o.name}.`) }
    if (label.length < 2) throw new ApiError(400, 'المناسبة دي بتاعة مين؟'); const full = /^(19|20)\d\d-\d\d-\d\d$/.test(a.date ?? ''), md = full ? a.date!.slice(5) : (a.date ?? '').match(/^(?:-+)?(\d\d-\d\d)$/)?.[1] ?? ''; if (!goodDay(`2024-${md}`)) throw new ApiError(400, 'اكتب التاريخ زي 03-14، أو 1970-03-14 لو عايز السن يتحسب')
    const year = full && +a.date!.slice(0, 4) < +today.slice(0, 4) ? +a.date!.slice(0, 4) : null, o: Occasion = { id, name: label, what: a.what || 'عيد ميلاد', md, year, before: Math.min(60, a.before ?? 7), budget: a.budget || null, told: '' }; k.occasions = put(k.occasions, o, 200); return done(`تمام، هفكرك قبلها بـ ${dayz(o.before)}، وفي يومها ومعاها تهنئة جاهزة.\n${occasionText(o)}`)
  }
  const w = k.wird; if (a.action === 'list') return wirdText(w)
  if (a.action === 'set') {
    for (const x of wirdKinds) if (a[x] !== undefined) { if (a[x] && !hour.safeParse(a[x]).success) throw new ApiError(400, 'اكتب الساعة زي 06:00'); w[x] = a[x] || null }
    if (a.pages !== undefined) { if (a.pages < 1 || a.pages > 60) throw new ApiError(400, 'عدد الصفحات من 1 لـ 60'); w.pages = a.pages } if (a.page !== undefined) { if (a.page > PAGES) throw new ApiError(400, `المصحف ${PAGES} صفحة`); w.page = a.page % PAGES } return done(wirdText(w))
  }
  const what = a.what as Wird | undefined; if (!what) throw new ApiError(400, 'أذكار الصباح ولا المساء ولا ورد القرآن؟'); const on = a.date ? dated(a.date) : today, had = w.days[on] ?? []; if (a.action === 'undo') { if (had.includes(what)) { w.days[on] = had.filter(x => x !== what); if (what === 'quran') w.page = Math.max(0, w.page - w.pages) } return done(`شلت علامة ${WIRDS[what]}.`) }
  if (had.includes(what) && a.pages === undefined) return `${WIRDS[what]}: متعلّم عليها خلاص ✅`
  w.days = Object.fromEntries(Object.entries({ ...w.days, [on]: [...new Set([...had, what])] }).sort(([x], [y]) => x.localeCompare(y)).slice(-400)); let ended = false; if (what === 'quran') { w.page += a.pages ?? w.pages; if (w.page >= PAGES) { w.page = 0; w.ends++; ended = true } }
  const run = wirdStreak(w); return done(`${ended ? 'ما شاء الله، ختمت القرآن 🎉 ربنا يتقبل.' : `تقبل الله ✅ ${WIRDS[what]}${what === 'quran' ? `، وقفت عند صفحة ${w.page}` : ''}`}${run > 1 ? ` (${dayz(run)} ورا بعض 🔥)` : ''}`)
}
/** Zakat needs today's price of gold, so it is asked for outside the transaction. */
export async function zakatDo(p: Platform, db: Q & { tx<T>(f: (q: Q) => Promise<T>): Promise<T> }, a: In): Promise<string> {
  if (a.action === 'stop') return db.tx(async q => { const k = await keepOf(q); k.zakat.on = null; await save(q, k); return 'مش هفكرك بالزكاة تاني.' })
  if (a.action === 'remind') { const on = dated(a.on ?? ''); if (on < dayOf()) throw new ApiError(400, 'الميعاد ده فات'); return db.tx(async q => { const k = await keepOf(q); k.zakat = { ...k.zakat, on, told: '' }; await save(q, k); return `تمام، هفكرك بالزكاة قبل ${on} بأسبوع، وفي يومها، وبعدها كل سنة هجرية تقريباً.` }) }
  const s = Object.fromEntries(Object.keys(NOTHING).map(x => [x, a[x as keyof Sums] ?? 0])) as Sums, r = await zakatNow(p, s); await db.tx(async q => { const k = await keepOf(q); k.zakat.sums = s; await save(q, k) })
  return `${r.due ? `## 🕌 الزكاة: ${money(r.due, 'EGP')}` : '## 🕌 مفيش زكاة على المبلغ ده'}\nالمجموع ${money(r.total, 'EGP')}، والنصاب دلوقتي ${money(r.least, 'EGP')} (جرام عيار 21 بـ ${money(r.gram21, 'EGP')}).\n\n${r.due ? 'ده لو فات عليه سنة هجرية كاملة.' : 'المجموع أقل من النصاب.'} ${ZAKAT_NOTE}`
}

// ---------- tools
/** A model may send a number as words, and nothing as null. */
export const tidy = (part: Part, a: Row) => { const s = SHAPES[part].shape as Record<string, z.ZodTypeAny>, out: Row = {}; for (const [k, v] of Object.entries(a)) if (Object.hasOwn(s, k) && v !== null && v !== '') out[k] = s[k] instanceof z.ZodNumber && typeof v === 'string' ? Number(v.replace(/,/g, '')) : v; const r = shapeOf(part).safeParse(out); if (!r.success) throw new ApiError(400, `قيمة مش مظبوطة: ${r.error.issues[0]?.path.join('.')}`); return r.data as In }
const kept = (title: string, name: string, part: Exclude<Part, 'zakat'>, about: string, fields: object) => tool(title, name, about, { action: act(SHAPES[part].shape.action.options as string[]), ...fields }, ['action'], (a, x) => x.db.tx(q => keepDo(q, part, tidy(part, a), x.uid())))
const NAME = S('its name'), DATE = 'YYYY-MM-DD'
export const keepTools: Tool[] = [
  kept('الأقساط والجمعيات والسلف', 'dues', 'dues', 'What the user owes or is owed, with a reminder before each payment: loan (monthly installments), circle (gam3eya: monthly saving circle, with the turn the user collects), owe (they borrowed), lent (they gave). add, pay (a payment was made, or money came back), got (they collected the circle), list, remove. If the amount, how many or the first date is missing, ask.', { kind: act(Object.keys(DUES)), name: S('what or who'), amount: N('one payment for loan and circle, the whole for owe and lent; for pay on a debt: how much'), currency: S('EGP by default'), date: S(`${DATE}: the first payment, or when a debt is due`), count: N('how many payments or members; for pay: how many now, 1 by default'), paid: N('already paid: payments, or money for a debt'), turn: N('circle: the number of their turn') }),
  kept('هدف التحويش', 'saving_goal', 'goals', "A saving goal: what to put aside each month, from the day it is wanted, beside the user's own recorded spending. add, save (money put aside, negative when taken out), list, remove.", { name: NAME, target: N('the whole sum'), amount: N('for save; for add: what they have already'), currency: S('EGP by default'), by: S(DATE) }),
  kept('فواتير وعدادات البيت', 'home_bills', 'bills', 'Electricity, water, gas, internet and phone bills by month, set beside the months before, with what was used from the meter. From a photo take only what is written: the amount due, the month of use, and the meter reading. Not for invoices to clients.', { kind: act(Object.keys(BILLS)), month: S('YYYY-MM of use'), amount: N('amount due'), currency: S('EGP by default'), reading: N('current meter reading') }),
  kept('صيانة العربية والأجهزة', 'upkeep', 'jobs', 'Upkeep of a car or an appliance (oil, filters, tyres, cleaning), by months or kilometres or both, and what it cost. add, done (it was done again), km (the counter now), list, remove. A licence or insurance date goes to renewals.', { thing: S('the car or appliance'), name: S('the job, like تغيير الزيت'), date: S(`${DATE} it was last done, today by default`), months: N('every how many months'), every_km: N('every how many kilometres'), km: N('the counter at that time, or now'), cost: N('EGP') }),
  kept('مناسبات العيلة', 'occasions', 'occasions', 'Birthdays, anniversaries and other yearly days of family and friends, told some days before and on the day with a ready greeting. Use it and not add_event for a day that comes every year.', { name: S('whose'), what: S('عيد ميلاد, عيد جواز or another'), date: S(`MM-DD, or ${DATE} when the year of birth is known`), before: N('days before, 7 by default'), budget: N('for a gift') }),
  tool('حاسبة الزكاة', 'zakat', "Zakat on money and gold at today's gold price, in Egyptian pounds. Always use it for the sum and never work it out alone. count, remind (yearly), stop.", { action: act(['count', 'remind', 'stop']), cash: N('money, in EGP'), g24: N('grams of 24k gold'), g21: N('grams of 21k gold'), g18: N('grams of 18k gold'), trade: N('goods for trade, EGP'), owed: N('owed to them and expected back, EGP'), debts: N('due on them now, EGP'), on: S(`for remind: ${DATE}`) }, ['action'], (a, x) => zakatDo(x.p, x.db, tidy('zakat', a)), { web: true }),
  kept('الورد اليومي', 'wird', 'wird', 'Morning and evening adhkar and a daily portion of the Quran: reminders at set hours, the page reached, days in a row. set, done, undo, list. Never write Quran or hadith text from memory.', { what: act(Object.keys(WIRDS)), morning: S('HH:MM'), evening: S('HH:MM'), quran: S('HH:MM'), pages: N('pages a day; for done: pages read now'), page: N('the last page read, 0 to 604') }) ]

const plain = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\u064b-\u0652]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!؟?]+$/, '').trim()
/** Short plain orders for these, answered with no model. */
export function keepAsk(text: string): { tool: string; args: Row } | null {
  if (text.length > 80) return null
  const s = plain(text), show = '^(?:(?:[اأإ]?عرض|وريني|هات|هاتلي|شوف|[اأإ]يه)(?: لي)? )?', is = (r: string) => new RegExp(`${show}(?:كل )?(?:${r})$`).test(s)
  if (is('ديوني|الديون|[اأ]قساطي|ال[اأ]قساط|جمعياتي|السلف|ال[اأ]قساط والجمعيات|عليا كام|عليا وليا كام')) return { tool: 'dues', args: { action: 'list' } }
  if (is('[اأ]هداف التحويش|هدف التحويش|حوشت كام')) return { tool: 'saving_goal', args: { action: 'list' } }
  if (is('فواتير البيت|فواتير الكهربا والمي[ةه]|فواتير الكهربا')) return { tool: 'home_bills', args: { action: 'list' } }
  if (is('صيان[ةه] العربي[ةه]|مواعيد الصيان[ةه]|الصيان[ةه]')) return { tool: 'upkeep', args: { action: 'list' } }
  if (is('المناسبات|المناسبات الجاي[ةه]|[اأ]عياد الميلاد')) return { tool: 'occasions', args: { action: 'list' } }
  if (is('وردي|الورد|الورد اليومي|وردي النهارد[ةه]')) return { tool: 'wird', args: { action: 'list' } }
  return null
}
/** "I read my portion": marked only when that part of the wird is on. */
export async function wirdDone(q: Q, text: string) { const m = plain(text).match(/^(?:قريت|قرأت|خلصت|قلت|عملت) (?:(ورد القرآن|ورد القران|الورد|وردي)|[اأ]ذكار (الصباح|المساء))(?: النهارد[ةه])?$/); if (!m) return null; const what: Wird = m[1] ? 'quran' : m[2] === 'الصباح' ? 'morning' : 'evening'; return (await keepOf(q)).wird[what] ? { tool: 'wird', args: { action: 'done', what } as Row } : null }
export const KEEP = /قسط|[اأ]قساط|جمعي[ةه]|سلف|مديون|تحويش|[اأ]?حوّ?ش|عداد|كهرب|فاتور[ةه] (?:ال)?(?:مي|غاز|نت|تليفون)|صيان|زيت|فلتر|عيد ميلاد|عيد جواز|مناسب|زكا[ةه]|نصاب|[اأ]ذكار|ورد|ختم[ةه]|\b(?:installment|loan|saving|meter|electricity|maintenance|birthday|anniversary|zakat|quran)\b/iu
export const KEEP_NOTE = 'الأقساط والجمعيات والسلف بـ dues، وهدف التحويش بـ saving_goal، وفواتير الكهربا والمية والغاز بـ home_bills، والصيانة بـ upkeep، والمناسبات السنوية بـ occasions، والزكاة بـ zakat، والأذكار وورد القرآن بـ wird. دي بتسجل وتفكر لوحدها، فما تستعملش schedule_task مكانها. الأرقام والتواريخ زي ما اتقالت، والناقص اسأل عنه.'
