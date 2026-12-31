import { z } from 'zod'
import { localText } from './cron'
import type { Q } from './db'
import { tool } from './desk'
import { flat } from './find'
import { NOTION } from './groups'
import { ApiError, type Row } from './platform'
import type { Tool } from './tools'

// Small daily helpers that need no model: habits with their streak, notes and lists, and focus time.
const life = z.object({
  habits: z.array(z.object({ id: z.string(), name: z.string(), days: z.array(z.string()) })).default([]),
  notes: z.array(z.object({ id: z.string(), text: z.string(), list: z.string(), at: z.number(), done: z.boolean() })).default([]),
  focus: z.object({ id: z.string(), about: z.string(), from: z.number(), until: z.number() }).nullable().default(null),
  spent: z.record(z.string(), z.number()).default({}) })
export type Life = z.infer<typeof life>
export const NOTES = 'ملاحظات', /** What is in the kitchen, and what is to be bought. */ HOME = 'في البيت', BUY = 'المشتريات'
export const lifeOf = async (q: Q): Promise<Life> => { const v = (await q.one<{ v: string }>("select v from setting where k = 'life'"))?.v; let j: unknown = {}; try { j = JSON.parse(v ?? '{}') } catch { /* starts empty */ } const r = life.safeParse(j); return r.success ? r.data : life.parse({}) }
const save = (q: Q, l: Life) => q.run("insert into setting (k, v) values ('life', ?) on conflict (k) do update set v = excluded.v", JSON.stringify(l))
export const dayOf = (at = Date.now()) => localText(new Date(at)).slice(0, 10)
const before = (day: string, n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return dayOf(+d) }
/** Days in a row up to today. Today itself may still be open. */
export function streak(days: string[], today = dayOf()) { const has = new Set(days); let n = 0; for (let i = has.has(today) ? 0 : 1; has.has(before(today, i)); i++) n++; return n }
const same = (a: string, b: string) => { const f = (s: string) => flat(s).replace(/(?<!\p{L})(?:ال|عاده|عادة)/gu, '').replace(/\s+/g, ' ').trim(), x = f(a), y = f(b); return x === y || (x.length > 2 && y.length > 2 && (x.includes(y) || y.includes(x))) }
const found = <T extends { id: string }>(l: T[], key: string, name: (x: T) => string) => l.find(x => x.id === key) ?? l.find(x => flat(name(x)) === flat(key)) ?? l.find(x => same(name(x), key))

export async function addHabit(q: Q, id: string, name: string) {
  const l = await lifeOf(q); name = name.trim().slice(0, 80); if (name.length < 2) throw new ApiError(400, 'اكتب اسم العادة')
  if (l.habits.some(h => h.id === id || flat(h.name) === flat(name))) return `عادة "${name}" موجودة عندك.`
  if (l.habits.length >= 20) throw new ApiError(409, 'عندك 20 عادة. امسح واحدة الأول')
  await save(q, { ...l, habits: [...l.habits, { id, name, days: [] }] }); return `تمام، ضفت عادة "${name}". لما تعملها قولي "عملت ${name}".`
}
export async function markHabit(q: Q, key: string, done: boolean, day = dayOf()) {
  const l = await lifeOf(q), h = found(l.habits, key, x => x.name); if (!h) throw new ApiError(404, `مفيش عادة باسم "${key}"`)
  h.days = done ? [...new Set([...h.days, day])].sort().slice(-400) : h.days.filter(d => d !== day); await save(q, l)
  const n = streak(h.days); return done ? `برافو ✅ ${h.name}${n > 1 ? `: ${n} يوم ورا بعض 🔥` : ''}` : `شلت علامة النهارده من "${h.name}".`
}
export async function dropHabit(q: Q, key: string) { const l = await lifeOf(q), h = found(l.habits, key, x => x.name); if (!h) return 'مفيش عادة بالاسم ده.'; await save(q, { ...l, habits: l.habits.filter(x => x !== h) }); return `مسحت عادة "${h.name}".` }
export const habitsText = (l: Life, today = dayOf()) => (l.habits.length ? `## عاداتك النهارده\n${l.habits.map(h => `- ${h.days.includes(today) ? '✅' : '⬜'} ${h.name}${streak(h.days, today) ? ` (${streak(h.days, today)} 🔥)` : ''}`).join('\n')}` : 'لسه مفيش عادات. قولي "ضيف عادة المشي" وأنا أتابعها معاك.')

