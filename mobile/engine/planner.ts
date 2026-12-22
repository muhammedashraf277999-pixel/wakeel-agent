import { localText } from './cron'
import type { Q } from './db'
import { ApiError } from './platform'

// Appointments, the morning brief and spending. None of this needs a model, so it works with no quota and no internet.
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'
export type Event = { id: string; title: string; note: string; at: number; before: number; repeat: Repeat; alert_at: number | null; stage: number; done: number }
const MIN = 60_000, HOUR = 60 * MIN

export function nextTime(at: number, repeat: Repeat, now: number) {
  const first = new Date(at), d = new Date(at)
  for (let i = 1; +d <= now && repeat !== 'none'; i++) {
    if (repeat === 'monthly') { // the 31st falls back to the last day of a shorter month
      d.setTime(at); d.setDate(1); d.setMonth(first.getMonth() + i)
      d.setDate(Math.min(first.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
    } else d.setDate(d.getDate() + (repeat === 'weekly' ? 7 : 1))
  }
  return +d
}
const firstAlert = (at: number, before: number, now: number) => (before && at - before * MIN > now ? { alert: at - before * MIN, stage: 0 } : { alert: at, stage: 1 })
export async function saveEvent(q: Q, e: { id: string; title: string; note?: string; at: number; before?: number; repeat?: Repeat }) {
  const before = e.before ?? 30, repeat = e.repeat ?? 'none', at = nextTime(e.at, repeat, Date.now())
  if (at < Date.now() - MIN) throw new ApiError(400, 'الموعد ده فات')
  if ((await q.one<{ n: number }>('select count(*) as n from event where done = 0'))!.n >= 500) throw new ApiError(409, 'عندك 500 موعد مفتوح')
  const f = firstAlert(at, before, Date.now())
  await q.run('insert into event (id, title, note, at, before, repeat, alert_at, stage, done, start) values (?,?,?,?,?,?,?,?,0,?) on conflict (id) do update set title = excluded.title, note = excluded.note, at = excluded.at, before = excluded.before, repeat = excluded.repeat, alert_at = excluded.alert_at, stage = excluded.stage, done = 0, start = excluded.start',
    e.id, e.title, e.note ?? '', at, before, repeat, f.alert, f.stage, e.at)
  return at
}
async function roll(q: Q, e: Event & { start: number }) {
  const at = nextTime(e.start, e.repeat, Math.max(Date.now(), e.at)), f = firstAlert(at, e.before, Date.now())
  await q.run('update event set at = ?, alert_at = ?, stage = ?, done = 0 where id = ?', at, f.alert, f.stage, e.id)
}
const get = async (q: Q, id: string) => { const e = await q.one<Event & { start: number }>('select * from event where id = ?', id); if (!e) throw new ApiError(404, 'الموعد غير موجود'); return e }
export async function finishEvent(q: Q, id: string) { const e = await get(q, id); if (e.repeat === 'none') await q.run('update event set done = 1, alert_at = null where id = ?', id); else if (e.stage > 0 || e.at - e.before * MIN <= Date.now()) await roll(q, e) }
export async function snoozeEvent(q: Q, id: string, minutes: number) { await get(q, id); await q.run('update event set alert_at = ?, stage = case when stage = 0 then 1 else stage end, done = 0 where id = ?', Date.now() + minutes * MIN, id) }
/** Alerts due now. Each is moved to its next stage first, so a crash cannot repeat it forever. */
export async function dueEvents(q: Q) {
  const list = await q.all<Event & { start: number }>('select * from event where done = 0 and alert_at <= ? order by alert_at limit 20', Date.now()), out: { e: Event; text: string }[] = []
  for (const e of list) {
    const left = Math.round((e.at - Date.now()) / MIN)
    out.push({ e, text: e.stage === 0 && left > 0 ? `⏰ بعد ${left >= 120 ? `${Math.round(left / 60)} ساعات` : `${left} دقيقة`}: ${e.title}` : e.stage <= 1 ? `🔔 ${left < -10 ? `كان معاده ${localText(new Date(e.at))}` : 'دلوقتي'}: ${e.title}` : `خلصت "${e.title}"؟` })
    // Before → at the time → an hour later → a day later. A repeating one moves to its next date after the first follow-up.
    if (e.stage === 0 && e.at > Date.now()) await q.run('update event set alert_at = at, stage = 1 where id = ?', e.id)
    else if (e.stage <= 1) await q.run('update event set alert_at = ?, stage = 2 where id = ?', Date.now() + HOUR, e.id)
    else if (e.repeat !== 'none') await roll(q, e)
    else if (e.stage === 2) await q.run('update event set alert_at = ?, stage = 3 where id = ?', Date.now() + 24 * HOUR, e.id)
    else await q.run('update event set alert_at = null where id = ?', e.id)
  }
  return out
}
const hm = (t: number) => localText(new Date(t)).slice(11)
export async function brief(q: Q, name: string) {
  const day = new Date(); day.setHours(0, 0, 0, 0)
  const start = +day, end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime(), y = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1).getTime()
  const today = await q.all<Event>('select * from event where done = 0 and at >= ? and at < ? order by at', start, end), late = await q.all<Event>("select * from event where done = 0 and at < ? and repeat = 'none' order by at desc limit 5", start)
  const tasks = await q.all('select title, next_run_at from task where next_run_at >= ? and next_run_at < ? order by next_run_at limit 10', Date.now(), end), waiting = await q.all("select title from task where status = 'waiting_approval' limit 5")
  const spent = await q.all<{ currency: string; total: number }>('select currency, sum(amount) as total from expense where at >= ? and at < ? group by currency', y, start)
  const part = (title: string, rows: string[]) => (rows.length ? `${title}\n${rows.map(r => `• ${r}`).join('\n')}` : '')
  return [`صباح الخير يا ${name.split(' ')[0]} ☀️`, part('مواعيدك النهارده:', today.map(e => `${hm(e.at)} ${e.title}`)) || 'مفيش مواعيد النهارده.', part('فاتت ولسه ما خلصتش:', late.map(e => e.title)),
    part('هشتغلك على:', tasks.map(r => `${hm(r.next_run_at)} ${r.title}`)), part('مستني موافقتك:', waiting.map(r => r.title)), spent.length ? `صرفت امبارح ${spent.map(r => `${r.total} ${r.currency}`).join(' و')}.` : ''].filter(Boolean).join('\n\n')
}
/** Expenses of one month (YYYY-MM), with totals. */
export async function spending(q: Q, month: string) {
  const [y, m] = month.split('-').map(Number), a = +new Date(y, m - 1, 1), b = +new Date(y, m, 1)
  return { items: await q.all<{ id: string; amount: number; currency: string; category: string; note: string; at: number }>('select * from expense where at >= ? and at < ? order by at desc limit 1000', a, b),
    totals: await q.all<{ category: string; currency: string; total: number }>('select category, currency, round(sum(amount), 2) as total from expense where at >= ? and at < ? group by category, currency order by total desc', a, b) }
}
export const parseLocal = (s: unknown) => { const m = typeof s === 'string' ? s.match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/) : null; return m ? +new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 9), +(m[5] ?? 0)) : null }
