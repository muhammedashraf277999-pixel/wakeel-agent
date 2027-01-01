import { z } from 'zod'
import { act, N, S } from './care'
import type { Q } from './db'
import { tool } from './desk'
import { flat } from './find'
import { DISHES, FOODS, grams, measure, SLOTS, sum, type Dish, type FoodKey, type Slot, type Sum } from './foods'
import { addHealth, healthOf } from './health'
import { dayOf } from './life'
import { GUIDES, partsOf } from './guides'
import { BOOKS, LIFTS, SLOTS as PLACES } from './lifts'
import { LIMITS, MOVES, PARTS, type Move, type Part } from './moves'
import { ApiError, type Row } from './platform'
import type { Tool } from './tools'
import { AIMS, GEAR, keep as keepSets, liftDay, session, TRAIN, week, weekSets, type Who } from './train'

// A food and exercise plan for a healthy adult, by published rules. Where the rules say a doctor decides, it stops and says so.
export const SOURCES: { name: string; what: string; url: string }[] = [
  { name: 'USDA National Nutrient Database, SR28', what: 'السعرات والبروتين والملح في كل أكل', url: 'https://www.ars.usda.gov/northeast-area/beltsville-md-bhnrc/beltsville-human-nutrition-research-center/methods-and-application-of-food-composition-laboratory/mafcl-site-pages/sr11-sr28/' },
  { name: 'Mifflin-St Jeor', what: 'حساب احتياجك من السعرات', url: 'https://msdmanuals.com/medical-calculators/MifflinStJeor.htm' },
  { name: 'NIH: Healthy Weight Control', what: 'تقليل حوالي 500 سعر في اليوم ونزول من نص لكيلو في الأسبوع', url: 'https://newsinhealth.nih.gov/2022/12/healthy-weight-control' },
  { name: 'WHO: Healthy diet', what: '400 جرام خضار وفاكهة، وملح أقل من 5 جرام، وسكر مضاف أقل من 10%', url: 'https://www.who.int/docs/default-source/healthy-diet/healthy-diet-fact-sheet-394.pdf' },
  { name: 'WHO: Physical activity', what: '150 دقيقة حركة متوسطة في الأسبوع على الأقل', url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity' },
  { name: 'NHS: Strength exercises', what: 'طريقة تمارين البيت الأساسية', url: 'https://www.nhs.uk/live-well/exercise/strength-exercises' },
  { name: '2024 Adult Compendium of Physical Activities', what: 'السعرات اللي بيحرقها التمرين', url: 'https://pacompendium.com/conditioning-exercise' },
  { name: 'ACSM Position Stand 2026: Resistance Training', what: 'كل عضلة مرتين في الأسبوع على الأقل، و2-3 مجموعات تقيلة للقوة، وحوالي 10 مجموعات في الأسبوع للحجم', url: 'https://www.acsm.org/wp-content/uploads/2026/03/Pronouncement-ppt-deck_resistance-training-ps.pdf' },
  { name: 'Morton 2018, British Journal of Sports Medicine', what: 'حوالي 1.6 جم بروتين لكل كيلو مع تمارين القوة، والزيادة عنها ماتفرقش', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5867436/' },
  { name: 'ISSN Position Stand: Protein and exercise', what: '1.4 لـ 2 جم بروتين لكل كيلو للي بيتمرن، متوزعة على الوجبات', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/' }]
export const CASES = { sugar: 'سكر من غير إنسولين', insulin: 'سكر وباخد إنسولين أو دوا بينزّل السكر', pressure: 'ضغط عالي', heart: 'مشكلة في القلب', kidney: 'مشكلة في الكلى أو الكبد', pregnant: 'حامل أو برضّع', eating: 'اضطراب في الأكل' } as const
export const LEAVE = { fava: 'أنيميا الفول', egg: 'بيض', milk: 'لبن وجبن', fish: 'سمك وأكل بحر', nuts: 'مكسرات وسمسم', meat: 'لحمة وفراخ' } as const
export const GOALS = { lose: 'أخس', keep: 'أحافظ على وزني', gain: 'أزيد' } as const, BUSY = { low: 'قاعد أغلب اليوم', mid: 'بتحرك شوية', high: 'شغلي حركة' } as const
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]
export const profile = z.object({ sex: z.enum(['m', 'f']), age: z.number().int().min(10).max(100), height: z.number().min(120).max(220), kg: z.number().min(30).max(300), goal: z.enum(keys(GOALS)), want: z.number().min(30).max(300).nullable(), busy: z.enum(keys(BUSY)), cases: z.array(z.enum(keys(CASES))).max(10), leave: z.array(z.enum(keys(LEAVE))).max(10), limits: z.array(z.enum(keys(LIMITS))).max(10), level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  train: z.enum(keys(TRAIN)).default('quiet'), aim: z.enum(keys(AIMS)).default('muscle'), days: z.number().int().min(2).max(6).default(3), gear: z.array(z.enum(keys(GEAR))).max(3).default([]) }).strict()
export type Profile = z.infer<typeof profile>
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()
export const alarms = z.object({ meals: clock, move: clock, water: z.boolean(), weigh: z.boolean() }).strict()
const store = z.object({ me: profile.nullable().default(null), from: z.string().default(''), swap: z.record(z.string(), z.number()).default({}), ate: z.record(z.string(), z.array(z.string())).default({}), moved: z.array(z.string()).default([]), alarms: alarms.default({ meals: null, move: null, water: false, weigh: false }), told: z.record(z.string(), z.string()).default({}),
  gym: z.object({ n: z.number(), swap: z.record(z.string(), z.number()), log: z.record(z.string(), z.array(z.object({ day: z.string(), kg: z.number(), reps: z.array(z.number()) }))) }).default({ n: 0, swap: {}, log: {} }) })
export type Fit = z.infer<typeof store>
export const fitOf = async (q: Q): Promise<Fit> => { let j: unknown = {}; try { j = JSON.parse((await q.one<{ v: string }>("select v from setting where k = 'fit'"))?.v ?? '{}') } catch { /* starts empty */ } const r = store.safeParse(j); return r.success ? r.data : store.parse({}) }
const save = (q: Q, f: Fit) => q.run("insert into setting (k, v) values ('fit', ?) on conflict (k) do update set v = excluded.v", JSON.stringify(f))
const r1 = (n: number) => Math.round(n * 10) / 10

/** Why a plan is for a doctor to make, or nothing. */
export function doctorFirst(p: Profile): string {
  if (p.age < 18) return 'خطة السعرات دي للكبار بس. تحت 18 سنة الجسم لسه بينمو، فلازم دكتور أو أخصائي تغذية يحددها.'
  if (p.cases.includes('pregnant')) return 'في الحمل والرضاعة مينفعش تقليل سعرات من غير دكتور. كلم دكتورك وهو يحدد أكلك.'
  if (p.cases.includes('insulin')) return 'مع الإنسولين أو أدوية السكر، تقليل الأكل ممكن ينزّل السكر فجأة. لازم دكتورك يظبط الجرعة مع الأكل الأول.'
  if (p.cases.includes('kidney')) return 'مع الكلى أو الكبد كمية البروتين والأملاح لازم يحددها الدكتور بالتحاليل.'
  if (p.cases.includes('eating')) return 'مع اضطراب الأكل حساب السعرات ممكن يضر. الأفضل دكتور أو أخصائي نفسي يمشي معاك خطوة خطوة.'
  if (p.goal === 'lose' && bmi(p.kg, p.height) < 18.5) return 'وزنك أقل من الطبيعي بالنسبة لطولك، فالتخسيس مش مناسب. لو بتخس لوحدك كلم دكتور.'
  return ''
}
export const bmi = (kg: number, height: number) => r1(kg / (height / 100) ** 2)
export type Need = { burn: number; kcal: number; protein: number; aim: number; bmi: number; healthy: [number, number]; weeks: [number, number] | null; note: string }
/** Protein for whom lifts weights, by the weight a healthy body of this height has at most, as fat needs none. */
const target = (p: Profile) => Math.round(p.train === 'quiet' ? p.kg * 0.8 : Math.min(p.kg, 25 * (p.height / 100) ** 2) * 1.6)
/** Mifflin-St Jeor, then 500 kcal less for losing weight. Never under 1200 for a woman and 1500 for a man. */
export function need(p: Profile): Need {
  const rest = 10 * p.kg + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161), burn = rest * { low: 1.2, mid: 1.375, high: 1.55 }[p.busy], floor = p.sex === 'm' ? 1500 : 1200
  const aim = p.goal === 'lose' ? Math.max(floor, burn - 500) : p.goal === 'gain' ? burn + 300 : Math.max(floor, burn), healthy: [number, number] = [r1(18.5 * (p.height / 100) ** 2), r1(24.9 * (p.height / 100) ** 2)]
  const left = p.goal === 'lose' && p.want ? p.kg - p.want : 0, pace = (burn - aim) * 7 / 7700
  return { burn: Math.round(burn / 10) * 10, kcal: Math.round(aim / 10) * 10, protein: Math.round(p.kg * 0.8), aim: target(p), bmi: bmi(p.kg, p.height), healthy, weeks: left > 0 && pace > 0.05 ? [Math.ceil(left / Math.max(pace, 0.05)), Math.ceil(left / Math.max(pace, 0.05) * 1.6)] : null,
    note: p.goal === 'lose' && burn - aim < 250 ? 'احتياجك قريب من أقل حد آمن، فالنزول هيبقى أبطأ. الحركة هتساعدك أكتر من تقليل الأكل.' : '' }
}
const OF: Record<keyof typeof LEAVE, FoodKey[]> = { fava: ['ful', 'taam'], egg: ['egg', 'fegg'], milk: ['laban', 'zabadi', 'gebna', 'qareesh', 'samna'], fish: ['bolti', 'bouri', 'makrel', 'gambari', 'tuna', 'sardin'], nuts: ['tahina', 'soudani', 'loz', 'gamal', 'libsoup'], meat: ['farkha', 'wirk', 'kofta', 'lahma', 'kebda', 'arnab'] }
const inSeason = (d: Dish, month: number) => !d.months || (d.months[0] <= d.months[1] ? month >= d.months[0] && month <= d.months[1] : month >= d.months[0] || month <= d.months[1])
export function allowed(p: Profile, at: Slot, month: number): Dish[] {
  const no = new Set(p.leave.flatMap(k => OF[k])), sugar = p.cases.includes('sugar'), salt = p.cases.includes('pressure') || p.cases.includes('heart')
  return DISHES.filter(d => d.at === at && inSeason(d, month) && !Object.keys(d.in).some(k => no.has(k as FoodKey)) && !(sugar && ['asal', 'balah', 'enab', 'manga', 'aswad', 'sugar'].some(k => k in d.in)) && !(salt && ('gebna' in d.in || sum({ ...grams(d), malh: 0 }).salt > 1.7)))
}
const SHARE: Record<Slot, number> = { b: 0.26, l: 0.38, d: 0.26, s: 0.1 }, STEP: Partial<Record<FoodKey, number>> = { aish: 22.5, oats: 10 }
export type Meal = { key: string; at: Slot; id: string; name: string; how: string; kcal: number; protein: number; salt: number; items: { name: string; g: number; about: string }[] }
const shown = (parts: Partial<Record<FoodKey, number>>) => (Object.entries(parts) as [FoodKey, number][]).filter(([k]) => k !== 'malh').map(([k, g]) => ({ name: FOODS[k][1], g: Math.round(g), about: measure(k, g) }))
const dayNo = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
/** One day of food. The same day always gives the same plates, until one is changed. */
export function menu(p: Profile, day: string, swap: Fit['swap'] = {}): { meals: Meal[]; total: Sum } {
  const goal = need(p).kcal, dry = p.cases.includes('pressure') || p.cases.includes('heart'), month = +day.slice(5, 7), n = dayNo(day), snacks = goal >= 2600 ? 4 : goal >= 2300 ? 3 : goal >= 1700 ? 2 : 1, slots: { at: Slot; no: number }[] = [{ at: 'b', no: 0 }, { at: 'l', no: 0 }, ...Array.from({ length: snacks }, (_, no) => ({ at: 's' as Slot, no })), { at: 'd', no: 0 }]
  const plates = slots.map(({ at, no }) => {
    const l = allowed(p, at, month), key = `${day}:${at}${no || ''}`; if (!l.length) throw new ApiError(400, 'اللي مستبعده كتير، ومش لاقي أكلات كفاية. شيل حاجة من الاستبعاد')
    // A step that shares no factor with the length passes every plate before one comes back.
    const step = [7, 5, 3, 1].find(s => l.length % s !== 0 || s === 1)!, d = l[(((n * step + no * 3 + (swap[key] ?? 0)) % l.length) + l.length) % l.length]; return { key, at, d: dry && 'malh' in d.in ? { ...d, in: { ...d.in, malh: 0 } } : d, flex: d.flex?.[1] ?? 0, big: 1 }
  })
  const parts = (x: (typeof plates)[number]) => Object.fromEntries(Object.entries(grams(x.d, x.flex)).map(([k, g]) => [k, k === x.d.flex?.[0] || k === 'malh' ? g : g * x.big])) as Partial<Record<FoodKey, number>>, all = () => plates.reduce((s, x) => s + sum(parts(x)).kcal, 0), kcalOf = (x: (typeof plates)[number]) => (x.d.flex ? FOODS[x.d.flex[0]][4] : 0), most = (x: (typeof plates)[number]) => (dry && x.d.flex?.[0] === 'aish' ? 1 : 2.5)
  // Who lifts gets more of the plate itself, so more protein, and the bread makes room for it.
  if (p.train !== 'quiet') for (let i = 0; i < 8 && plates.reduce((s, x) => s + sum(parts(x)).protein, 0) < target(p); i++) for (const x of plates) if (x.at !== 's') x.big += 0.1
  // The bread, rice and the like carry the difference, a quarter at a time, from the plate furthest from its share.
  for (let i = 0; i < 80; i++) {
    const gap = goal - all(), up = gap > 0, can = plates.filter(x => x.d.flex && (up ? x.flex < x.d.flex[1] * most(x) : x.flex > x.d.flex[1] * 0.4))
    // A big need is met by a bigger plate too, not by bread alone.
    if (!can.length) { const l = up ? plates.filter(x => x.at !== 's' && x.big < (dry ? 2.6 : 1.8)) : []; if (!l.length || gap < 60) break; for (const x of l) x.big += 0.1; continue }
    const x = can.map(x => ({ x, off: goal * SHARE[x.at] - sum(parts(x)).kcal })).sort((a, b) => (up ? b.off - a.off : a.off - b.off))[0].x, by = STEP[x.d.flex![0]] ?? 20, kcal = by * kcalOf(x) / 100
    if (Math.abs(gap) <= kcal / 2) break; x.flex = Math.max(0, x.flex + (up ? by : -by))
  }
  const meals = plates.map(x => { const l = parts(x), s = sum(l); return { key: x.key, at: x.at, id: x.d.id, name: x.d.name, how: x.d.how, kcal: Math.round(s.kcal), protein: Math.round(s.protein), salt: r1(s.salt), items: shown(l) } })
  const total = plates.map(x => sum(parts(x))).reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof Sum]])) as Sum); return { meals, total: Object.fromEntries(Object.entries(total).map(([k, v]) => [k, k === 'salt' ? r1(v) : Math.round(v)])) as Sum }
}
/** What to buy for the days, added up. */
export function shopping(p: Profile, from: string, days: number, swap: Fit['swap']) {
  const by = new Map<string, number>(); for (let i = 0; i < days; i++) for (const m of menu(p, addDay(from, i), swap).meals) for (const x of m.items) by.set(x.name, (by.get(x.name) ?? 0) + x.g)
  return [...by].map(([name, g]) => ({ name, g })).sort((a, b) => b.g - a.g)
}
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

