import type { Q } from './db'
import { ApiError, type Row } from './platform'
import type { RunCtx, Tool } from './tools'

export const DAY = 86_400_000, GAPS = [1, 3, 7, 16, 35, 90]
const word = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

/** Every quiz is worth five points and every card one, so the daily goal counts real practice and not time spent. */
export const studied = (q: Q, id: string, kind: string, ref: string, points: number, score: number | null = null, at = Date.now()) => q.run('insert into study (id, kind, ref, points, score, at) values (?,?,?,?,?,?)', id, kind, ref, points, score, at)

export const cardTool: Tool = { title: 'كروت مراجعة', def: { type: 'function', function: { name: 'make_cards', description: "Save study cards from a lesson, video, page or file you have just read. The app shows them and brings each back when it is about to be forgotten, so do not write them in your reply. 8 to 30 cards, one idea each: a short question in front, a short full answer behind, in the user's language.", parameters: { type: 'object', required: ['title', 'cards'], properties: { title: { type: 'string', description: 'subject, short' }, cards: { type: 'array', maxItems: 40, items: { type: 'object', required: ['front', 'back'], properties: { front: { type: 'string' }, back: { type: 'string' } } } } } } } },
  run: async (a, x: RunCtx) => {
    const seen = new Set<string>(), list = (Array.isArray(a.cards) ? a.cards as Row[] : []).slice(0, 40).map(c => ({ front: word(c?.front, 500), back: word(c?.back, 1000) })).filter(c => c.front && c.back && !seen.has(c.front) && seen.add(c.front)), title = word(a.title, 150)
    if (!title || list.length < 2) throw new Error('اكتب title و cards، كل كارت فيه front و back')
    const deck = x.uid(), now = Date.now()
    await x.db.tx(async q => { await q.run('insert into deck (id, title, created_at) values (?,?,?)', deck, title, now); for (const c of list) await q.run('insert into card (id, deck_id, front, back, due) values (?,?,?,?,?)', x.uid(), deck, c.front, c.back, now) })
    return `اتحفظ ${list.length} كارت. قول لصاحبك يفتحهم من الزرار اللي تحت ردك.`
  } }
export async function answerCard(q: Q, uid: () => string, id: string, known: boolean, now = Date.now()) {
  const c = await q.one('select step, due from card where id = ?', id)
  if (!c) throw new ApiError(404, 'غير موجود')
  if (known && c.due > now) return // looked at before its time: nothing changes
  await q.run('update card set step = ?, due = ? where id = ?', known ? Math.min(c.step + 1, GAPS.length - 1) : 0, known ? now + GAPS[c.step] * DAY : now, id)
  await studied(q, uid(), 'card', id, 1, null, now)
}

/** Today, the days in a row, and what the last week brought. Counted from saved answers, so it costs no model. */
export async function progress(q: Q, goal: number | null, now = Date.now()) {
  const days = new Map<string, number>()
  for (const r of await q.all<{ at: number; points: number }>('select at, points from study where at > ? order by at', now - 400 * DAY)) days.set(dayOf(r.at), (days.get(dayOf(r.at)) ?? 0) + r.points)
  const back = (n: number) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return dayOf(+d) }
  let streak = 0
  for (let n = days.has(back(0)) ? 0 : 1; days.has(back(n)); n++) streak++
  const since = now - 7 * DAY, marks = await q.all<{ kind: string; ref: string; score: number }>("select kind, ref, score from study where at > ? and kind <> 'card'", since), cards = (await q.one<{ n: number }>("select count(*) as n from study where at > ? and kind = 'card'", since))!.n
  const passed = [...new Set(marks.filter(m => m.kind === 'lesson' && m.score >= 70).map(m => m.ref))], learned = passed.length ? await q.all<{ title: string }>(`select title from lesson where id in (${passed.map(() => '?').join(',')}) order by course_id, pos`, ...passed) : []
  const weak = (await q.all<{ title: string; course_id: string; weak: string }>("select title, course_id, weak from lesson where weak is not null and weak <> '[]' order by score limit 5")).map(l => ({ title: l.title, course: l.course_id, points: (JSON.parse(l.weak) as string[]).slice(0, 3) }))
  const next = await q.one<{ course: string; name: string; title: string; pos: number }>('select c.id as course, c.title as name, l.title, l.pos from lesson l join course c on c.id = l.course_id where l.passed = 0 order by (select max(at) from study where ref in (select id from lesson where course_id = c.id)) desc, c.created_at desc, l.pos limit 1')
  return { goal, today: days.get(back(0)) ?? 0, streak, reviews: await q.all('select c.id, c.title, count(*) as n from lesson l join course c on c.id = l.course_id where l.review_at <= ? group by c.id', now), cards: (await q.one<{ n: number }>('select count(*) as n from card where due <= ?', now))!.n,
    week: { days: Array.from({ length: 7 }, (_, n) => ({ day: new Date(now - (6 - n) * DAY).getDay(), points: days.get(back(6 - n)) ?? 0 })), quizzes: marks.length, average: marks.length ? Math.round(marks.reduce((n, m) => n + m.score, 0) / marks.length) : null, cards, learned: learned.map(l => l.title), weak }, next: next ?? null }
}

export const flat = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
const flatSql = (c: string) => ['أ', 'إ', 'آ'].reduce((s, l) => `replace(${s}, '${l}', 'ا')`, `replace(replace(lower(${c}), 'ة', 'ه'), 'ى', 'ي')`)
/** Everything the agent has written, found by its words however their letters are spelled. */
export function library(q: Q, find: string, kind: 'all' | 'news' | 'lessons') {
  const text = flatSql("coalesce(c.title, '') || ' ' || t.title || ' ' || t.prompt || ' ' || r.result"), list = flat(find).split(/\s+/).filter(Boolean).slice(0, 8)
  return q.all(`select r.id, t.id as task, t.chat_id as chat, coalesce(c.title, t.title) as title, substr(t.prompt, 1, 120) as asked, r.finished_at as at, substr(r.result, 1, 200) as start, t.digest is not null as news, k.id is not null as course
    from run r join task t on t.id = r.task_id left join chat c on c.id = t.chat_id left join course k on k.id = t.chat_id
    where r.status = 'done' and length(r.result) > 80 ${kind === 'news' ? 'and t.digest is not null' : kind === 'lessons' ? 'and k.id is not null' : ''} ${list.map(() => `and ${text} like ? escape '!'`).join(' ')} order by r.finished_at desc limit 100`, ...list.map(w => `%${w.replace(/[!%_]/g, '!$&')}%`))
}
