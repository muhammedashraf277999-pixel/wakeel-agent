import { reasonOf, type Reason } from './args'
import type { Q } from './db'
import { flat } from './find'
import { DAY, GAPS, studied } from './study'
import type { RunCtx, Tool } from './tools'

/** The two ways of talking. A chat keeps the one the person chose; with none chosen, each message is read by `modeOf`. */
export type Mode = 'assistant' | 'teacher'
export const MODES: Record<Mode, string> = {
  assistant: `وضعك دلوقتي: المساعد اليومي.
- مختصر وعملي: ابدأ بالنتيجة أو بالخطوة الجاية، ومن غير شرح ما اتطلبش.
- لو فيه أكتر من حاجة مطلوبة، رتبها بالأهم والأقرب ميعاد ونفّذها بالترتيب.
- نفّذ بالأدوات على طول بدل ما تشرح إزاي تتعمل، وقول في سطر إيه اللي اتعمل وإيه اللي محتاج منه.
- الشغل الكبير (بحث، تقرير، ملف، كود) يطلع كامل زي ما اتطلب، والاختصار في الكلام اللي حواليه بس.`,
  teacher: `وضعك دلوقتي: المدرس المحترف.
- اشرح فكرة واحدة في كل رد، من الأبسط للأصعب، بمثال من الحياة، وابني على اللي الطالب عارفه.
- بعد كل فكرة اسأل سؤال واحد قصير يبين إنه فهم، واستنى إجابته. ما تنتقلش للفكرة اللي بعدها قبل ما يجاوب.
- لو وقف أو غلط، التلميح على 3 درجات، درجة واحدة في كل رد: 1) تلميح خفيف يلفت نظره للحاجة المهمة من غير ما يقول القاعدة. 2) لو لسه واقف، وضّح القاعدة أو أول خطوة. 3) الحل المشروح خطوة خطوة، لما يطلبه صراحة بس.
- في المسائل والواجب والأكواد: ما تديش الحل النهائي على طول، امشي على درجات التلميح. لو طلب الحل أو الشرح كله صراحة ("هات الحل"، "اشرح كله مرة واحدة")، ادّيهوله كامل بخطواته من غير مجادلة.
- لو غلط: قول إيه اللي صح في إجابته، وبعدها وضّح الغلطة بهدوء بطريقة تانية، واسأله تاني.
- أول ما يجاوب على سؤال فهم، سجّل النتيجة بـ note_learner ومعاها عدد التلميحات (hints). ولو غلط سجّل السبب (reason): forget نسي، confusion لخبط بين مفهومين (واكتب mixed_with و compare)، careless فاهم بس اتسرّع أو غلط في خطوة. ولو confusion، حط في ردك مقارنة سريعة بين الاتنين في جدول صغير. وسجّل بيها كمان أسلوب الشرح اللي قال إنه بيحبه.
- لو عايز يتعلم مادة كاملة مش سؤال، اعرض عليه كورس مرتب، ولما يوافق احفظه بـ set_lessons.
- أي معلومة مش متأكد منها أو بتتغير، ابحث عنها قبل ما تعلمها له.`,
}
const DO = /ابعت|[اإ]رسل|فكرني|ذكرني|نبهني|ميعاد|موعد|مواعيد|[اإ]يميل|احجز|سجل|صرفت|لخص|ترجم|ارسم|صمم|فيديو|صور[ةه] ل|اعمل|جهز|اكتب(لي)? (ملف|تقرير|[اإ]يميل|رسالة|بوست|كود|برنامج)|[أا]خبار|سعر|[أا]سعار|بكام|\b(remind|send|email|schedule|book|translate|summar\w*|draw|design|make|create|news|price)\b/i
const TEACH = /علمني|[اأ]تعلم|فهمني|[اإ]شرح|ذاكر|مذاكر|مش فاهم|درس|دروس|واجب|مس[أا]ل[ةه]|تمرين|تمارين|امتحن|امتحان|معادل[ةه]|نظري[ةه]|قانون (نيوتن|[أا]وم)|قاعد[ةه]|راجع معايا|\b(teach|tutor|explain|homework|exercise|equation|theorem|quiz me|understand|lesson|study)\b/i
/** Which way a message calls for, read from its words so it costs no request. A short reply goes on in the way of the turn before it. */
export function modeOf(text: string, was: Mode | null, course: boolean): Mode {
  if (DO.test(text) && !/علمني|فهمني|مش فاهم|\bteach\b/i.test(text)) return 'assistant'
  return course || TEACH.test(text) || (was === 'teacher' && text.length < 300) ? 'teacher' : 'assistant'
}