// ---------- exercise
export type Step = { id: string; part: Part; name: string; en: string; steps: string[]; watch: string; reps: number | null; secs: number | null; sides: boolean; round: number; rounds: number; rest: number; lift?: { key: string; lo: number; hi: number; kg: number | null; step: number; tip: string; last: string; place: string } }
export type Workout = { kind: 'strong' | 'easy' | 'rest'; steps: Step[]; minutes: number; kcal: number; name?: string; light?: boolean }
/** Three days of strength in a week with a day between them, and quiet walking or steps on the others. */
export const kindOf = (from: string, day: string): 'strong' | 'easy' | 'rest' => (['strong', 'easy', 'strong', 'easy', 'strong', 'easy', 'rest'] as const)[(((dayNo(day) - dayNo(from || day)) % 7) + 7) % 7]
export function moves(p: Profile, part: Part): Move[] {
  const no = new Set<string>([...p.limits, ...(p.cases.includes('pressure') || p.cases.includes('heart') ? ['pressure'] : []), ...(p.cases.includes('pregnant') ? ['preg', 'lying'] : [])])
  return MOVES.filter(m => m.part === part && m.level <= p.level && !m.no?.some(x => no.has(x)))
}
export function workout(p: Profile, day: string, from: string): { kind: 'strong' | 'easy' | 'rest'; steps: Step[]; minutes: number; kcal: number } {
  const kind = kindOf(from, day), n = Math.floor(dayNo(day) / 2), pick = (part: Part, count: number, at = 0) => { const l = moves(p, part); return Array.from({ length: Math.min(count, l.length) }, (_, i) => l[(n + at + i) % l.length]) }
  const hard = 1 + (p.level - 1) * 0.15, rounds = p.level === 1 ? 2 : 3, weeks = Math.max(0, Math.min(6, Math.floor((dayNo(day) - dayNo(from || day)) / 7)))
  const step = (m: Move, round = 1, of = 1, rest = 0): Step => ({ id: m.id, part: m.part, name: m.name, en: m.en, steps: m.steps, watch: m.watch, sides: !!m.sides, round, rounds: of, rest, reps: m.reps ? Math.round(m.reps * (of > 1 ? hard + weeks * 0.05 : 1)) : null, secs: m.secs ? Math.round(m.secs * (of > 1 ? hard + weeks * 0.05 : 1) / 5) * 5 : null })
  if (kind === 'rest') return { kind, steps: pick('cool', 4).map(m => step(m)), minutes: 5, kcal: 0 }
  const main = kind === 'strong' ? [...pick('legs', 2), ...pick('push', 1), ...pick('hips', 1), ...pick('back', 1), ...pick('core', 1), ...pick('cardio', 1)] : [...pick('cardio', 4), ...pick('core', 1), ...pick('hips', 1)], steps = [...pick('warm', 3).map(m => step(m)), ...Array.from({ length: rounds }, (_, i) => main.map((m, j) => step(m, i + 1, rounds, j === main.length - 1 ? 60 : kind === 'strong' ? 25 : 15))).flat(), ...pick('cool', 3).map(m => step(m))]
  const secs = steps.reduce((s, x) => s + (x.secs ?? (x.reps ?? 0) * 3) * (x.sides ? 2 : 1) + x.rest + 8, 0), minutes = Math.round(secs / 60)
  // Body-weight exercise, general: 3.0 METs (Compendium 2024, code 02056). One MET is about one kcal for a kilo in an hour.
  return { kind, steps, minutes, kcal: Math.round(3 * p.kg * minutes / 60 / 5) * 5 }
}