export async function addNote(q: Q, uid: () => string, text: string, list = NOTES, id = uid()) {
  const l = await lifeOf(q), items = (list === NOTES ? [text] : text.split(/\s*[،,\n]\s*(?:و(?=\p{L}{3}))?/u)).map(s => s.trim().slice(0, 2000)).filter(Boolean); if (!items.length) throw new ApiError(400, 'اكتب الملاحظة')
  if (l.notes.some(n => n.id === id)) return 'محفوظة خلاص.'
  if (l.notes.length + items.length > 1000) throw new ApiError(409, 'عندك ألف ملاحظة. امسح القديم الأول')
  list = list.trim().slice(0, 40) || NOTES; list = l.notes.find(n => same(n.list, list))?.list ?? list
  await save(q, { ...l, notes: [...l.notes, ...items.map((s, i) => ({ id: i ? uid() : id, text: s, list, at: Date.now(), done: false }))] }); return list === NOTES ? `اتحفظت في ملاحظاتك: ${items[0].slice(0, 120)}` : `ضفت ${items.length > 1 ? `${items.length} حاجات` : `"${items[0].slice(0, 80)}"`} لقايمة ${list}.`
}
export async function markNote(q: Q, key: string, done: boolean) { const l = await lifeOf(q), n = found(l.notes.filter(x => x.done !== done), key, x => x.text) ?? l.notes.find(x => x.id === key); if (!n) throw new ApiError(404, 'مش لاقيها في قوايمك'); n.done = done; await save(q, l); return `${done ? '✅' : '⬜'} ${n.text.slice(0, 120)}` }
export async function dropNote(q: Q, key: string) { const l = await lifeOf(q), n = found(l.notes, key, x => x.text); if (!n) return 'مش لاقيها في قوايمك.'; await save(q, { ...l, notes: l.notes.filter(x => x !== n) }); return `مسحت: ${n.text.slice(0, 120)}` }
/** What was ticked as bought is now at home. */
export async function putAway(q: Q) {
  const l = await lifeOf(q), got = l.notes.filter(n => n.done && same(n.list, BUY)), have = new Set(l.notes.filter(n => n.list === HOME).map(n => flat(n.text))); if (!got.length) return 'علّم الأول على اللي اشتريته.'
  await save(q, { ...l, notes: l.notes.flatMap(n => (got.includes(n) ? (have.has(flat(n.text)) ? [] : [{ ...n, list: HOME, done: false, at: Date.now() }]) : [n])) }); return `تمام، ${got.map(n => n.text).join('، ').slice(0, 300)} بقوا في البيت.`
}
/** The notes themselves, or one list. */
export function notesText(l: Life, list = '') {
  const on = l.notes.filter(n => !list || same(n.list, list)); if (!on.length) return list ? `مفيش حاجة في ${list}.` : 'لسه مفيش ملاحظات. قولي "سجل ملاحظة: ..." أو "ضيف لبن لقايمة المشتريات".'
  return [...new Set(on.map(n => n.list))].map(k => `## ${k}\n${on.filter(n => n.list === k).sort((a, b) => Number(a.done) - Number(b.done) || b.at - a.at).slice(0, 40).map(n => (k === NOTES ? `- ${n.text} (${dayOf(n.at)})` : `- ${n.done ? '✅' : '⬜'} ${n.text}`)).join('\n')}`).join('\n\n')
}