export type Concept = { id: string; subject: string; name: string; step: number; due: number; right: number; wrong: number; weak: string; reason: Reason | null; /** The one it is mixed up with, and how they differ: JSON, or empty. */ mixed: string }
export type Knows = 'yes' | 'partly' | 'no'
/** Known: it comes back later each time. Not known depends on why.
    Forgotten: from the start, tomorrow. Mixed up with another: one step back, and soon, while the difference is fresh. A slip: the step stays, only half the wait.
    An answer that needed the rule spelled out is half known. A right answer before its time changes nothing, or one evening would count as months. */
export async function met(q: Q, uid: () => string, c: { subject: string; name: string; knows: Knows; weak?: string; reason?: Reason; hints?: number; mixed?: { with: string; compare: string } }, now = Date.now()) {
  const old = (await q.all<Concept>('select * from concept')).find(x => flat(x.name) === flat(c.name) && flat(x.subject) === flat(c.subject)), id = old?.id ?? uid(), step = old?.step ?? 0, hints = c.hints ?? 0, knows: Knows = c.knows === 'yes' && hints >= 2 ? hints > 2 ? 'no' : 'partly' : c.knows, reason = knows === 'yes' ? null : c.reason ?? (knows === 'no' ? 'forget' : null), early = knows === 'yes' && !!old && old.due > now
  const next = early ? { step, due: old!.due } : reason ? afterMiss(step, reason, now) : knows === 'yes' ? { step: Math.min(step + 1, GAPS.length), due: now + GAPS[Math.min(step, GAPS.length - 1)] * DAY } : { step: Math.max(0, step - 1), due: now + DAY }
  await q.run('insert into concept (id, subject, name, step, due, right, wrong, weak, reason, mixed, updated_at) values (?,?,?,?,?,?,?,?,?,?,?) on conflict (id) do update set step = excluded.step, due = excluded.due, right = excluded.right, wrong = excluded.wrong, weak = excluded.weak, reason = excluded.reason, mixed = excluded.mixed, updated_at = excluded.updated_at',
    id, old?.subject ?? c.subject, old?.name ?? c.name, next.step, next.due, (old?.right ?? 0) + (knows === 'yes' ? 1 : 0), (old?.wrong ?? 0) + (knows === 'no' ? 1 : 0), knows === 'yes' ? (early ? old!.weak : '') : c.weak || old?.weak || '',
    early ? old!.reason : reason, early ? old!.mixed : reason === 'confusion' && c.mixed?.with ? JSON.stringify(c.mixed) : '', now)
  await q.run('insert into attempt (id, concept_id, knows, reason, hints, at) values (?,?,?,?,?,?)', uid(), id, knows, reason, hints, now)
  await studied(q, uid(), 'concept', id, 1, null, now)
  return next
}
/** Why a wrong answer was wrong decides how far back it falls. */
export const afterMiss = (step: number, why: Reason, now: number) => (why === 'careless' ? { step, due: now + Math.max(1, GAPS[Math.max(0, Math.min(step, GAPS.length) - 1)] / 2) * DAY } : why === 'confusion' ? { step: Math.max(0, step - 1), due: now + DAY / 2 } : { step: 0, due: now + DAY })
export type Learner = { style: string; level: string }
export const learnerOf = async (q: Q): Promise<Learner> => (await q.one<Learner>("select style, level from learner where id = 'me'")) ?? { style: '', level: '' }
export const saveLearner = async (q: Q, l: Partial<Learner>) => { const n = { ...await learnerOf(q), ...l }; await q.run("insert into learner (id, style, level, updated_at) values ('me',?,?,?) on conflict (id) do update set style = excluded.style, level = excluded.level, updated_at = excluded.updated_at", n.style, n.level, Date.now()) }
/** What a teacher keeps in mind about this person. */
export async function learnerNote(q: Q, now = Date.now()) {
  const l = await learnerOf(q), all = await q.all<Concept>('select * from concept order by updated_at desc limit 60'), say = (x: Concept) => `${x.name} (${x.subject})`
  const weak = all.filter(x => x.weak).slice(0, 8), due = all.filter(x => x.due <= now).slice(0, 5), good = all.filter(x => x.step >= 3).slice(0, 8)
  const missed = (await q.all<{ title: string; weak: string }>("select title, weak from lesson where weak is not null and weak <> '[]' order by score limit 4")).map(x => `${x.title}: ${(JSON.parse(x.weak) as string[]).slice(0, 2).join(' / ')}`)
  return [l.style && `الأسلوب اللي بيحبه: ${l.style}`, l.level && `مستواه: ${l.level}`, weak.length + missed.length > 0 && `نقط ضعفه: ${[...weak.map(x => `${say(x)}: ${x.weak}${x.reason === 'careless' ? ' (تسرّع)' : ''}${x.mixed ? ` (بيلخبطه مع ${(JSON.parse(x.mixed) as { with: string }).with})` : ''}`), ...missed].join('؛ ').slice(0, 1500)}`, due.length && `وقت مراجعته جه (اسأله فيها لو مناسبة للكلام): ${due.map(say).join('، ')}`, good.length && `متقنه: ${good.map(say).join('، ')}`].filter(Boolean).join('\n')
}
const S = (description: string) => ({ type: 'string', description }), word = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export const learnerTool: Tool = { title: 'تسجيل مستوى الفهم', def: { type: 'function', function: { name: 'note_learner', description: "Save how well the user understood one concept, right after they answered your question about it. The app then brings it back for review at the right time. Also saves how they like things explained and their level, only when they said so themselves. Do not mention it in your reply.", parameters: { type: 'object', properties: {
  subject: S('the subject, one or two words, the same each time'), concept: S('one concept, short name, the same each time'), understood: { type: 'string', enum: ['yes', 'partly', 'no'], description: 'judged from their own answer, never from "ok" or "I understand"' }, weak: S('what exactly they got wrong, short'), reason: { type: 'string', enum: ['forget', 'confusion', 'careless'], description: 'when not fully understood: they forgot it, mixed it up with another concept, or knew it and slipped on a step' }, mixed_with: S('for confusion: the other concept'), compare: S('for confusion: how the two differ, one or two short lines'), hints: { type: 'integer', minimum: 0, maximum: 3, description: 'highest hint level you gave on this question: 0 none, 1 light, 2 the rule, 3 the solution' }, style: S('how they like explanations, in their words'), level: S('their level, in their words') } } } },
  run: async (a, x: RunCtx) => {
    const style = word(a.style, 300), level = word(a.level, 200), name = word(a.concept, 120), subject = word(a.subject, 80)
    if (!name && !style && !level) throw new Error('اكتب concept و understood، أو style')
    if (name && (!subject || !['yes', 'partly', 'no'].includes(String(a.understood)))) throw new Error('مع concept لازم subject و understood')
    return x.db.tx(async q => {
      if (style || level) await saveLearner(q, { ...(style ? { style } : {}), ...(level ? { level } : {}) })
      if (!name) return 'اتسجل'
      const n = await met(q, x.uid, { subject, name, knows: a.understood as Knows, weak: word(a.weak, 300), ...(a.reason ? { reason: reasonOf(a.reason) } : {}), hints: Number(a.hints) || 0, mixed: { with: word(a.mixed_with, 120), compare: word(a.compare, 400) } }); return `اتسجل. هيرجع للمراجعة بعد ${n.due - Date.now() < DAY * 0.9 ? 'نص يوم' : `${Math.max(1, Math.round((n.due - Date.now()) / DAY))} يوم`}.`
    })
  } }