/** A day of the strength schedule. It follows what was done, not the calendar, so a missed day is not lost. */
export function lifting(p: Profile, day: string, f: Pick<Fit, 'from' | 'moved' | 'gym'>): Workout {
  const who: Who = p, s = session(who, f.gym, f.moved.includes(day) && f.gym.n > 0 ? f.gym.n - 1 : f.gym.n), easy = (part: Part): Step[] => moves(p, part).slice(0, 3).map(m => ({ id: m.id, part, name: m.name, en: m.en, steps: m.steps, watch: m.watch, sides: !!m.sides, round: 1, rounds: 1, rest: 0, reps: m.reps ?? null, secs: m.secs ?? null }))
  const main = s.list.flatMap(x => Array.from({ length: x.sets }, (_, i): Step => ({ id: x.id, part: 'legs', name: x.name, en: x.en, steps: x.steps, watch: x.watch, sides: x.sides, round: i + 1, rounds: x.sets, rest: x.rest, reps: x.secs ? null : x.hi, secs: x.secs, ...(x.secs ? {} : { lift: { key: x.key, lo: x.lo, hi: x.hi, kg: x.kg, step: x.step, tip: x.tip, last: x.last, place: PLACES[x.slot] } }) })))
  const steps = [...easy('warm'), ...main, ...easy('cool')], minutes = Math.round(steps.reduce((n, x) => n + (x.secs ?? (x.reps ?? 0) * 3.5) * (x.sides ? 2 : 1) + x.rest + 10, 0) / 60)
  // Weight training with several exercises: 3.5 METs (Compendium 2024, code 02054).
  return { kind: liftDay(who, dayNo(day) - dayNo(f.from || day)) ? 'strong' : 'rest', name: s.name, light: s.light, steps, minutes, kcal: Math.round(3.5 * p.kg * minutes / 60 / 5) * 5 }
}
/** Another exercise for the same place in the schedule. It stays until it is changed again. */
export async function swapLift(q: Q, key: string) { const f = await fitOf(q), me = mine(f), was = session(me, f.gym).list.find(x => x.key === key); if (!was) throw new ApiError(404, 'التمرين ده مش في جدول النهارده'); const gym = { ...f.gym, swap: { ...f.gym.swap, [key]: (f.gym.swap[key] ?? 0) + 1 } }, now = session(me, gym).list.find(x => x.key === key)!; if (now.id === was.id) return 'مفيش بديل يناسب أدواتك وحالتك.'; await save(q, { ...f, gym }); return `بدّلته: ${now.name}` }

