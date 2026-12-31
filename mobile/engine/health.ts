import { z } from 'zod'
import { act, must, N, S } from './care'
import { localText } from './cron'
import type { Q } from './db'
import { tool } from './desk'
import { dayOf } from './life'
import { pdfPage } from './office'
import { saveFile } from './files'
import { ApiError, type Platform, type Row } from './platform'
import type { Tool } from './tools'

// A health and exercise log that the person fills. It counts and shows; it names no illness and gives no dose.
const at = z.number(), id = z.string()
const health = z.object({
  weight: z.array(z.object({ id, at, kg: z.number() })).default([]),
  pressure: z.array(z.object({ id, at, high: z.number(), low: z.number(), pulse: z.number().nullable() })).default([]),
  sugar: z.array(z.object({ id, at, mg: z.number(), when: z.enum(['fasting', 'after', 'random']) })).default([]),
  move: z.array(z.object({ id, at, what: z.string(), min: z.number() })).default([]),
  meal: z.array(z.object({ id, at, name: z.string(), kcal: z.number().nullable() })).default([]),
  water: z.record(z.string(), z.number()).default({}), cups: z.number().default(8), height: z.number().nullable().default(null) })
export type Health = z.infer<typeof health>; export type Kind = 'weight' | 'pressure' | 'sugar' | 'move' | 'meal'
export const KINDS: Record<Kind, string> = { weight: 'الوزن', pressure: 'الضغط', sugar: 'السكر', move: 'التمرين', meal: 'الأكل' }, WHEN = { fasting: 'صايم', after: 'بعد الأكل بساعتين', random: 'في أي وقت' } as const
export const healthOf = async (q: Q): Promise<Health> => { let j: unknown = {}; try { j = JSON.parse((await q.one<{ v: string }>("select v from setting where k = 'health'"))?.v ?? '{}') } catch { /* starts empty */ } const r = health.safeParse(j); return r.success ? r.data : health.parse({}) }
const save = (q: Q, h: Health) => q.run("insert into setting (k, v) values ('health', ?) on conflict (k) do update set v = excluded.v", JSON.stringify(h))
const round = (n: number) => Math.round(n * 10) / 10, mean = (l: number[]) => (l.length ? round(l.reduce((a, b) => a + b, 0) / l.length) : null)
export const bmi = (h: Health) => { const kg = h.weight.at(-1)?.kg; return kg && h.height ? round(kg / (h.height / 100) ** 2) : null }
/** A reading that should not wait. Everything short of that is left to the doctor. */
export function urgent(k: Kind, v: { high?: number; low?: number; mg?: number }) {
  const go = 'ارتاح 5 دقايق وقيس تاني. لو فضلت كده، أو فيه ألم في الصدر أو ضيق نفس أو تنميل أو دوخة شديدة أو تشويش، اتصل بالإسعاف 123 دلوقتي.'
  if (k === 'pressure' && ((v.high ?? 0) >= 180 || (v.low ?? 0) >= 120)) return `⚠️ القراية عالية جداً. ${go}`
  if (k === 'sugar' && (v.mg ?? 100) < 70) return '⚠️ القراية واطية. لو فايق وبتبلع عادي خد حاجة فيها سكر سريع زي نص كوباية عصير، وقيس تاني بعد ربع ساعة. لو فيه إغماء أو لخبطة اتصل بالإسعاف 123.'
  if (k === 'sugar' && (v.mg ?? 100) >= 300) return '⚠️ القراية عالية جداً. قيس تاني واشرب مية وكلم دكتورك النهارده. لو فيه ترجيع أو نفس سريع أو لخبطة اتصل بالإسعاف 123.'
  return ''
}
export const entry = z.object({ kind: z.enum(['weight', 'pressure', 'sugar', 'move', 'meal', 'water', 'height', 'cups']), value: z.number().finite().min(-50).max(10_000).optional(), low: z.number().min(20).max(250).optional(), pulse: z.number().min(20).max(300).nullable().optional(), when: z.enum(['fasting', 'after', 'random']).optional(), name: z.string().trim().max(100).optional() }).strict()
const between = (v: number | undefined, a: number, b: number, why: string) => { if (v === undefined || !(v >= a && v <= b)) throw new ApiError(400, why); return v }
export async function addHealth(q: Q, e: z.infer<typeof entry>, key: string, now = Date.now()): Promise<string> {
  const h = await healthOf(q), day = dayOf(now), base = { id: key, at: now }, done = async (s: string) => { await save(q, h); return s }, push = <T extends { id: string }>(l: T[], x: T) => [...l.filter(y => y.id !== key), x].slice(-1500)
  if (e.kind === 'water') { const n = Math.min(40, Math.max(0, (h.water[day] ?? 0) + (e.value ?? 1))); h.water = Object.fromEntries(Object.entries({ ...h.water, [day]: n }).sort(([a], [b]) => a.localeCompare(b)).slice(-400)); return done(`💧 ${n} من ${h.cups} كوبايات النهارده${n >= h.cups ? '، تمام كده 👏' : ''}`) }
  if (e.kind === 'cups') { h.cups = Math.round(between(e.value, 1, 30, 'عدد الكوبايات من 1 لـ 30')); return done(`هدفك ${h.cups} كوبايات في اليوم.`) }
  if (e.kind === 'height') { h.height = between(e.value, 80, 250, 'اكتب الطول بالسنتيمتر، زي 172'); return done(`طولك ${h.height} سم.`) }
  if (e.kind === 'weight') { const kg = round(between(e.value, 2, 400, 'الوزن كام كيلو؟')), prev = h.weight.at(-1); h.weight = push(h.weight, { ...base, kg }); const d = prev ? round(kg - prev.kg) : 0; return done(`⚖️ ${kg} كجم${d ? `، ${d > 0 ? 'زيادة' : 'نزول'} ${Math.abs(d)} عن آخر مرة` : ''}`) }
  if (e.kind === 'pressure') { const high = Math.round(between(e.value, 50, 300, 'اكتب الضغط زي 120/80')), low = Math.round(between(e.low, 20, 250, 'اكتب الضغط زي 120/80')); if (low >= high) throw new ApiError(400, 'الرقم الأول لازم يبقى أكبر، زي 120/80'); h.pressure = push(h.pressure, { ...base, high, low, pulse: e.pulse ?? null }); const u = urgent('pressure', { high, low }); return done(`🩺 ${high}/${low}${e.pulse ? `، النبض ${e.pulse}` : ''} اتسجل.${u ? `\n${u}` : ''}`) }
  if (e.kind === 'sugar') { const mg = Math.round(between(e.value, 20, 900, 'اكتب السكر بالمللي جرام، زي 110')), when = e.when ?? 'random'; h.sugar = push(h.sugar, { ...base, mg, when }); const u = urgent('sugar', { mg }); return done(`🩸 السكر ${mg} (${WHEN[when]}) اتسجل.${u ? `\n${u}` : ''}`) }
  if (e.kind === 'move') { const min = Math.round(between(e.value, 1, 1440, 'اتمرنت كام دقيقة؟')); h.move = push(h.move, { ...base, what: e.name || 'تمرين', min }); return done(`🏃 ${e.name || 'تمرين'} ${min} دقيقة. الأسبوع ده ${week(h, now)} دقيقة.`) }
  const name = e.name ?? ''; if (name.length < 2) throw new ApiError(400, 'أكلت إيه؟'); h.meal = push(h.meal, { ...base, name, kcal: e.value === undefined ? null : Math.round(between(e.value, 0, 10_000, 'السعرات مش مظبوطة')) }); return done(`🍽️ ${name}${e.value ? ` حوالي ${Math.round(e.value)} سعر` : ''}. النهارده ${eaten(h, day)} سعر تقريباً.`)
}
export const week = (h: Health, now = Date.now()) => h.move.filter(m => m.at > now - 7 * 86_400_000).reduce((n, m) => n + m.min, 0)
export const eaten = (h: Health, day = dayOf()) => h.meal.filter(m => dayOf(m.at) === day).reduce((n, m) => n + (m.kcal ?? 0), 0)
export async function dropHealth(q: Q, kind: Kind, key: string) { const h = await healthOf(q), l = h[kind] as { id: string }[]; if (!l.some(x => x.id === key)) return false; await save(q, { ...h, [kind]: l.filter(x => x.id !== key) }); return true }
export const healthText = (h: Health, now = Date.now()) => { const w = h.weight.at(-1), p = h.pressure.at(-1), s = h.sugar.at(-1), b = bmi(h); return [w ? `- ⚖️ الوزن ${w.kg} كجم (${dayOf(w.at)})${b ? `، مؤشر الكتلة ${b}` : ''}` : '', p ? `- 🩺 الضغط ${p.high}/${p.low} (${localText(new Date(p.at))})` : '', s ? `- 🩸 السكر ${s.mg} ${WHEN[s.when]} (${localText(new Date(s.at))})` : '', `- 💧 المية ${h.water[dayOf(now)] ?? 0} من ${h.cups} كوبايات`, `- 🏃 التمرين ${week(h, now)} دقيقة في آخر 7 أيام`, h.meal.length ? `- 🍽️ أكل النهارده حوالي ${eaten(h, dayOf(now))} سعر` : ''].filter(Boolean).join('\n') }
/** What the doctor needs: averages, the highest and lowest, and every reading with its time. */
export function doctorSheet(h: Health, days: number, name: string, now = Date.now()) {
  const from = now - days * 86_400_000, on = <T extends { at: number }>(l: T[]) => l.filter(x => x.at >= from && x.at <= now), p = on(h.pressure), s = on(h.sugar), w = on(h.weight), m = on(h.move), ltr = (v: string) => `\u2066${v}\u2069`, t = (n: number) => ltr(localText(new Date(n))), range = (l: number[]) => `${Math.min(...l)}-${Math.max(...l)}`
  if (!p.length && !s.length && !w.length) throw new ApiError(400, 'مفيش قرايات ضغط أو سكر أو وزن في المدة دي')
  const sum = [p.length ? `| الضغط | ${Math.round(mean(p.map(x => x.high))!)}/${Math.round(mean(p.map(x => x.low))!)} | ${ltr(`${range(p.map(x => x.high))} / ${range(p.map(x => x.low))}`)} | ${p.length} |` : '', ...(['fasting', 'after', 'random'] as const).map(k => { const l = s.filter(x => x.when === k).map(x => x.mg); return l.length ? `| السكر (${WHEN[k]}) mg/dL | ${mean(l)} | ${ltr(range(l))} | ${l.length} |` : '' }), w.length ? `| الوزن كجم | ${mean(w.map(x => x.kg))} | ${ltr(range(w.map(x => x.kg)))} | ${w.length} |` : ''].filter(Boolean)
  return `# متابعة صحية للدكتور\n\n${name ? `**الاسم:** ${name.replace(/[*|#\n]/g, ' ')}\n\n` : ''}**المدة:** من ${ltr(dayOf(from))} لـ ${ltr(dayOf(now))}\n\n## الملخص\n| القياس | المتوسط | الأقل - الأعلى | عدد القرايات |\n|---|---|---|---|\n${sum.join('\n')}\n${h.height ? `\nالطول ${h.height} سم${bmi(h) ? `، مؤشر كتلة الجسم ${bmi(h)}` : ''}.\n` : ''}${m.length ? `\nالتمرين: ${m.reduce((n, x) => n + x.min, 0)} دقيقة في ${m.length} مرة.\n` : ''}${p.length ? `\n## قرايات الضغط\n| الوقت | الضغط | النبض |\n|---|---|---|\n${p.map(x => `| ${t(x.at)} | ${x.high}/${x.low} | ${x.pulse ?? '-'} |`).join('\n')}\n` : ''}${s.length ? `\n## قرايات السكر\n| الوقت | mg/dL | إمتى |\n|---|---|---|\n${s.map(x => `| ${t(x.at)} | ${x.mg} | ${WHEN[x.when]} |`).join('\n')}\n` : ''}${w.length ? `\n## الوزن\n| اليوم | كجم |\n|---|---|\n${w.map(x => `| ${dayOf(x.at)} | ${x.kg} |`).join('\n')}\n` : ''}\nالقرايات دي سجلها صاحبها بنفسه على تطبيق وكيلي. للمتابعة مع الدكتور ومش تشخيص.\n`
}
export async function doctorPdf(p: Platform, q: Q, key: string, days: number, name: string, runId: string | null = null) { if (!p.pdf) throw new ApiError(400, 'ملفات PDF مش متاحة هنا'); return saveFile(q, key, `متابعة صحية ${dayOf()}.pdf`, await p.pdf(pdfPage(doctorSheet(await healthOf(q), days, name))), runId) }

const num = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v))
export const healthTool: Tool = tool('الصحة والرياضة', 'health_log', "The user's own health log: weight (kg), blood pressure, sugar (mg/dL), water (cups), exercise (minutes) and meals (rough kcal, from the words or a photo of the plate; say it is an estimate). add, list, undo (the last one of a kind), report (a PDF of the readings for the doctor). Record only readings that were said or are clearly shown on a device. Never diagnose, and never suggest a medicine or a dose.", {
  action: act(['add', 'list', 'undo', 'report']), kind: act(['weight', 'pressure', 'sugar', 'water', 'move', 'meal', 'height', 'cups']), value: N('kg, the higher pressure, mg/dL, cups to add, minutes, or kcal'), low: N('the lower pressure'), pulse: N(''), when: act(Object.keys(WHEN)), name: S('the exercise or the meal; for report: whose, if known'), days: N('for report: 30 by default') }, ['action'], async (a, x) => {
  if (a.action === 'list') return healthText(await healthOf(x.db))
  if (a.action === 'report') { const d = Math.round(num(a.days) ?? 30); return `اتحفظ ${await doctorPdf(x.p, x.db, x.uid(), d > 0 && d <= 400 ? d : 30, String(a.name ?? '').slice(0, 80), x.runId)}. فيه المتوسطات وكل القرايات بمواعيدها، وراجعه قبل ما تديه للدكتور.` }
  const kind = must(String(a.kind ?? ''), 'تسجل إيه؟ وزن ولا ضغط ولا سكر؟')
  if (a.action === 'undo') return x.db.tx(async q => { if (kind === 'water') return addHealth(q, { kind, value: -1 }, x.uid()); const last = Object.hasOwn(KINDS, kind) ? (await healthOf(q))[kind as Kind].at(-1) : null; if (!last) throw new ApiError(400, 'مفيش حاجة تتمسح'); await dropHealth(q, kind as Kind, last.id); return `مسحت آخر ${KINDS[kind as Kind]}.` })
  const r = entry.safeParse(Object.fromEntries(Object.entries({ kind, value: num(a.value), low: num(a.low), pulse: num(a.pulse), when: a.when || undefined, name: a.name || undefined }).filter(e => e[1] !== undefined))); if (!r.success) throw new ApiError(400, `قيمة مش مظبوطة: ${r.error.issues[0]?.path.join('.')}`)
  return x.db.tx(q => addHealth(q, r.data, x.uid()))
})
/** "My pressure is 120/80" and the like, kept with no model. */
export function healthAsk(text: string): { tool: string; args: Row } | null {
  if (text.length > 80) return null
  const s = text.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/[\u064b-\u0652]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '').trim(), add = (args: Row) => ({ tool: 'health_log', args: { action: 'add', ...args } }), now = '(?: (?:النهارد[ةه]|دلوقتي|الصبح|بالليل))?'; let m
  if ((m = s.match(new RegExp(`^(?:سجل )?(?:ال)?وزني?(?: بقى)? (\\d{2,3}(?:\\.\\d)?)(?: ?(?:كيلو|كجم|كج))?${now}$`)))) return add({ kind: 'weight', value: +m[1] })
  if ((m = s.match(new RegExp(`^(?:سجل )?(?:ال)?ضغطي?(?: كان)? (\\d{2,3}) ?(?:/|على|\\\\) ?(\\d{2,3})(?: (?:و?ال)?نبض(?:ي)? (\\d{2,3}))?${now}$`)))) return add({ kind: 'pressure', value: +m[1], low: +m[2], ...(m[3] ? { pulse: +m[3] } : {}) })
  if ((m = s.match(new RegExp(`^(?:سجل )?(?:ال)?سكري?(?: كان)? (\\d{2,3})(?: (صايم|فاطر|بعد ال[اأ]كل))?${now}$`)))) return add({ kind: 'sugar', value: +m[1], when: m[2] === 'صايم' ? 'fasting' : m[2] ? 'after' : 'random' })
  if ((m = s.match(/^شربت (?:(\d{1,2}) )?(كوباي[ةه]|كوبايتين|كوبايات|كوب|كوبين|[اأ]كواب) (?:مي[ةه]|ميا[ةه]|ماء)$/))) return add({ kind: 'water', value: m[1] ? +m[1] : /ين$/.test(m[2]) ? 2 : 1 })
  return /^(?:(?:وريني|هات|شوف) )?(?:صحتي|قياساتي|متابع[ةه] صحتي)$/.test(s) ? { tool: 'health_log', args: { action: 'list' } } : null
}
export const HEALTH = /وزن|ضغط|سكر|نبض|سعر(?:ات|ه) ?حراري|كالوري|تمرين|اتمرن|مشيت|جريت|شربت|كوباي|قياسات|صحت|\b(?:weight|blood pressure|sugar|glucose|calories|kcal|workout|exercise|water)\b/iu
export const HEALTH_NOTE = 'قياسات الصحة والمية والتمرين والأكل بـ health_log، وملف الدكتور بـ health_log action=report. سجل اللي اتقال بس، ومن غير تشخيص ولا دوا ولا جرعات.'
