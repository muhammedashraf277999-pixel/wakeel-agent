import { FREE, LIFTS, type Gear, type Lift, type Slot } from './lifts'
import { MOVES, type Move } from './moves'

// Strength schedules for the gym and for home. The sets, the loads and the number of days follow the ACSM position stand of 2026
// (each muscle twice a week or more, 2-3 hard sets at 80% or more for strength, about 10 sets a week for size, no need to reach failure).
export const AIMS = { muscle: 'عضلات أكبر', strength: 'قوة أعلى', health: 'صحة ولياقة' } as const, TRAIN = { quiet: 'بيت، حركة هادية', home: 'بيت، جدول قوة', gym: 'الجيم' } as const, GEAR = { dumbbells: 'دمبل', bands: 'أستك مقاومة', bar: 'عقلة' } as const
export type Aim = keyof typeof AIMS
export type Who = { train: keyof typeof TRAIN; aim: Aim; days: number; gear: (keyof typeof GEAR)[]; level: 1 | 2 | 3; limits: string[]; cases: string[]; age: number }
export type Done = { day: string; kg: number; reps: number[] }
export type Gym = { n: number; swap: Record<string, number>; log: Record<string, Done[]> }
export type Work = { id: string; key: string; slot: Slot; name: string; en: string; steps: string[]; watch: string; sides: boolean; secs: number | null; sets: number; lo: number; hi: number; rest: number; step: number; kg: number | null; tip: string; last: string }
type Day = { name: string; slots: [Slot, number][] }
const D = (name: string, ...slots: [Slot, number][]): Day => ({ name, slots })
// The number after a place says which of its exercises to take, so two days of a week do not repeat each other.
const A = D('الجسم كله أ', ['squat', 0], ['press', 0], ['pull', 0], ['ham', 0], ['side', 0], ['core', 0]), B = D('الجسم كله ب', ['hinge', 0], ['over', 0], ['down', 0], ['single', 0], ['bi', 0], ['tri', 0]), C = D('الجسم كله ج', ['squat', 1], ['press', 1], ['pull', 1], ['glute', 0], ['calf', 0], ['core', 1])
const UP1 = D('الجزء العلوي أ', ['press', 0], ['pull', 0], ['over', 0], ['down', 0], ['bi', 0], ['tri', 0]), UP2 = D('الجزء العلوي ب', ['down', 1], ['press', 1], ['pull', 1], ['side', 0], ['rear', 0], ['fly', 0], ['tri', 1]), LOW1 = D('الرجلين أ', ['squat', 0], ['ham', 0], ['single', 0], ['calf', 0], ['core', 0]), LOW2 = D('الرجلين ب', ['hinge', 0], ['squat', 1], ['glute', 0], ['ham', 1], ['calf', 1], ['core', 1])
const PUSH1 = D('دفع أ: صدر وكتف وترايسبس', ['press', 0], ['over', 0], ['press', 1], ['side', 0], ['tri', 0]), PULL1 = D('سحب أ: ضهر وبايسبس', ['down', 0], ['pull', 0], ['rear', 0], ['bi', 0], ['core', 0]), PUSH2 = D('دفع ب: كتف وصدر وترايسبس', ['over', 1], ['press', 1], ['fly', 0], ['side', 1], ['tri', 1]), PULL2 = D('سحب ب: ضهر وبايسبس', ['pull', 1], ['down', 1], ['rear', 1], ['bi', 1], ['core', 1])
const WEEK: Record<number, Day[]> = { 2: [A, B], 3: [A, B, C], 4: [UP1, LOW1, UP2, LOW2], 5: [UP1, LOW1, PUSH2, PULL2, LOW2], 6: [PUSH1, PULL1, LOW1, PUSH2, PULL2, LOW2] }
const ON: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] }
const FILL: Slot[] = ['press', 'squat', 'glute', 'core', 'pull', 'down', 'single', 'hinge', 'calf', 'bi']
const BIG: Slot[] = ['squat', 'hinge', 'press', 'pull', 'over', 'down', 'single']
/** What each place works, a half when it only helps. Counted to see that no muscle is left behind. */
const HIT: Record<Slot, Record<string, number>> = { squat: { 'فخد أمامي': 1, مؤخرة: 0.5 }, single: { 'فخد أمامي': 1, مؤخرة: 1 }, hinge: { 'فخد خلفي': 1, مؤخرة: 1 }, ham: { 'فخد خلفي': 1 }, glute: { مؤخرة: 1 }, calf: { سمانة: 1 }, press: { صدر: 1, ترايسبس: 0.5, كتف: 0.5 }, fly: { صدر: 1 }, over: { كتف: 1, ترايسبس: 0.5 }, side: { كتف: 1 }, pull: { ضهر: 1, بايسبس: 0.5 }, down: { ضهر: 1, بايسبس: 0.5 }, rear: { كتف: 0.5, ضهر: 0.5 }, bi: { بايسبس: 1 }, tri: { ترايسبس: 1 }, core: { بطن: 1 } }