const closeFocus = (l: Life, now: number) => { const f = l.focus!, n = Math.floor((Math.min(now, f.until) - f.from) / 60_000), day = dayOf(f.from); return { ...l, focus: null, spent: Object.fromEntries(Object.entries({ ...l.spent, [day]: (l.spent[day] ?? 0) + Math.max(0, n) }).sort().slice(-90)) } }
export async function startFocus(q: Q, id: string, minutes: number, about = '') {
  const l = await lifeOf(q), now = Date.now(), n = Math.min(180, Math.max(1, Math.round(minutes) || 25)); if (l.focus?.id === id) return 'العداد شغال.'
  await save(q, { ...(l.focus ? closeFocus(l, now) : l), focus: { id, about: about.trim().slice(0, 120), from: now, until: now + n * 60_000 } }); return `⏱️ بدأنا ${n} دقيقة تركيز${about.trim() ? ` على ${about.trim()}` : ''}. هنبهك لما تخلص.`
}
export async function stopFocus(q: Q) { const l = await lifeOf(q); if (!l.focus) return 'مفيش وقت تركيز شغال.'; const n = closeFocus(l, Date.now()); await save(q, n); return `وقفته. ركزت النهارده ${n.spent[dayOf()] ?? 0} دقيقة.` }
/** The focus time that has just ended, told once. */
export async function endedFocus(q: Q) { const l = await lifeOf(q); if (!l.focus || l.focus.until > Date.now()) return null; const f = l.focus, n = closeFocus(l, Date.now()); await save(q, n); return `⏱️ خلص وقت التركيز${f.about ? ` على ${f.about}` : ''}. خد 5 دقايق راحة. مجموعك النهارده ${n.spent[dayOf(f.from)]} دقيقة.` }
const focusText = (l: Life) => { const today = dayOf(), week = Array.from({ length: 7 }, (_, i) => l.spent[before(today, i)] ?? 0).reduce((a, b) => a + b, 0); return `${l.focus ? `شغال دلوقتي: فاضل ${Math.max(1, Math.ceil((l.focus.until - Date.now()) / 60_000))} دقيقة${l.focus.about ? ` على ${l.focus.about}` : ''}.\n` : ''}ركزت النهارده ${l.spent[today] ?? 0} دقيقة، وآخر 7 أيام ${week} دقيقة.` }
/** What the morning and evening say of the habits. */
export const habitLine = async (q: Q) => { const l = await lifeOf(q), today = dayOf(), open = l.habits.filter(h => !h.days.includes(today)); return l.habits.length ? (open.length ? `🔁 عاداتك اللي لسه النهارده: ${open.map(h => h.name).join('، ')}` : '🔁 خلصت كل عاداتك النهارده 🔥') : '' }

const S = (description: string, more: object = {}) => ({ type: 'string', description, ...more }), act = (l: string[]) => S('', { enum: l })
export const lifeTools: Tool[] = [
  tool('عاداتك', 'habits', 'Habits the user follows each day, with their streak: add one, mark it done or undo it for today, list, remove.', { action: act(['add', 'done', 'undo', 'list', 'remove']), name: S('habit name') }, ['action'], (a, x) => x.db.tx(async q => { const n = String(a.name ?? '').trim(); if (a.action !== 'list' && !n) throw new Error('اكتب اسم العادة'); return a.action === 'add' ? addHabit(q, x.uid(), n) : a.action === 'done' ? markHabit(q, n, true) : a.action === 'undo' ? markHabit(q, n, false) : a.action === 'remove' ? dropHabit(q, n) : habitsText(await lifeOf(q)) })),
  tool('ملاحظات وقوايم', 'notes', "The user's quick notes and lists (shopping, ideas, packing) kept in this app: add, list, mark done, remove. Leave list out for a plain note. Several things for a list go in one text, split by commas. Not for appointments (add_event), and not when they say Notion or Sheets.", { action: act(['add', 'list', 'done', 'remove']), text: S('the note, or the item to find'), list: S('list name') }, ['action'], (a, x) => x.db.tx(async q => { const s = String(a.text ?? '').trim(), k = String(a.list ?? '').trim(); if (a.action !== 'list' && !s) throw new Error('اكتب النص'); return a.action === 'add' ? addNote(q, x.uid, s, k || NOTES) : a.action === 'done' ? markNote(q, s, true) : a.action === 'remove' ? dropNote(q, s) : notesText(await lifeOf(q), k) })),
  tool('وقت تركيز', 'focus_timer', 'A focus timer that alerts the user when it ends, and counts focused minutes.', { action: act(['start', 'stop', 'stats']), minutes: { type: 'integer', description: '25 by default' }, about: S('what they work on') }, ['action'], (a, x) => x.db.tx(async q => (a.action === 'start' ? startFocus(q, x.uid(), Number(a.minutes) || 25, String(a.about ?? '')) : a.action === 'stop' ? stopFocus(q) : focusText(await lifeOf(q))))) ]