// ---------- kept
export async function setFit(q: Q, me: Profile, today = dayOf()) {
  if (me.goal === 'lose' && me.want && (me.want >= me.kg || bmi(me.want, me.height) < 18.5)) throw new ApiError(400, me.want >= me.kg ? 'الوزن اللي عايزه لازم يبقى أقل من وزنك' : `أقل وزن صحي لطولك ${r1(18.5 * (me.height / 100) ** 2)} كيلو`)
  const f = await fitOf(q), h = await healthOf(q), stop = doctorFirst(me); if (!stop) menu(me, today) // tells now if nothing is left to eat
  if (h.weight.at(-1)?.kg !== r1(me.kg)) await addHealth(q, { kind: 'weight', value: me.kg }, `fit-${Date.now()}`); if (h.height !== me.height) await addHealth(q, { kind: 'height', value: me.height }, 'fit')
  await save(q, { ...f, me, from: f.me && f.from && f.me.train === me.train && f.me.days === me.days ? f.from : today, swap: {} }); return stop || `الخطة جاهزة: ${need(me).kcal} سعر في اليوم.`
}
const mine = (f: Fit) => { if (!f.me) throw new ApiError(400, 'اكتب بياناتك الأول من الأقسام > خطة صحتك'); return f.me }
const planned = (f: Fit) => { const me = mine(f), stop = doctorFirst(me); if (stop) throw new ApiError(400, stop); return me }
export async function swapMeal(q: Q, key: string) { const f = await fitOf(q), me = planned(f), day = key.slice(0, 10), was = menu(me, day, f.swap).meals.find(m => m.key === key); if (!was) throw new ApiError(404, 'الوجبة دي مش في الخطة'); const swap = { ...Object.fromEntries(Object.entries(f.swap).slice(-60)), [key]: (f.swap[key] ?? 0) + 1 }; await save(q, { ...f, swap }); return `بدلها: ${menu(me, day, swap).meals.find(m => m.key === key)!.name}` }
/** Eaten as planned: counted in the food log once, and taken off again. */
export async function ateMeal(q: Q, key: string) {
  const f = await fitOf(q), day = key.slice(0, 10), m = menu(planned(f), day, f.swap).meals.find(x => x.key === key), had = f.ate[day] ?? []; if (!m) throw new ApiError(404, 'الوجبة دي مش في الخطة'); if (day !== dayOf()) throw new ApiError(400, 'علّم على أكل النهارده بس')
  if (had.includes(key)) return 'متعلّم عليها قبل كده.'; const text = await addHealth(q, { kind: 'meal', name: m.name, value: m.kcal }, `fit:${key}`)
  await save(q, { ...f, ate: Object.fromEntries([...Object.entries(f.ate), [day, [...had, key]]].slice(-30)) }); return text
}
export const sets = z.array(z.object({ id: z.string().max(40).refine(x => LIFTS.some(l => l.id === x) || MOVES.some(m => m.id === x)), kg: z.number().min(0).max(1000), reps: z.number().int().min(0).max(200) }).strict()).max(80)
export async function didMove(q: Q, minutes: number, today = dayOf(), done: z.infer<typeof sets> = []) { const f = await fitOf(q), me = mine(f), quiet = me.train === 'quiet'; if (f.moved.includes(today)) return 'تمرين النهارده متسجل.'; const text = await addHealth(q, { kind: 'move', name: me.train === 'gym' ? 'تمرين الجيم' : 'تمرين البيت', value: Math.max(1, Math.min(180, Math.round(minutes))) }, `fit:move:${today}`); await save(q, { ...f, moved: [...f.moved, today].slice(-400), gym: quiet ? f.gym : keepSets(f.gym, today, done) }); return `${text} 👏` }
export async function setAlarms(q: Q, a: z.infer<typeof alarms>) { const f = await fitOf(q); mine(f); await save(q, { ...f, alarms: a, told: {} }); return 'اتظبط.' }
const of = (me: Profile, day: string, f: Fit): Workout => (me.train === 'quiet' ? workout(me, day, f.from) : lifting(me, day, f))
/** The way up in each exercise: the first weight and the latest. */
const best = (f: Fit) => Object.entries(f.gym.log).filter(([, l]) => l.length > 1 && l.at(-1)!.kg).map(([id, l]) => ({ name: LIFTS.find(x => x.id === id)?.name ?? id, from: l[0].kg, now: l.at(-1)!.kg, times: l.length })).sort((a, b) => b.times - a.times).slice(0, 12)
export function fitView(f: Fit, today = dayOf()) {
  const me = f.me, stop = me ? doctorFirst(me) : ''; if (!me) return { me: null }
  // The exercise still opens for whom a diet is not: only when nothing in their case makes exercise the doctor's word too.
  const calm = me.age >= 18 && !me.cases.some(c => c === 'pregnant' || c === 'heart' || c === 'kidney' || c === 'eating')
  return { me, stop, need: stop ? null : need(me), menu: stop ? null : menu(me, today, f.swap), tomorrow: stop ? null : menu(me, addDay(today, 1), f.swap), ate: f.ate[today] ?? [], move: calm ? of(me, today, f) : null, plan: calm && me.train !== 'quiet' ? { week: week(me, f.gym), sets: weekSets(me, f.gym), best: best(f) } : null, moved: f.moved.includes(today), week: Array.from({ length: 7 }, (_, i) => { const day = addDay(today, i - 6); return { day, done: f.moved.includes(day) } }), alarms: f.alarms }
}
export const menuText = (me: Profile, day: string, swap: Fit['swap']) => { const m = menu(me, day, swap); return `## أكل ${day === dayOf() ? 'النهارده' : day}\n${m.meals.map(x => `**${SLOTS[x.at]}: ${x.name}** (${x.kcal} سعر، بروتين ${x.protein} جم)\n${x.items.filter(i => i.g >= 5).map(i => `- ${i.name}: ${i.g} جم${i.about ? ` (${i.about})` : ''}`).join('\n')}\n${x.how}`).join('\n\n')}\n\nالمجموع حوالي ${m.total.kcal} سعر، بروتين ${m.total.protein} جم، ألياف ${m.total.fiber} جم، ملح ${m.total.salt} جم.` }
export const workoutText = (me: Profile, day: string, from: string) => { const w = workout(me, day, from), part = (l: Step[]) => l.map(s => `- ${s.name}: ${s.secs ? `${s.secs} ثانية` : `${s.reps} مرة`}${s.sides ? ' لكل ناحية' : ''}`).join('\n'), main = w.steps.filter(s => s.round === 1 && s.rounds > 1); return w.kind === 'rest' ? `النهارده راحة. إطالة خفيفة 5 دقايق:\n${part(w.steps)}` : `## تمرين النهارده، حوالي ${w.minutes} دقيقة من غير تنطيط\n**تسخين**\n${part(w.steps.filter(s => s.part === 'warm'))}\n\n**التمرين، ${main[0]?.rounds} لفات**\n${part(main)}\n\n**إطالة**\n${part(w.steps.filter(s => s.part === 'cool'))}\n\nلو حسيت بألم في الصدر أو دوخة أو ضيق نفس شديد وقف فوراً واتصل بالإسعاف 123.` }
const setsText = (x: { name: string; sets: number; lo: number; hi: number; secs: number | null }) => `- ${x.name}: ${x.sets} × ${x.secs ? `${x.secs} ثانية` : `\u2066${x.lo}-${x.hi}\u2069`}`
export const liftText = (me: Profile, day: string, f: Fit) => { const w = lifting(me, day, f), l = w.steps.filter(s => s.round === 1 && s.rounds > 1); return `${w.kind === 'rest' ? 'النهارده راحة. التمرين الجاي:\n' : ''}## ${w.name}، حوالي ${w.minutes} دقيقة${w.light ? ' (أسبوع خفيف)' : ''}\n${l.map(s => `${setsText({ name: s.name, sets: s.rounds, lo: s.lift?.lo ?? 0, hi: s.lift?.hi ?? 0, secs: s.secs })}${s.sides ? ' لكل ناحية' : ''}${s.lift?.kg ? `، ${s.lift.kg} كيلو` : ''}`).join('\n')}\n\nسيب عدتين احتياطي في كل مجموعة. سخّن 5 دقايق الأول، ومجموعتين خفاف قبل أول تمرين تقيل. لو حسيت بألم في الصدر أو دوخة وقف فوراً واتصل بالإسعاف 123.` }
export const weekText = (me: Profile, f: Fit) => `## جدول الأسبوع (${TRAIN[me.train]}، الهدف: ${AIMS[me.aim]})\n${week(me, f.gym).map((d, i) => `**${i + 1}. ${d.name}**${d.now ? ' (التمرين الجاي)' : ''}\n${d.list.map(setsText).join('\n')}`).join('\n\n')}\n\nمجموعات كل عضلة في الأسبوع: ${weekSets(me, f.gym).map(x => `${x.name} ${x.sets}`).join('، ')}`
/** How an exercise is done, by its name. */
export function howTo(name: string): string { const w = flat(name), en = name.trim().toLowerCase(), l = w.length < 2 ? [] : [...LIFTS, ...MOVES].filter(x => flat(x.name).includes(w) || x.en.toLowerCase().includes(en)).slice(0, 3); return l.map(x => `**${x.name}** (${x.en})\n${x.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\nانتبه: ${x.watch}`).join('\n\n') }
/** Every book in short, or one book in full when it is named. */
const readOf = (b: (typeof BOOKS)[number]) => `${{ full: 'الكتاب كامل مجاناً', part: 'جزء من الكتاب للقراءة', shop: 'الكتاب الإلكتروني للبيع' }[b.read[0]]} (${b.read[2]}): ${b.read[1]}`
export function booksText(name = ''): string { const w = name.trim().toLowerCase(), b = w.length > 2 ? BOOKS.find(x => x.name.toLowerCase().includes(w) || w.includes(x.name.toLowerCase())) : undefined, g = b && GUIDES[b.name]
  if (b && g) return `**${b.name}** (${b.by})\n${readOf(b)}\nملخص بكلامنا من مصادر عامة، مش نص الكتاب. الأجزاء اللي عليها (من وكيلي) شرح مننا.\n${partsOf(g.text).map(p => `## ${p.title}${p.own ? ' (من وكيلي)' : ''}\n${p.lines.join('\n')}`).join('\n')}\n\nالمصادر: ${g.src.map(s => s[1]).join(' ')}`
  return BOOKS.map(b => `**${b.name}** (${b.by})\n${b.says.map(s => `- ${s}`).join('\n')}\nفي الخطة: ${b.used}\n${readOf(b)}`).join('\n\n') }
