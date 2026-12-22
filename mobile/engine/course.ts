import type { Q } from './db'
import { ApiError, type Platform, type Row } from './platform'
import type { RunCtx, Tool } from './tools'
import { youtubeId } from './video'
import { wasSeen } from './web'

export const PASS = 70
type Question = { q: string; options: string[]; answer: number; why: string }
const S = (description: string) => ({ type: 'string', description })
const word = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Teaching belongs to a chat: the talk is the classroom, and the lessons, quizzes and marks are kept here. */
export function courseTools(x: RunCtx): Tool[] {
  const chat = x.chatId
  if (!chat) return []
  return [
    { title: 'حفظ دروس الكورس', def: { type: 'function', function: { name: 'set_lessons', description: "Turn this chat into a course when the user wants to learn a subject: saves the ordered lessons on their course page, where they start each lesson, take its quiz and see progress. First find real open sources with web_search (YouTube videos, open courses, guides). Each lesson takes one sitting. Call it again to change the lessons that have not begun; begun lessons stay.", parameters: { type: 'object', required: ['title', 'learner', 'lessons'], properties: {
      title: S('the subject, short'), learner: S('level, weekly time, goal and language of the learner'),
      lessons: { type: 'array', maxItems: 40, items: { type: 'object', required: ['title', 'aim', 'sources'], properties: { title: S('lesson title'), aim: S('what the learner can do after it'), sources: { type: 'array', maxItems: 4, items: { type: 'object', properties: { title: S('source title'), url: S('exact address from search results') }, required: ['title', 'url'] } } } } } } } } },
    run: async a => {
      const list = (Array.isArray(a.lessons) ? a.lessons as Row[] : []).slice(0, 40).map(l => ({ title: word(l?.title, 200), aim: word(l?.aim, 400), sources: (Array.isArray(l?.sources) ? l.sources as Row[] : []).slice(0, 4).map(s => ({ title: word(s?.title, 200), url: word(s?.url, 1000) })) })).filter(l => l.title), title = word(a.title, 150)
      if (!title || !list.length) throw new Error('اكتب title و lessons')
      let lost = 0
      // Only addresses that were really found are kept, so no lesson points to an invented page.
      for (const l of list) l.sources = l.sources.filter(s => { const yt = youtubeId(s.url), good = /^https?:\/\//.test(s.url) && (yt ? x.seen.some(z => z.includes(yt)) : wasSeen(s.url, x.seen)); if (!good) lost++; return good })
      const kept = await x.db.tx(async q => {
        await q.run('insert into course (id, title, learner, created_at) values (?,?,?,?) on conflict (id) do update set title = excluded.title, learner = excluded.learner', chat, title, word(a.learner, 600), Date.now())
        await q.run('delete from lesson where course_id = ? and quiz is null', chat)
        const n = (await q.one<{ n: number }>('select coalesce(max(pos), 0) as n from lesson where course_id = ?', chat))!.n
        for (const [i, l] of list.entries()) await q.run('insert into lesson (id, course_id, pos, title, aim, sources) values (?,?,?,?,?,?)', x.uid(), chat, n + i + 1, l.title, l.aim, JSON.stringify(l.sources))
        return n
      })
      return `اتحفظ ${list.length} درس${kept ? ` بعد ${kept} بدأهم قبل كده` : ''}.${lost ? ` ${lost} رابط اتشال لأنه ماظهرش في أي بحث.` : ''} قول لصاحبك يفتح صفحة الكورس ويبدأ الدرس الأول.`
    } },
    { title: 'تجهيز اختبار', def: { type: 'function', function: { name: 'make_quiz', description: 'Save the quiz of a lesson you just taught. The app shows it, marks it and explains the mistakes, so never write its questions or answers in your reply. 4 to 6 questions that test understanding and use, not memory of words. Wrong options must be believable.', parameters: { type: 'object', required: ['lesson', 'questions'], properties: {
      lesson: { type: 'integer', description: 'lesson number' }, questions: { type: 'array', items: { type: 'object', required: ['q', 'options', 'answer', 'why'], properties: { q: S('question'), options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer', description: 'index of the right option, from 0' }, why: S('why it is right, without naming an option by letter or number') } } } } } } },
    run: async a => {
      const all: Question[] = (Array.isArray(a.questions) ? a.questions as Row[] : []).slice(0, 8).map(z => ({ q: word(z?.q, 600), options: (Array.isArray(z?.options) ? z.options : []).map((o: unknown) => word(o, 300)).slice(0, 6), answer: Number(z?.answer), why: word(z?.why, 800) }))
      if (all.length < 3 || all.some(z => !z.q || z.options.length < 2 || z.options.some(o => !o) || new Set(z.options).size < z.options.length || !Number.isInteger(z.answer) || !z.options[z.answer])) throw new Error('محتاج 3 أسئلة على الأقل، لكل سؤال اختيارات مختلفة و answer رقم الاختيار الصح من 0')
      const mixed = all.map(z => { const right = z.options[z.answer], options = z.options.map(o => [x.p.random(1)[0], o] as const).sort((m, n) => m[0] - n[0]).map(o => o[1]); return { ...z, options, answer: options.indexOf(right) } })
      if (!await x.db.run('update lesson set quiz = ?, task_id = (select task_id from run where id = ?) where course_id = ? and pos = ?', JSON.stringify(mixed), x.runId, chat, Number(a.lesson))) throw new Error('رقم الدرس غير موجود')
      return 'الاختبار جاهز تحت ردك. قول لصاحبك يدوس عليه لما يخلص قراية.'
    } },
  ]
}
/** Marks the answers here, not by a model, so a mark is always right and costs nothing. */
export async function markQuiz(q: Q, id: string, answers: number[]) {
  const l = await q.one('select quiz from lesson where id = ?', id), quiz = JSON.parse(l?.quiz ?? 'null') as Question[] | null
  if (!quiz) throw new ApiError(404, 'غير موجود')
  if (answers.length !== quiz.length) throw new ApiError(400, 'جاوب على كل الأسئلة')
  const results = quiz.map((z, i) => ({ right: z.answer, ok: answers[i] === z.answer, why: z.why })), score = Math.round(100 * results.filter(r => r.ok).length / quiz.length)
  await q.run('update lesson set score = ?, passed = max(passed, ?), tries = tries + 1, weak = ? where id = ?', score, score >= PASS ? 1 : 0, JSON.stringify(quiz.filter((_, i) => !results[i].ok).map(z => z.q)), id)
  return { score, passed: score >= PASS, results }
}
export const courseOf = async (q: Q, chat: string) => { const c = await q.one('select * from course where id = ?', chat); return c ? { ...c, lessons: (await q.all('select * from lesson where course_id = ? order by pos', chat)).map(l => ({ ...l, sources: JSON.parse(l.sources) as { title: string; url: string }[], weak: JSON.parse(l.weak ?? '[]') as string[] })) } as unknown as { id: string; title: string; learner: string; lessons: Row[] } : null }
export const teacher = (c: NonNullable<Awaited<ReturnType<typeof courseOf>>>) => `أنت الأستاذ في كورس "${c.title}". الطالب: ${c.learner}
الدروس:
${c.lessons.map(l => `${l.pos}. ${l.title}${l.passed ? ` (نجح ${l.score}%)` : l.score !== null ? ` (${l.score}%، محتاج مراجعة)` : ''}${l.weak.length ? ` | غلط في: ${l.weak.join(' / ').slice(0, 300)}` : ''}`).join('\n')}
لما يطلب درس: 1) افتح مصادره (watch_video للفيديو، read_page للصفحة) وماتعتمدش على ذاكرتك بس. لو مصدر ما اتفتحش قول ده واعتمد على الباقي أو ابحث عن بديل مفتوح. 2) اكتب الدرس كامل بعناوين ##: الفكرة ببساطة، الشرح خطوة خطوة بأمثلة من الحياة، ملخص الفيديو بأهم نقاطه وتوقيتها ورابطه، أشهر الأخطاء، وتمرين عملي يعمله بإيده. 3) اربطه باللي فات وباللي غلط فيه. 4) في الآخر احفظ الاختبار بـ make_quiz، ومن غيره الدرس مش كامل.
لما يبعت حل تمرين: صححه بهدوء، قول الصح والغلط وليه، وادّيه درجة. لما يسأل: جاوب بمثال، واسأله سؤال قصير تتأكد إنه فهم. ماتقولش الإجابة على طول لو يقدر يوصلها بتلميح.`
