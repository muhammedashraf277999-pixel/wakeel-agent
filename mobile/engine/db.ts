import { bareSql } from './find'
import type { RawDb, Row, Val } from './platform'

export type Q = { run(sql: string, ...p: Val[]): Promise<number>; all<T = Row>(sql: string, ...p: Val[]): Promise<T[]>; one<T = Row>(sql: string, ...p: Val[]): Promise<T | undefined> }
export type Db = Q & { tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

const SCHEMA = `
create table setting (k text primary key, v text not null);
create table provider (id text primary key, name text not null, base_url text not null, api_key text not null, model text not null, models text not null, auto integer not null, pos integer not null);
create table saved (id text primary key, title text not null, prompt text not null, pos integer not null);
create table agent (id text primary key, name text not null, instructions text not null, provider_id text references provider on delete set null, model text, max_steps integer not null default 20);
create table tool (id text primary key, source text not null check (source in ('mcp','skill')), ref text not null unique, title text not null, version text not null, hash text not null,
  manifest text not null, endpoint text, headers text, mode text not null default 'ask' check (mode in ('auto','ask','deny')));
create table task (id text primary key, agent_id text not null references agent on delete cascade, title text not null, prompt text not null,
  status text not null check (status in ('queued','running','waiting_approval','waiting_network','waiting_quota','waiting_phone','done','failed','cancelled','scheduled')),
  cron text, next_run_at integer, telegram integer not null default 1, by_run text, version integer not null default 1, created_at integer not null, updated_at integer not null);
create index task_due on task (next_run_at);
create table run (id text primary key, task_id text not null references task on delete cascade, scheduled_for integer not null, status text not null,
  result text, error text, tries integer not null default 0, started_at integer not null, finished_at integer, sent integer not null default 0, send_tries integer not null default 0, send_at integer not null default 0,
  unique (task_id, scheduled_for));
create table step (id text primary key, run_id text not null references run on delete cascade, seq integer not null, kind text not null check (kind in ('model','tool')),
  input text, output text, model text, status text not null, unique (run_id, seq));
create table file (id text primary key, run_id text references run on delete set null, name text not null, mime text not null, size integer not null, data blob not null, created_at integer not null);
create table memory (id text primary key, agent_id text not null references agent on delete cascade, body text not null);
create table audit (id text primary key, action text not null, detail text, at integer not null);
create trigger audit_keep_u before update on audit begin select raise(abort, 'audit is append-only'); end;
create trigger audit_keep_d before delete on audit begin select raise(abort, 'audit is append-only'); end;
pragma user_version = 1;`
const V2 = `
alter table task add column watch integer not null default 0;
alter table task add column after text;
alter table task add column images text;
create table undo (id text primary key, root text not null, path text not null, data blob, at integer not null);
create table event (id text primary key, title text not null, note text not null, at integer not null, before integer not null, repeat text not null check (repeat in ('none','daily','weekly','monthly')),
  alert_at integer, stage integer not null, done integer not null default 0, start integer not null);
create index event_due on event (alert_at);
create table expense (id text primary key, amount real not null, currency text not null, category text not null, note text not null, at integer not null);
create index expense_at on expense (at);
pragma user_version = 2;`
// Every message in a chat is a task, so it has the same tools, approvals and waiting as any other work.
const V3 = `
create table chat (id text primary key, title text not null, created_at integer not null, updated_at integer not null);
alter table task add column chat_id text references chat on delete cascade;
create index task_chat on task (chat_id);
pragma user_version = 3;`

// A course is a chat with lessons. A digest is a repeated task that gathers the news before the model is asked.
const V4 = `
alter table task add column digest text;
create table course (id text primary key references chat on delete cascade, title text not null, learner text not null, created_at integer not null);
create table lesson (id text primary key, course_id text not null references course on delete cascade, pos integer not null, title text not null, aim text not null, sources text not null,
  quiz text, task_id text, score integer, passed integer not null default 0, tries integer not null default 0, weak text, unique (course_id, pos));
pragma user_version = 4;`

// Units, the level test, and reviews that come back after longer and longer breaks.
const V5 = `
alter table lesson add column unit text;
alter table lesson add column review_at integer;
alter table lesson add column review_step integer not null default 0;
create table exam (id text primary key, chat_id text not null references chat on delete cascade, kind text not null, unit text, quiz text not null, task_id text, score integer, passed integer not null default 0, tries integer not null default 0, weak text, created_at integer not null);
create index exam_chat on exam (chat_id);
alter table run add column since integer not null default 0;
create table deck (id text primary key, title text not null, created_at integer not null);
create table card (id text primary key, deck_id text not null references deck on delete cascade, front text not null, back text not null, step integer not null default 0, due integer not null);
create index card_deck on card (deck_id, due);
create table study (id text primary key, kind text not null, ref text not null, points integer not null, score integer, at integer not null);
create index study_at on study (at);
pragma user_version = 5;`

// A chat can have standing instructions (`brief`), such as those of the language tutor.
// A task runs on the device it was made on (`home`, empty for this one). sync_row remembers what the other device has.
const V6 = `
alter table task add column home text;
alter table chat add column brief text;
create table sync_row (t text not null, id text not null, v integer not null, s integer, gone integer not null, h text not null, primary key (t, id)) without rowid;
pragma user_version = 6;`

// Made from the files here, so neither is copied to a backup or another device: the words of each file, page by page, and finished parts of a translation.
const V7 = `
create table file_text (file_id text primary key references file on delete cascade, body text not null);
create table translated (k text primary key, v text not null, at integer not null);
pragma user_version = 7;`

// Films of the studio. Their finished parts stay on this device, so changing one scene makes only that one again.
const V8 = `
alter table task add column film text;
create table film (id text primary key, title text not null, body text not null, created_at integer not null, updated_at integer not null);
create table film_part (film_id text not null references film on delete cascade, scene text not null, kind text not null, hash text not null, meta text not null, data blob not null, primary key (film_id, scene, kind));
pragma user_version = 8;`

// Goals and the items they are cut into. A task that does an item points to it.
const V9 = `
alter table task add column item text;
create table project (id text primary key, title text not null, goal text not null, auto integer not null default 0, round integer not null default 0, closed integer not null default 0, report text, said text, created_at integer not null, updated_at integer not null);
create table item (id text primary key, project_id text not null references project on delete cascade, title text not null, note text not null default '', who text not null, gate integer not null default 0, status text not null, due integer, seq integer not null, task_id text, result text);
create index item_project on item (project_id, seq);
pragma user_version = 9;`

// What was learned from the person's own words, a room for each client or project, and the earlier texts of a result that was changed.
const V10 = `
create table rule (id text primary key, body text not null, keys text not null default '', said text not null default '', created_at integer not null, updated_at integer not null);
create table space (id text primary key, title text not null, about text not null default '', created_at integer not null, updated_at integer not null);
alter table chat add column space_id text;
alter table task add column space_id text;
alter table file add column space_id text;
alter table project add column space_id text;
create table revision (id text primary key, run_id text not null references run on delete cascade, body text not null, note text not null default '', at integer not null);
create index revision_run on revision (run_id, at);
pragma user_version = 10;`

// What each run used of the keys, by model.
const V11 = `
alter table run add column used text;
pragma user_version = 11;`

// Parts fetched for this device only, and passages of the files kept by their meaning. Neither is synced: both can be made again.
const V12 = `
create table pack (name text primary key, data blob not null);
create table passage (file_id text not null references file on delete cascade, page integer not null, at integer not null, model text not null, v blob not null, primary key (file_id, page, at));
pragma user_version = 12;`
// How much of a result has gone out, so nothing is said twice. What was left over from before is not sent again.
const V13 = `
alter table run add column part integer not null default 0;
update run set sent = 1 where sent = 0 and status in ('done','failed');
pragma user_version = 13;`

// Clients with their quotes and invoices, posts to publish, a limit for each key, and rooms that open with a fingerprint.
const V14 = `
alter table space add column person text not null default '';
alter table space add column phone text not null default '';
alter table space add column email text not null default '';
alter table space add column locked integer not null default 0;
alter table event add column space_id text;
alter table provider add column cap integer;
create table bill (id text primary key, space_id text, kind text not null, number integer not null, title text not null, items text not null default '[]', amount real not null, currency text not null default 'EGP', pays text not null default '[]', status text not null default 'open', due integer, note text not null default '', quote_id text, created_at integer not null, updated_at integer not null);
create index bill_space on bill (space_id);
create table post (id text primary key, title text not null, body text not null, place text not null, at integer not null, done integer not null default 0, told integer not null default 0, created_at integer not null);
create index post_at on post (done, at);
pragma user_version = 14;`

// What a reply took into account and what was learned from it, the words a known fact came from, and the person's own changes to what was written for them.
const V15 = `
alter table run add column notes text;
alter table task add column ultra integer not null default 0;
alter table memory add column said text not null default '';
create table edit (id text primary key, was text not null, now text not null, wish text not null default '', at integer not null);
pragma user_version = 15;`
// Long answers and whole files sit in the middle of these rows, so without an index every look walked past all of them, some once a second.
const V16 = `
create index if not exists run_unsent on run (status, send_at) where sent = 0;
create index if not exists run_done on run (status, finished_at);
create index if not exists task_digest on task (status) where digest is not null;
create index if not exists file_new on file (created_at desc, id, name, mime, size);
create index if not exists file_room on file (space_id, run_id, id);
pragma user_version = 16;`

// Which way each chat talks, what the person knows as a learner, and a full-text index of everything said and noted.
// Triggers keep the index, so whoever writes a row (a run, a sync, a restored copy) needs to know nothing about it. It holds no text of its own.
const indexed = (kind: string, table: string, on: string, when: string, body: string) => {
  const out = (id: string) => `delete from seek where rowid = (select n from seek_ref where kind = '${kind}' and ref = ${id}); delete from seek_ref where kind = '${kind}' and ref = ${id};`
  const put = `insert into seek_ref (kind, ref) select '${kind}', new.id where ${when}; insert into seek (rowid, body) select n, ${bareSql(body)} from seek_ref where kind = '${kind}' and ref = new.id;`
  return `create trigger seek_${table}_new after insert on ${table} when ${when} begin ${put} end;
create trigger seek_${table}_set after update of ${on} on ${table} begin ${out('new.id')} ${put} end;
create trigger seek_${table}_del after delete on ${table} begin ${out('old.id')} end;
insert into seek_ref (kind, ref) select '${kind}', id from ${table} new where ${when};
insert into seek (rowid, body) select s.n, ${bareSql(body)} from seek_ref s join ${table} new on new.id = s.ref where s.kind = '${kind}';`
}
const V17 = `
alter table chat add column mode text;
alter table task add column mode text;
create table learner (id text primary key, style text not null default '', level text not null default '', updated_at integer not null);
create table concept (id text primary key, subject text not null, name text not null, step integer not null, due integer not null, right integer not null, wrong integer not null, weak text not null default '', updated_at integer not null);
create index concept_due on concept (due);
create table seek_ref (n integer primary key, kind text not null, ref text not null, unique (kind, ref));
create virtual table seek using fts5(body, content = '', contentless_delete = 1, tokenize = 'unicode61 remove_diacritics 2');
${indexed('run', 'run', 'status, result', "new.status = 'done' and new.result is not null", "(select coalesce(c.title, '') || ' ' || t.title || ' ' || t.prompt from task t left join chat c on c.id = t.chat_id where t.id = new.task_id) || ' ' || new.result")}
${indexed('memory', 'memory', 'body', '1', 'new.body')}
${indexed('event', 'event', 'title, note', '1', "new.title || ' ' || new.note")}
pragma user_version = 17;`

/** Everything that belongs to the person and moves with them, parents before children. Settings go with it too, but have no row of their own here. */
export const KEPT = ['provider', 'agent', 'tool', 'space', 'chat', 'course', 'lesson', 'exam', 'deck', 'card', 'study', 'learner', 'concept', 'attempt', 'task', 'run', 'step', 'revision', 'file', 'memory', 'rule', 'memory_log', 'clash', 'saved', 'event', 'expense', 'bill', 'post', 'film', 'project', 'item'] as const
// When each row was last changed or deleted, kept by triggers so no writer can forget it. A deleted row leaves its id and time, nothing else.
const NOW = "cast(unixepoch('subsec') * 1000 as integer)"
const stamp = (t: string) => ['insert', 'update', 'delete'].map(on => `create trigger touch_${t}_${on} after ${on} on ${t} begin insert into touched (t, id, at, gone) values ('${t}', ${on === 'delete' ? 'old' : 'new'}.id, ${NOW}, ${on === 'delete' ? 1 : 0}) on conflict (t, id) do update set at = excluded.at, gone = excluded.gone; end;`).join('\n')
const V18 = `
create table attempt (id text primary key, concept_id text not null, knows text not null, reason text, hints integer not null default 0, at integer not null);
create index attempt_concept on attempt (concept_id, at);
alter table concept add column reason text;
alter table concept add column mixed text not null default '';
alter table provider add column cap_tokens integer;
alter table provider add column light text;
alter table provider add column strong text;
create table memory_log (id text primary key, t text not null, ref text not null, was text, now text, task_id text, at integer not null, undone integer not null default 0);
create index memory_log_task on memory_log (task_id);
create table clash (id text primary key, t text not null, ref text not null, body text not null, at integer not null);
create table touched (t text not null, id text not null, at integer not null, gone integer not null default 0, primary key (t, id)) without rowid;
${['memory', 'rule', 'event'].map(t => `create trigger ${t}_gone after delete on ${t} begin delete from clash where t = '${t}' and ref = old.id; delete from memory_log where t = '${t}' and ref = old.id and undone = 0; end;`).join('\n')}
${KEPT.map(stamp).join('\n')}
pragma user_version = 18;`

export async function wrap(raw: RawDb): Promise<Db> {
  await raw.exec('pragma foreign_keys = on; pragma journal_mode = wal; pragma secure_delete = on;')
  const { user_version } = (await raw.all('pragma user_version', []))[0]
  if (user_version === 0) await raw.exec(`begin; ${SCHEMA} commit;`)
  if (user_version < 2) await raw.exec(`begin; ${V2} commit;`)
  if (user_version < 3) await raw.exec(`begin; ${V3} commit;`)
  if (user_version < 4) await raw.exec(`begin; ${V4} commit;`)
  if (user_version < 5) await raw.exec(`begin; ${V5} commit;`)
  if (user_version < 6) await raw.exec(`begin; ${V6} commit;`)
  if (user_version < 7) await raw.exec(`begin; ${V7} commit;`)
  if (user_version < 8) await raw.exec(`begin; ${V8} commit;`)
  if (user_version < 9) await raw.exec(`begin; ${V9} commit;`)
  if (user_version < 10) await raw.exec(`begin; ${V10} commit;`)
  if (user_version < 11) await raw.exec(`begin; ${V11} commit;`)
  if (user_version < 12) await raw.exec(`begin; ${V12} commit;`)
  if (user_version < 13) await raw.exec(`begin; ${V13} commit;`)
  if (user_version < 14) await raw.exec(`begin; ${V14} commit;`)
  if (user_version < 15) await raw.exec(`begin; ${V15} commit;`)
  if (user_version < 16) await raw.exec(`begin; ${V16} commit;`)
  if (user_version < 17) await raw.exec(`begin; ${V17} commit;`)
  if (user_version < 18) await raw.exec(`begin; ${V18} commit;`)
  // One connection: statements and transactions take turns, so nothing slips into another caller's transaction.
  let tail: Promise<unknown> = Promise.resolve()
  const turn = <T>(fn: () => Promise<T>) => { const p = tail.then(fn, fn); tail = p.catch(() => {}); return p }
  const q: Q = { run: (s, ...p) => raw.run(s, p), all: (s, ...p) => raw.all(s, p) as Promise<any[]>, one: async (s, ...p) => (await raw.all(s, p))[0] as any }
  return {
    run: (s, ...p) => turn(() => q.run(s, ...p)), all: (s, ...p) => turn(() => q.all(s, ...p)) as Promise<any[]>, one: (s, ...p) => turn(() => q.one(s, ...p)) as Promise<any>,
    tx: fn => turn(async () => {
      await raw.exec('begin immediate')
      try { const r = await fn(q); await raw.exec('commit'); return r } catch (e) { await raw.exec('rollback').catch(() => {}); throw e }
    }),
    close: () => turn(() => raw.close()),
  }
}