/** A food by its name, as people write it. */
export function foodText(name: string): string {
  const w = flat(name).replace(/^(?:ال)/, ''), hit = (s: string) => flat(s).split(' ').some(x => x.replace(/^ال/, '') === w) || flat(s).includes(flat(name)), dish = DISHES.filter(d => hit(d.name)).slice(0, 3), food = (Object.keys(FOODS) as FoodKey[]).filter(k => k !== 'malh' && hit(FOODS[k][1])).slice(0, 4); if (w.length < 2 || (!dish.length && !food.length)) return ''
  return [...food.map(k => { const f = FOODS[k], g = f[3]; return `- **${f[1]}**: ${Math.round(f[4])} سعر في 100 جم، بروتين ${r1(f[5])} جم، دهون ${r1(f[6])} جم، نشويات ${r1(f[7])} جم. (${f[2]} حوالي ${g} جم = ${Math.round(f[4] * g / 100)} سعر)` }), ...dish.map(d => { const s = sum(grams(d)); return `- **${d.name}** (طبق عادي): حوالي ${Math.round(s.kcal)} سعر، بروتين ${Math.round(s.protein)} جم، ملح ${r1(s.salt)} جم` })].join('\n') + '\n\nالأرقام محسوبة من جدول الأغذية الأمريكي (USDA SR28) بوزن المكونات، فهي تقريبية حسب طريقة طبخك.'
}
/** What is due to be told now, each once in its day. */
export async function dueFit(q: Q, now = new Date()): Promise<{ title: string; text: string }[]> {
  const f = await fitOf(q), a = f.alarms, me = f.me; if (!me || !(a.meals || a.move || a.water || a.weigh)) return []
  const day = dayOf(+now), at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3), near = (s: string | null) => !!s && mins(at) >= mins(s) && mins(at) - mins(s) < 60, out: { k: string; title: string; text: string }[] = [], stop = doctorFirst(me)
  if (near(a.meals) && !stop) { const m = menu(me, day, f.swap); out.push({ k: 'meals', title: `أكل النهارده، حوالي ${m.total.kcal} سعر`, text: m.meals.map(x => `${SLOTS[x.at]}: ${x.name}`).join('، ') }) }
  if (near(a.move) && !f.moved.includes(day)) { const w = fitView(f, day).move; if (w && w.kind !== 'rest') out.push({ k: 'move', title: `وقت التمرين، ${w.minutes} دقيقة`, text: `${w.name ?? 'من غير تنطيط'}. افتح "خطة صحتك" وابدأ.` }) }
  if (a.weigh && now.getDay() === 5 && near('09:00')) out.push({ k: 'weigh', title: 'ميعاد الوزن الأسبوعي', text: 'اتوزن الصبح قبل الأكل وسجله.' })
  const cup = a.water ? ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00'].find(near) : null, h = cup ? await healthOf(q) : null; if (cup && h && (h.water[day] ?? 0) < h.cups) out.push({ k: `water${cup}`, title: 'كوباية مية 💧', text: `شربت ${h.water[day] ?? 0} من ${h.cups} النهارده.` })
  const fresh = out.filter(o => f.told[o.k] !== day); if (fresh.length) await save(q, { ...f, told: { ...f.told, ...Object.fromEntries(fresh.map(o => [o.k, day])) } }); return fresh.map(({ title, text }) => ({ title, text }))
}
/** When the device has to wake for the next one. */
export function nextFit(f: Fit, now = Date.now()): number | null {
  if (!f.me) return null; const l = [f.alarms.meals, f.alarms.move, ...(f.alarms.water ? ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00'] : []), f.alarms.weigh ? '09:00' : null].filter((s): s is string => !!s)
  return l.length ? Math.min(...l.map(s => { const d = new Date(now); d.setHours(+s.slice(0, 2), +s.slice(3), 0, 0); if (+d <= now) d.setDate(d.getDate() + 1); return +d })) : null
}
export const fitTool: Tool = tool('خطة الأكل والتمرين', 'fit_plan', "The user's own diet and exercise plan (home or gym) with Egyptian food, counted from a food table: menu (a day's meals with grams), workout (today's exercises with sets and weights), program (the whole week's strength schedule), how (how an exercise is done), books (the training and nutrition books the plan rests on; with a book's English name, its detailed summary), food (calories of a food or an Egyptian dish), swap (another plate for a meal of today), done (today's exercise is finished), shopping (what to buy for the week), sources. Use it for any question of calories, diet or home exercise before answering from your own knowledge, and give its numbers as they are. The plan itself is set up by the user on the screen: never set a calorie goal, a diet for an illness, or a dose yourself.", {
  action: act(['menu', 'workout', 'food', 'swap', 'done', 'shopping', 'sources', 'program', 'how', 'books']), name: S('for food: the food or dish; for how: the exercise; for books: the book in English'), meal: act(keys(SLOTS)), day: S('YYYY-MM-DD, today when not said'), minutes: N('for done') }, ['action'], async (a: Row, x) => {
  if (a.action === 'sources') return SOURCES.map(s => `- [${s.name}](${s.url}): ${s.what}`).join('\n')
  if (a.action === 'books') return booksText(String(a.name ?? ''))
  if (a.action === 'how') return howTo(String(a.name ?? '')) || 'التمرين ده مش عندي. لو هتشرحه من معلوماتك قول كده.'
  if (a.action === 'food') return foodText(String(a.name ?? '')) || 'مش في جدول الأكل عندي. لو هتجاوب من معلوماتك قول إن الرقم تقدير.'
  const day = /^\d{4}-\d\d-\d\d$/.test(String(a.day ?? '')) ? String(a.day) : dayOf()
  return x.db.tx(async q => { const f = await fitOf(q)
    if (a.action === 'workout') { const me = mine(f); if (!fitView(f, day).move) return `${doctorFirst(me) || 'حالتك محتاجة كلمة الدكتور قبل أي تمرين.'}`; return me.train === 'quiet' ? workoutText(me, day, f.from) : liftText(me, day, f) }
    if (a.action === 'program') { const me = mine(f), v = fitView(f, day); return !v.move ? 'حالتك محتاجة كلمة الدكتور قبل أي تمرين.' : me.train === 'quiet' ? 'خطتك دلوقتي حركة هادية في البيت. لو عايز جدول قوة للبيت أو الجيم اختاره من خطة صحتك > عدّل بياناتي.' : weekText(me, f) }
    if (a.action === 'done') return didMove(q, Number(a.minutes) || of(mine(f), dayOf(), f).minutes)
    if (a.action === 'swap') return swapMeal(q, `${dayOf()}:${String(a.meal ?? 'l')}`)
    if (a.action === 'shopping') return `## مشتريات 7 أيام\n${shopping(planned(f), day, 7, f.swap).filter(i => i.g >= 20).map(i => `- ${i.name}: ${i.g >= 1000 ? `${r1(i.g / 1000)} كيلو` : `${i.g} جم`}`).join('\n')}\n\nالأوزان بعد الطبخ لأغلب الأكل، فالرز والبقول الناشفة حوالي التلت.`
    return menuText(planned(f), day, f.swap) })
})
/** "Today's food", "today's exercise" and "calories of koshari", answered with no model. */
export function fitAsk(text: string): { tool: string; args: Row } | null {
  if (text.length > 60) return null; const s = text.replace(/[\u064b-\u0652]/g, '').replace(/\s+/g, ' ').trim().replace(/[؟?.!]+$/, '').trim(), go = (args: Row) => ({ tool: 'fit_plan', args }); let m
  if (/^(?:هات |وريني |عايز |ابعت )?(?:تمرين|تمارين) (?:النهارد[ةه]|اليوم)$/.test(s)) return go({ action: 'workout' })
  if (/^(?:هات |وريني |ابعت )?جدول (?:التمرين|التمارين|الجيم)(?: بتاعي)?$/.test(s)) return go({ action: 'program' })
  if (/^(?:هات |وريني |ابعت )?(?:[اأ]كل(?:ي)?|وجبات(?:ي)?|دايت|رجيم) (?:النهارد[ةه]|اليوم)$|^(?:ه)?[اآ]كل [اإ]يه النهارد[ةه]$/.test(s)) return go({ action: 'menu' })
  if ((m = s.match(/^(?:كام سعر في|(?:كام )?سعرات|كام سعر(?: حراري)? في) (?:ال)?(.{2,40})$/))) { const name = m[1].replace(/^(?:طبق|حبة|كوباية) /, ''); return foodText(name) ? go({ action: 'food', name }) : null }
  return null
}
export const FIT_ASKS = /(?<!\p{L})(?:ال)?(?:رجيم|دايت|تخسيس|[اأ]خس|سعرات|كالوري|تغذي[ةه]|تمرين|تمارين|جيم|كرش|دهون|بروتين|diet|calor|workout|exercise|lose weight)/iu
export const FIT_NOTE = 'أسئلة الأكل والتخسيس والتمرين: استخدم fit_plan الأول، وقول أرقامه زي ما هي واذكر المصدر. الأكل مصري بيتي وبسيط، من غير وصفات غريبة ولا مكملات ولا أعشاب تخسيس. ماتوعدش بنزول أكتر من كيلو في الأسبوع. ماتعملش نظام لمرض أو حمل أو سن أقل من 18: قول إن الدكتور هو اللي يحدده.'
export const FIT = { PARTS, LIMITS, CASES, LEAVE, GOALS, BUSY }