/** Short plain orders for these, answered with no model. */
export function lifeAsk(text: string): { tool: string; args: Row } | null {
  if (text.length > 300 || NOTION.test(text) || /شيت|sheet|جوجل|google/i.test(text) || /[؟?]\s*$/.test(text)) return null
  const s = text.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\u064b-\u0652]/g, '').trim().replace(/[.!]+$/, ''); let m: RegExpMatchArray | null
  if ((m = s.match(/^(?:[اأإ]?بد[أا]|شغل|عايز|[اأإ]?عمل)(?:لي|لى)?\s*(?:وقت |جلسة |جلسه |مؤقت |تايمر )?(?:ال)?(?:تركيز|بومودورو|[أا]ركز)(?:\s*(?:لمد[ةه] |ل)?(\d{1,3})\s*(?:دقيق[ةه]|دقايق|دقائق))?(?:\s+(?:على|في)\s+(.{2,100}))?$/))) return { tool: 'focus_timer', args: { action: 'start', minutes: Number(m[1]) || 25, ...(m[2] ? { about: m[2] } : {}) } }
  if (/^(?:وقف|[اأإ]وقف|[اأإ]نهي|خلص)\s*(?:وقت |جلسة )?(?:ال)?(?:تركيز|بومودورو|تايمر|مؤقت)$/.test(s)) return { tool: 'focus_timer', args: { action: 'stop' } }
  if ((m = s.match(/^(?:سجل|[اأإ]?كتب|ضيف|[اأإ]ضف|دون|احفظ)(?:لي|لى|ي)?\s*(?:عندك\s*)?(?:ال)?(?:ملاحظ[ةه]|نوت|فكر[ةه])\s*(?:دي|جديدة)?\s*[:：،-]?\s+([\s\S]{2,280})$/)) && !/^(?:عن|على|في)\s/.test(m[1])) return { tool: 'notes', args: { action: 'add', text: m[1].trim() } }
  if ((m = s.match(/^(?:ضيف|[اأإ]ضف|حط|زود)(?:لي|لى|ي)?\s+([\s\S]{2,200}?)\s+(?:ل|على|في|الى |إلى )\s?(?:ال)?(?:قايم[ةه]|قائم[ةه]|لست[ةه])\s+((?:ال)?\p{L}[\p{L} ]{1,30})$/u)) && !/^(?:مهمة|مهمه|ميعاد|موعد)/.test(m[1])) return { tool: 'notes', args: { action: 'add', text: m[1].trim(), list: m[2].trim() } }
  if (/^(?:[اأإ]?عرض|وريني|هات|هاتلي|شوف|[اأإ]يه|افتح)?\s*(?:لي\s*)?(?:كل\s*)?(?:ملاحظاتي|نوتاتي|النوتس|قوايمي)$/.test(s)) return { tool: 'notes', args: { action: 'list' } }
  if ((m = s.match(/^(?:[اأإ]?عرض|وريني|هات|هاتلي|شوف|افتح)\s*(?:لي\s*)?(?:ال)?(?:قايم[ةه]|قائم[ةه]|لست[ةه])\s+((?:ال)?(?:مشتريات|طلبات|سوبر ?ماركت))$/))) return { tool: 'notes', args: { action: 'list', list: m[1] } }
  if ((m = s.match(/^(?:ضيف|[اأإ]ضف|سجل|تابع)(?:لي|لى|ي)?\s*(?:معايا\s*)?عاد[ةه]\s*(?:جديدة\s*)?[:،]?\s*(.{2,60})$/))) return { tool: 'habits', args: { action: 'add', name: m[1].trim() } }
  if ((m = s.match(/^(?:عملت|خلصت|تممت)\s+عاد[ةه]\s+(.{2,60})$/))) return { tool: 'habits', args: { action: 'done', name: m[1].trim() } }
  if (/^(?:[اأإ]?عرض|وريني|هات|هاتلي|شوف|[اأإ]يه)?\s*(?:لي\s*)?عاداتي(?: النهارد[ةه])?$/.test(s)) return { tool: 'habits', args: { action: 'list' } }
  return null
}
/** "I did my walk": known only by the names of the person's own habits. */
export async function habitDone(q: Q, text: string) { const m = text.trim().replace(/[.!]+$/, '').match(/^(?:عملت|خلصت)\s+(.{2,60})$/); if (!m) return null; const h = (await lifeOf(q)).habits.find(x => flat(x.name) === flat(m[1])); return h ? { tool: 'habits', args: { action: 'done', name: h.name } as Row } : null }
