import { v7 } from 'uuid'
import { z } from 'zod'
import { vault } from './crypto'
import type { Db } from './db'
import { HttpError } from './http'
import { cronError, nextRun, validZone } from './schedule'

export const taskFields = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  prompt: z.string().trim().min(1).max(20_000),
  agentId: z.uuid().optional(),
  priority: z.int().min(1).max(4).default(2),
  runAt: z.iso.datetime({ offset: true }).nullish(),
  cron: z.string().max(100).nullish(),
  timezone: z.string().max(60).refine(validZone).optional(),
  telegram: z.boolean().default(true),
}).strict()
export type TaskFields = z.output<typeof taskFields>

const titleOf = (t: { title?: string; prompt: string }) => t.title ?? t.prompt.split('\n')[0].slice(0, 80)

export async function createTask(c: Db, who: { tenantId: string; userId: string }, t: TaskFields, opts: { id?: string; byRun?: string } = {}) {
  const id = opts.id ?? v7()
  const tz = t.timezone ?? (await c.query('select timezone from tenants')).rows[0].timezone
  const bad = t.cron && cronError(t.cron, tz)
  if (bad) throw new HttpError(400, bad)
  const { rows: [n] } = await c.query("select count(*)::int as n from tasks where deleted_at is null and status in ('queued','scheduled','running','waiting_approval')")
  if (n.n >= 300) throw new HttpError(409, 'عندك 300 مهمة مفتوحة، امسح بعضها الأول')
  const agent = (await c.query('select id from agents where is_enabled and ($1::uuid is null or id = $1) order by id limit 1', [t.agentId ?? null])).rows[0]
  if (!agent) throw new HttpError(409, 'أنشئ وكيلاً واربطه بنموذج الأول')
  const at = t.cron ? nextRun(t.cron, tz) : t.runAt ? new Date(t.runAt) : new Date()
  const v = await vault(c, who.tenantId)
  // The id comes from the device (UUIDv7), so sending the same task twice creates it once.
  const made = await c.query(
    `insert into tasks (id, tenant_id, created_by, agent_id, title_enc, prompt_enc, priority, status, cron, timezone, next_run_at, created_by_run)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict (id) do nothing`,
    [id, who.tenantId, who.userId, agent.id, v.seal(titleOf(t), 'task.title'), v.seal(t.prompt, 'task.prompt'), t.priority, t.cron || t.runAt ? 'scheduled' : 'queued', t.cron ?? null, tz, at, opts.byRun ?? null])
  if (made.rowCount && t.telegram) await linkTelegram(c, who, id)
  return { id, created: !!made.rowCount }
}

export const linkTelegram = (c: Db, who: { tenantId: string; userId: string }, taskId: string) => c.query(
  `insert into task_channels (tenant_id, task_id, channel_id) select tenant_id, $1, id from channels
   where user_id = $2 and kind = 'telegram' and verified_at is not null on conflict do nothing`, [taskId, who.userId])

/** Records the person's answer; the task goes back to the queue once nothing else is waiting. */
export async function decideStep(c: Db, userId: string, stepId: string, approve: boolean) {
  const r = (await c.query(
    `select s.id, s.run_id, r.task_id from run_steps s join task_runs r on r.id = s.run_id where s.id = $1`, [stepId])).rows[0]
  if (!r) throw new HttpError(404, 'غير موجود')
  await c.query('select 1 from tasks where id = $1 for update', [r.task_id])
  const done = await c.query(
    `update run_steps set status = $2, decided_by = $3, decided_at = now() where id = $1 and status = 'waiting_approval'`,
    [stepId, approve ? 'approved' : 'rejected', userId])
  if (!done.rowCount) throw new HttpError(409, 'اترد على الطلب ده قبل كده')
  await c.query(
    `update tasks set status = 'queued' where id = $1 and status = 'waiting_approval'
       and not exists (select from run_steps where run_id = $2 and status = 'waiting_approval')`, [r.task_id, r.run_id])
}
