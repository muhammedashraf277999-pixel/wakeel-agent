import { sha256 } from '@noble/hashes/sha2.js'
import type { Q } from './db'
import { flat } from './find'
import { nextTime, type Repeat } from './planner'
import { bytes, hex, type Row } from './platform'

/** Notes that two devices may both have changed. The newer one stays in its place and the other is kept beside it until the person chooses. */
const WORDS: Record<string, string[]> = { memory: ['body'], rule: ['body', 'keys'], event: ['title', 'note', 'start', 'repeat'] }
/** Keeps the version that lost. Its id is made from what it holds, so the same one is never kept twice. */
export async function keepLoser(q: Q, t: string, loser: Row, winner: Row, at: number) {
  if (!WORDS[t] || WORDS[t].every(k => loser[k] === winner[k])) return false
  const h = hex(sha256(bytes(JSON.stringify([t, loser.id, ...WORDS[t].map(k => loser[k])])))), id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`
  return !!await q.run('insert into clash (id, t, ref, body, at) values (?,?,?,?,?) on conflict do nothing', id, t, loser.id, JSON.stringify(Object.fromEntries(WORDS[t].map(k => [k, loser[k]]))), at)
}
/** Two versions of a row that must become one, whichever arrives: marks earned on either side stay, and the latest review of a concept stands. */
export function blend(t: string, here: Row, there: Row, winner: Row): Row {
  if (t === 'lesson') return { ...winner, passed: Math.max(here.passed, there.passed), tries: Math.max(here.tries, there.tries) }
  if (t !== 'concept') return winner
  const good = (c: Row) => Number.isInteger(c.step) && c.step >= 0 && Number.isFinite(c.due) && c.updated_at <= Date.now() + 86_400_000, [a, b] = [here, there].map(c => (good(c) ? c.updated_at : 0)), last = a === b ? (JSON.stringify([here.step, here.due]) > JSON.stringify([there.step, there.due]) ? here : there) : a > b ? here : there
  return { ...winner, ...last, id: here.id, right: Math.max(here.right, there.right), wrong: Math.max(here.wrong, there.wrong) }
}
/** One concept learned on two devices before they met has two rows. The older id stays with the latest review, and every attempt moves to it. */
export async function oneConcept(q: Q) {
  const by = new Map<string, Row>()
  for (const c of await q.all('select * from concept order by id')) {
    const k = `${flat(c.subject)}|${flat(c.name)}`, old = by.get(k); if (!old) { by.set(k, c); continue }
    const one: Row = { ...blend('concept', old, c, old), id: old.id, subject: old.subject, name: old.name, right: old.right + c.right, wrong: old.wrong + c.wrong }; by.set(k, one)
    await q.run('update concept set step = ?, due = ?, right = ?, wrong = ?, weak = ?, reason = ?, mixed = ?, updated_at = ? where id = ?', one.step, one.due, one.right, one.wrong, one.weak, one.reason, one.mixed, one.updated_at, one.id)
    await q.run('update attempt set concept_id = ? where concept_id = ?', old.id, c.id); await q.run("update study set ref = ? where kind = 'concept' and ref = ?", old.id, c.id); await q.run('delete from concept where id = ?', c.id)
  }
}
/** The person chose: the kept version takes the place of the other, or is let go. */
export async function choose(q: Q, id: string, other: boolean) {
  const c = await q.one('select * from clash where id = ?', id); if (!c) return null
  const body = JSON.parse(c.body) as Row, use = WORDS[c.t], at = c.t === 'event' ? nextTime(body.start, body.repeat as Repeat, Date.now()) : 0
  if (other) await q.run(`update ${c.t} set ${use.map(k => `${k} = ?`).join(', ')}${c.t === 'event' ? ', at = ?, alert_at = ?, stage = 1' : c.t === 'rule' ? ', updated_at = ?' : ''} where id = ?`, ...use.map(k => body[k]), ...(c.t === 'event' ? [at, at > Date.now() ? at : null] : c.t === 'rule' ? [Date.now()] : []), c.ref)
  await q.run('delete from clash where id = ?', id); return c.t as string
}
