import type { Db, Q } from './db'
import type { Val } from './platform'

export const SHUT = 'المساحة دي مقفولة. افتحها من "العملاء والمشاريع"'
export const MASK = 'موعد في مساحة مقفولة'
/** The same database without what is inside these rooms. Each read sees filtered tables under their usual names, so no tool
    has to remember the lock, and `main.file` still means the whole table. Appointments stay, so their time counts as taken,
    but without their words. */
export function veil(db: Db, rooms: string[]): Db {
  if (!rooms.length) return db
  const shut = rooms.map(r => `'${r.replace(/'/g, "''")}'`).join(','), out = (col: string) => `coalesce(${col}, '') not in (${shut})`
  const head = `with space as (select * from main.space where id not in (${shut})), chat as (select * from main.chat where ${out('space_id')}),
    task as (select * from main.task where ${out('space_id')} and coalesce(chat_id, '') not in (select id from main.chat where space_id in (${shut}))),
    run as (select * from main.run where task_id in (select id from task)), project as (select * from main.project where ${out('space_id')}),
    item as (select * from main.item where project_id in (select id from project)), bill as (select * from main.bill where ${out('space_id')}),
    file as (select f.* from main.file f where ${out('coalesce(f.space_id, (select t.space_id from main.run r join main.task t on t.id = r.task_id where r.id = f.run_id))')}),
    event as (select id, case when space_id in (${shut}) then '${MASK}' else title end as title, case when space_id in (${shut}) then '' else note end as note, at, before, repeat, alert_at, stage, done, start, space_id from main.event) `
  const see = (q: Q): Q => ({ run: (sql, ...p) => q.run(sql, ...p), all: <T>(sql: string, ...p: Val[]) => q.all<T>(/^\s*select\b/i.test(sql) ? head + sql : sql, ...p), one: <T>(sql: string, ...p: Val[]) => q.one<T>(/^\s*select\b/i.test(sql) ? head + sql : sql, ...p) })
  return { ...see(db), tx: fn => db.tx(q => fn(see(q))), close: () => db.close() }
}