/** A beginner recovers better from fewer days, so more than the level allows is brought down. */
export const daysOf = (w: Who) => Math.min(Math.max(2, w.days), { 1: 4, 2: 5, 3: 6 }[w.level])
/** Heavy lifting is not for these; they train with lighter weights and more repeats. */
export const aimOf = (w: Who): Aim => (w.aim === 'strength' && (w.age >= 65 || w.cases.includes('pressure')) ? 'health' : w.aim)
const free = (m: Move, slot: Slot): Lift => ({ id: m.id, slot, gear: [], level: m.level, step: 0, sides: m.sides, secs: m.secs, name: m.name, en: m.en, steps: m.steps, watch: m.watch, no: m.no })
/** What this person can do for a place, best first. */
export function choices(w: Who, slot: Slot): Lift[] {
  const no = new Set([...w.limits, ...(w.cases.includes('pressure') ? ['pressure'] : [])]), has = (g: Gear) => (w.train === 'gym' ? g === 'gym' : w.gear.includes(g as keyof typeof GEAR)), ok = (l: Lift) => l.level <= w.level && !l.no?.some(x => no.has(x))
  const own = (FREE[slot] ?? []).map(id => MOVES.find(m => m.id === id)!).map(m => free(m, slot)).filter(ok).reverse()
  const l = LIFTS.filter(l => l.slot === slot && l.gear.some(has) && ok(l)); return w.train === 'gym' && l.length ? l : [...l, ...own]
}
const plan = (aim: Aim, level: number, big: boolean) => (aim === 'strength' ? (big ? (level === 1 ? [3, 5, 8, 150] : [4, 4, 6, 180]) : [3, 8, 10, 90]) : aim === 'health' ? (big ? [2, 8, 12, 75] : [2, 10, 15, 60]) : big ? [level === 1 ? 3 : 4, 6, 10, 120] : [3, 10, 15, 75]) as [number, number, number, number]
/** Every sixth week is a light one: a set less and a tenth off the weight. */
export const lightWeek = (n: number, days: number) => Math.floor(n / days) % 6 === 5
export const round = (kg: number, by: number) => Math.max(0, Math.round(kg / by) * by)
/** Reached the top in every set: more weight. Missed the bottom twice running: a tenth less. Otherwise the same weight and one repeat more. */
export function next(log: Done[] | undefined, w: { lo: number; hi: number; step: number }): { kg: number | null; tip: string } {
  const last = log?.at(-1), was = log?.at(-2)
  if (!w.step) return { kg: null, tip: last && last.reps.every(r => r >= w.hi) ? 'كمّلت كل العدات. اختار تمرين أصعب من "بدّله"، أو نزّل أبطأ.' : 'وقف كل مجموعة وانت لسه قادر على عدتين.' }
  if (!last?.kg) return { kg: null, tip: 'أول مرة: اختار وزن تقدر تعمل بيه عدتين كمان بعد ما تخلص.' }
  if (last.reps.every(r => r >= w.hi)) return { kg: last.kg + w.step, tip: `زوّد ${w.step} كيلو، كمّلت كل العدات المرة اللي فاتت 👏` }
  const missed = (d?: Done) => !!d && d.reps.filter(r => r < w.lo).length * 2 >= d.reps.length
  if (missed(last) && missed(was) && was!.kg >= last.kg) return { kg: Math.min(last.kg - Math.min(w.step, last.kg / 2), round(last.kg * 0.9, w.step)), tip: 'قلّلنا الوزن شوية علشان ترجع تكمّل عداتك بشكل مظبوط.' }
  return { kg: last.kg, tip: 'نفس الوزن، وحاول تزود عدة واحدة.' }
}
export function session(w: Who, gym: Gym, n = gym.n): { name: string; light: boolean; list: Work[] } {
  const days = daysOf(w), day = WEEK[days][n % days], light = lightWeek(n, days), aim = aimOf(w), used = new Set<string>()
  // Without tools or with a sore joint some places have nothing to offer, so others fill the day.
  const list: Work[] = []
  const add = ([slot, at]: [Slot, number]): Work[] => {
    const all = choices(w, slot), l = all.filter(x => !used.has(x.id)), key = `${days}:${n % days}:${slot}${at}`; if (!l.length) return []
    const x = l[(at + (gym.swap[key] ?? 0)) % l.length], big = BIG.includes(slot) && x.id !== 'g_legext' && x.id !== 'g_backext'; used.add(x.id)
    const [sets, lo, hi, rest] = plan(aim, w.level, big), log = gym.log[x.id], heavy = next(log, { lo, hi, step: x.step }), last = log?.at(-1)
    return [{ id: x.id, key, slot, name: x.name, en: x.en, steps: x.steps, watch: x.watch, sides: !!x.sides, secs: x.secs ?? null, sets: light ? Math.max(2, sets - 1) : sets, lo, hi, rest, step: x.step, kg: light && heavy.kg && last ? round(last.kg * 0.9, Math.min(x.step, 2.5)) : heavy.kg, tip: light && x.step ? 'أسبوع خفيف: وزن أقل ومجموعة أقل علشان جسمك يستعيد نشاطه.' : heavy.tip, last: last ? `${last.kg ? `${last.kg} كيلو × ` : ''}${last.reps.join('، ')}` : '' }]
  }
  for (const x of day.slots) list.push(...add(x))
  for (const slot of FILL) if (list.length < Math.min(5, day.slots.length)) list.push(...add([slot, 2]))
  return { name: day.name, light, list }
}
/** The days of the week that are for lifting, counted from the day the plan began. */
export const liftDay = (w: Who, since: number) => ON[daysOf(w)].includes(((since % 7) + 7) % 7)
export const week = (w: Who, gym: Gym) => { const days = daysOf(w), start = gym.n - (gym.n % days); return Array.from({ length: days }, (_, i) => { const s = session(w, gym, start + i); return { name: s.name, now: start + i === gym.n, list: s.list.map(x => ({ id: x.id, name: x.name, sets: x.sets, lo: x.lo, hi: x.hi, secs: x.secs })) } }) }
/** Hard sets for each muscle in a week. */
export function weekSets(w: Who, gym: Gym): { name: string; sets: number }[] {
  const by = new Map<string, number>(), days = daysOf(w), start = lightWeek(gym.n, days) ? 0 : gym.n - (gym.n % days); for (let i = 0; i < days; i++) for (const x of session(w, gym, start + i).list) for (const [m, k] of Object.entries(HIT[x.slot])) by.set(m, (by.get(m) ?? 0) + x.sets * k)
  return [...by].map(([name, sets]) => ({ name, sets: Math.round(sets) })).sort((a, b) => b.sets - a.sets)
}
/** The sets that were done, kept under their exercise. The last 30 times are enough to see the way up. */
export function keep(gym: Gym, day: string, sets: { id: string; kg: number; reps: number }[]): Gym {
  const log = { ...gym.log }, by = new Map<string, { kg: number; reps: number[] }>()
  for (const s of sets) { const had = by.get(s.id); if (had) { had.reps.push(s.reps); had.kg = Math.max(had.kg, s.kg) } else by.set(s.id, { kg: s.kg, reps: [s.reps] }) }
  for (const [id, v] of by) log[id] = [...(log[id] ?? []).filter(d => d.day !== day), { day, ...v }].slice(-30)
  return { ...gym, n: gym.n + 1, log }
}
