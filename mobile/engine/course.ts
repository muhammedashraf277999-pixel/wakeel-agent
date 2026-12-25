import { reasonOf, type Reason } from './args'
import type { Q } from './db'
import { afterMiss, met } from './learner'
import { ApiError, type Platform, type Row } from './platform'
import type { RunCtx, Tool } from './tools'
import { DAY, GAPS, studied } from './study'
import { youtubeId } from './video'
import { wasSeen } from './web'

export const PASS = 70
type Question = { q: string; options: string[]; answer: number; why: string; /** In a review: the lesson it came from. */ lesson?: string; /** The idea it asks about. */ concept?: string; /** A light hint, then the rule. */ hints?: string[]; /** What choosing each wrong option says about the learner, by its words, since options are shuffled. */ traps?: Record<string, { reason: Reason; with?: string; compare?: string }> }
const S = (description: string) => ({ type: 'string', description })
const word = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Teaching belongs to a chat: the talk is the classroom, and the lessons, quizzes and marks are kept here. */
export function courseTools(x: RunCtx): Tool[] {
  const chat = x.chatId
  if (!chat) return []
  return [
    { title: 'حفظ دروس الكورس', def: { type: 'function', function: { name: 'set_lessons', description: "Turn this chat into a course when the user wants to learn a subject: saves the ordered lessons on their course page, where they start each lesson, take its quiz and see progress. First find real open sources with web_search (YouTube videos, open courses, guides). Each lesson takes one sitting. Call it again to change the lessons that have not begun; begun lessons stay.", parameters: { type: 'object', required: ['title', 'learner', 'lessons'], properties: {
      title: S('the subject, short'), learner: S('level, weekly time, goal and language of the learner'),
      lessons: { type: 'array', maxItems: 40, items: { type: 'object', required: ['title', 'unit', 'aim', 'sources'], properties: { title: S('lesson title'), unit: S('name of its unit; 3 to 6 lessons that belong together share one'), aim: S('what the learner can do after it'), sources: { type: 'array', maxItems: 4, items: { type: 'object', properties: { title: S('source title'), url: S('exact address from search results') }, required: ['title', 'url'] } } } } } } } } },
    run: async a => {
      const list = (Array.isArray(a.lessons) ? a.lessons as Row[] : []).slice(0, 40).map(l => ({ title: word(l?.title, 200), unit: word(l?.unit, 150), aim: word(l?.aim, 400), sources: (Array.isArray(l?.sources) ? l.sources as Row[] : []).slice(0, 4).map(s => ({ title: word(s?.title, 200), url: word(s?.url, 1000) })) })).filter(l => l.title), title = word(a.title, 150)
      if (!title || !list.length) throw new Error('اكتب title و lessons')
      let lost = 0
      // Only addresses that were really found are kept, so no lesson points to an invented page.
      for (const l of list) l.sources = l.sources.filter(s => { const yt = youtubeId(s.url), good = /^https?:\/\//.test(s.url) && (yt ? x.seen.some(z => z.includes(yt)) : wasSeen(s.url, x.seen)); if (!good) lost++; return good })
      const kept = await x.db.tx(async q => {
        await q.run('insert into course (id, title, learner, created_at) values (?,?,?,?) on conflict (id) do update set title = excluded.title, learner = excluded.learner', chat, title, word(a.learner, 600), Date.now())
        await q.run('delete from lesson where course_id = ? and quiz is null', chat)
        const n = (await q.one<{ n: number }>('select coalesce(max(pos), 0) as n from lesson where course_id = ?', chat))!.n
        for (const [i, l] of list.entries()) await q.run('insert into lesson (id, course_id, pos, title, aim, sources, unit) values (?,?,?,?,?,?,?)', x.uid(), chat, n + i + 1, l.title, l.aim, JSON.stringify(l.sources), l.unit || null)
        return n
      })
      return `اتحفظ ${list.length} درس${kept ? ` بعد ${kept} بدأهم قبل كده` : ''}.${lost ? ` ${lost} رابط اتشال لأنه ماظهرش في أي بحث.` : ''} قول لصاحبك يفتح صفحة الكورس ويبدأ الدرس الأول.`
    } },
    { title: 'تجهيز اختبار', def: { type: 'function', function: { name: 'make_quiz', description: 'Save a quiz: of a lesson you just taught, of a whole unit, or a level test before a course. The app shows it, marks it and explains the mistakes, so never write its questions or answers in your reply. 4 to 6 questions for a lesson, 8 to 10 for a unit exam (new questions, more of what they got wrong), 8 for a level test (from very easy to hard), that test understanding and use, not memory of words. Wrong options must be believable.', parameters: { type: 'object', required: ['questions'], properties: {
      of: { type: 'string', enum: ['lesson', 'unit', 'level'] }, lesson: { type: 'integer', description: 'lesson number, for a lesson' }, unit: S('exact unit name, for a unit'), questions: { type: 'array', items: { type: 'object', required: ['q', 'options', 'answer', 'why'], properties: { q: S('question'), options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer', description: 'index of the right option, from 0' }, why: S('why it is right, explained step by step, without naming an option by letter or number'), concept: S('the one idea it asks about, short name, the same each time'), hints: { type: 'array', maxItems: 2, items: { type: 'string' }, description: 'first a light hint that points at what matters, then one that states the rule. Neither gives the answer.' }, wrong: { type: 'array', maxItems: 5, description: 'for each wrong option: what choosing it means', items: { type: 'object', required: ['option', 'reason'], properties: { option: { type: 'integer', description: 'index of the wrong option, from 0' }, reason: { type: 'string', enum: ['forget', 'confusion', 'careless'] }, mixed_with: S('for confusion: the other concept'), compare: S('for confusion: how the two differ, one or two short lines') } } } } } } } } } },
    run: async a => {
      const all: Question[] = (Array.isArray(a.questions) ? a.questions as Row[] : []).slice(0, 12).map(z => ({ q: word(z?.q, 600), options: (Array.isArray(z?.options) ? z.options : []).map((o: unknown) => word(o, 300)).slice(0, 6), answer: Number(z?.answer), why: word(z?.why, 800), ...extras(z) }))
      if (all.length < 3 || all.some(z => !z.q || z.options.length < 2 || z.options.some(o => !o) || new Set(z.options).size < z.options.length || !Number.isInteger(z.answer) || !z.options[z.answer])) throw new Error('محتاج 3 أسئلة على الأقل، لكل سؤال اختيارات مختلفة و answer رقم الاختيار الصح من 0')
      const mixed = mix(x.p, all), of = a.of === 'unit' || a.of === 'level' ? a.of : 'lesson', task = "(select task_id from run where id = ?)"
      if (of !== 'lesson') {
        const unit = of === 'unit' ? word(a.unit, 150) : null
        if (unit !== null && !await x.db.one('select 1 from lesson where course_id = ? and unit = ?', chat, unit)) throw new Error('اسم الوحدة غير موجود في الكورس')
        await x.db.run(`insert into exam (id, chat_id, kind, unit, quiz, task_id, created_at) values (?,?,?,?,?,${task},?)`, x.uid(), chat, of, unit, JSON.stringify(mixed), x.runId, Date.now())
        return `${of === 'unit' ? 'امتحان الوحدة' : 'اختبار تحديد المستوى'} جاهز تحت ردك. قول لصاحبك يدوس عليه.${of === 'level' ? ' ما تعملش الكورس دلوقتي: استنى نتيجته.' : ''}`
      }
      if (!await x.db.run('update lesson set quiz = ?, task_id = (select task_id from run where id = ?) where course_id = ? and pos = ?', JSON.stringify(mixed), x.runId, chat, Number(a.lesson))) throw new Error('رقم الدرس غير موجود')
      return 'الاختبار جاهز تحت ردك. قول لصاحبك يدوس عليه لما يخلص قراية.'
    } },
  ]
}
/** The parts a quiz can do without: a model that leaves them out still makes a working quiz. */
function extras(z: Row): Partial<Question> {
  const options = Array.isArray(z?.options) ? z.options.map((o: unknown) => word(o, 300)) : [], hints = (Array.isArray(z?.hints) ? z.hints : []).map((h: unknown) => word(h, 400)).filter(Boolean).slice(0, 2), concept = word(z?.concept, 120)
  const traps = Object.fromEntries((Array.isArray(z?.wrong) ? z.wrong as Row[] : []).slice(0, 6).flatMap(w => { const o = options[Number(w?.option)]; return o && Number(w.option) !== Number(z.answer) ? [[o, { reason: reasonOf(w.reason), ...(word(w.mixed_with, 120) ? { with: word(w.mixed_with, 120), compare: word(w.compare, 400) } : {}) }]] : [] }))
  return { ...(concept ? { concept } : {}), ...(hints.length ? { hints } : {}), ...(Object.keys(traps).length ? { traps } : {}) }
}
/** Help with one question, a step at a time: a light hint, the rule, and the explained solution only when asked for. Older quizzes have no hints of their own, so wrong options are taken away instead. */
export async function hintOf(q: Q, id: string, n: number, level: 1 | 2 | 3) {
  const l = await quizOf(q, id), z = l && (JSON.parse(l.quiz) as Question[])[n]; if (!z) throw new ApiError(404, 'غير موجود')
  if (level === 3) return { text: z.why || z.options[z.answer], answer: z.answer }
  const own = z.hints?.[level - 1]; if (own) return { text: own }
  const wrong = z.options.map((_, i) => i).filter(i => i !== z.answer), out = wrong.slice(0, Math.min(level, wrong.length - 1))
  return out.length ? { text: `مش ${out.map(i => `"${z.options[i]}"`).join(' ولا ')}. فكر في الباقي.` } : { text: 'اقرا السؤال تاني كلمة كلمة، وجرّب كل اختيار فيه.' }
}
const mix = (p: Platform, l: Question[]) => l.map(z => { const right = z.options[z.answer], options = z.options.map(o => [p.random(1)[0], o] as const).sort((m, n) => m[0] - n[0]).map(o => o[1]); return { ...z, options, answer: options.indexOf(right) } })
/** A lesson quiz and an exam open and are marked the same way. */
export const quizOf = async (q: Q, id: string): Promise<Row | undefined> => await q.one("select id, course_id as course, 'lesson' as kind, pos, title, unit, quiz, tries, review_at from lesson where id = ? and quiz is not null", id)
  ?? await q.one('select id, chat_id as course, kind, null as pos, unit as title, unit, quiz, tries, null as review_at from exam where id = ?', id)
/** Questions from passed lessons whose time has come, the missed ones first. Made here, so it is free and works offline. */
export async function reviewOf(q: Q, p: Platform, uid: () => string, course: string, now = Date.now()) {
  const open = await q.one<{ id: string }>("select id from exam where chat_id = ? and kind = 'review' and tries = 0", course)
  if (open) return open.id
  const due = await q.all('select id, quiz, weak from lesson where course_id = ? and review_at <= ? order by review_at limit 4', course, now)
  if (!due.length) throw new ApiError(404, 'مفيش مراجعة دلوقتي')
  const list = due.flatMap(l => { const weak = JSON.parse(l.weak ?? '[]') as string[]; return (JSON.parse(l.quiz) as Question[]).map(z => [weak.includes(z.q) ? 0 : 1 + p.random(1)[0], z] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, z]) => ({ ...z, lesson: l.id })) }), id = uid()
  await q.run("insert into exam (id, chat_id, kind, quiz, created_at) values (?,?,'review',?,?)", id, course, JSON.stringify(mix(p, list)), now)
  return id
}
/** Marks the answers here, not by a model, so a mark is always right and costs nothing. */
export async function markQuiz(q: Q, uid: () => string, id: string, answers: number[], now = Date.now(), hints: number[] = []) {
  const l = await quizOf(q, id)
  if (!l) throw new ApiError(404, 'غير موجود')
  const quiz = JSON.parse(l.quiz) as Question[]
  if (answers.length !== quiz.length) throw new ApiError(400, 'جاوب على كل الأسئلة')
  const results = quiz.map((z, i) => { const ok = answers[i] === z.answer && (hints[i] ?? 0) < 3, trap = z.traps?.[z.options[answers[i]]]; return { right: z.answer, ok, why: z.why, ...(ok ? {} : { reason: trap?.reason ?? 'forget' as Reason, ...(trap?.with ? { mixed: { with: trap.with, compare: trap.compare ?? '' } } : {}) }) } }), score = Math.round(100 * results.filter(r => r.ok).length / quiz.length), passed = score >= PASS
  await q.run(`update ${l.kind === 'lesson' ? 'lesson' : 'exam'} set score = ?, passed = max(passed, ?), tries = tries + 1, weak = ? where id = ?`, score, passed ? 1 : 0, JSON.stringify(quiz.filter((_, i) => !results[i].ok).map(z => z.q)), id)
  await studied(q, uid(), l.kind, id, 5, score, now)
  // Each idea it asked about joins the learner's own list: a missed one always, a known one when it is already being followed.
  const subject = (await q.one<{ title: string }>('select title from course where id = ?', l.course))?.title ?? 'امتحان تشخيصي'
  if (!l.tries) for (const [i, z] of quiz.entries()) if (z.concept && (!results[i].ok || l.kind === 'level' || await q.one('select 1 from concept where name = ? and subject = ?', z.concept, subject)))
    await met(q, uid, { subject, name: z.concept, knows: results[i].ok ? 'yes' : 'no', weak: results[i].ok ? '' : z.q.slice(0, 300), reason: results[i].reason, hints: hints[i] ?? 0, mixed: results[i].mixed }, now)
  // Remembered: the next review is later. Missed: how far it falls back depends on why, and the worst reason counts. Only the first answer to a review counts.
  if (l.kind === 'lesson' && passed && !l.review_at) await q.run('update lesson set review_at = ?, review_step = 0 where id = ?', now + GAPS[0] * DAY, id)
  if (l.kind === 'review' && !l.tries) for (const from of new Set(quiz.map(z => z.lesson!))) {
    const old = (await q.one<{ n: number }>('select review_step as n from lesson where id = ?', from))?.n; if (old === undefined) continue
    const missed = results.filter((r, i) => quiz[i].lesson === from && !r.ok).map(r => r.reason!), worst = (['forget', 'confusion', 'careless'] as const).find(r => missed.includes(r)), step = Math.min(old + 1, GAPS.length - 1), next = worst ? afterMiss(old, worst, now) : { step, due: now + GAPS[step] * DAY }
    await q.run('update lesson set review_step = ?, review_at = ? where id = ?', next.step, next.due, from)
  }
  return { score, passed, results }
}
export const courseOf = async (q: Q, chat: string) => { const c = await q.one('select * from course where id = ?', chat); return c ? { ...c, lessons: (await q.all('select * from lesson where course_id = ? order by pos', chat)).map(l => ({ ...l, unit: l.unit as string | null, sources: JSON.parse(l.sources) as { title: string; url: string }[], weak: JSON.parse(l.weak ?? '[]') as string[] })), exams: (await q.all("select id, kind, unit, score, passed, tries, weak from exam where chat_id = ? and kind <> 'review' order by created_at desc", chat)).map(e => ({ ...e, weak: JSON.parse(e.weak ?? '[]') as string[] })) } as unknown as { id: string; title: string; learner: string; lessons: Row[]; exams: Row[] } : null }
export const teacher = (c: NonNullable<Awaited<ReturnType<typeof courseOf>>>) => `أنت الأستاذ في كورس "${c.title}". الطالب: ${c.learner}
الدروس:
${c.lessons.map((l, i) => `${l.unit && l.unit !== c.lessons[i - 1]?.unit ? `الوحدة: ${l.unit}\n` : ''}${l.pos}. ${l.title}${l.passed ? ` (نجح ${l.score}%)` : l.score !== null ? ` (${l.score}%، محتاج مراجعة)` : ''}${l.weak.length ? ` | غلط في: ${l.weak.join(' / ').slice(0, 300)}` : ''}`).join('\n')}${c.exams.filter(e => e.score !== null).map(e => `\n${e.kind === 'unit' ? `امتحان الوحدة ${e.unit}` : 'اختبار تحديد المستوى'}: ${e.score}%${e.weak.length ? ` | غلط في: ${e.weak.join(' / ').slice(0, 300)}` : ''}`).join('')}
لما يطلب درس: 1) افتح مصادره (watch_video للفيديو، read_page للصفحة) وماتعتمدش على ذاكرتك بس. لو مصدر ما اتفتحش قول ده واعتمد على الباقي أو ابحث عن بديل مفتوح. 2) اكتب الدرس كامل بعناوين ##: الفكرة ببساطة، الشرح خطوة خطوة بأمثلة من الحياة، ملخص الفيديو بأهم نقاطه وتوقيتها ورابطه، أشهر الأخطاء، وتمرين عملي يعمله بإيده. 3) اربطه باللي فات وباللي غلط فيه. 4) في الآخر احفظ الاختبار بـ make_quiz (of=lesson)، ومن غيره الدرس مش كامل.
لما يطلب امتحان وحدة: make_quiz (of=unit) بأسئلة جديدة على كل دروسها، وأكتر على اللي غلط فيه، وماتكتبش الأسئلة في ردك.
لما يبعت حل تمرين: صححه بهدوء، قول الصح والغلط وليه، وادّيه درجة. لما يسأل: جاوب بمثال، واسأله سؤال قصير تتأكد إنه فهم. ماتقولش الإجابة على طول لو يقدر يوصلها بتلميح.`
