import { z } from 'zod'
import { vault } from '@/lib/crypto'
import { found, HttpError, route } from '@/lib/http'
import { cronError, nextRun } from '@/lib/schedule'
import { linkTelegram, taskFields } from '@/lib/tasks'

export const GET = route({ can: ['tasks', 'view'] }, x => x.tx(async c => {
  const { title_enc, prompt_enc, ...task } = found((await c.query(
    `select t.id, t.title_enc, t.prompt_enc, t.status, t.priority, t.cron, t.timezone, t.next_run_at, t.agent_id, t.version, a.name as agent,
       exists (select from task_channels tc where tc.task_id = t.id) as telegram
     from tasks t join agents a on a.id = t.agent_id where t.id = $1 and t.deleted_at is null`, [x.params.id])).rows[0])
  const v = await vault(c, x.tenantId)
  const runs = (await c.query('select id, status, result_enc, error, started_at, finished_at, tokens_in, tokens_out from task_runs where task_id = $1 order by started_at desc limit 20', [task.id])).rows
  const latest = runs[0]?.id ?? null
  const steps = (await c.query('select id, kind, status, model_used, input_enc, output_enc from run_steps where run_id = $1 order by seq', [latest])).rows
  const files = (await c.query('select id, run_id, original_name as name, size_bytes as size from files where run_id = any($1) order by id', [runs.map(r => r.id)])).rows
  return {
    ...task, title: v.open(title_enc, 'task.title'), prompt: v.open(prompt_enc, 'task.prompt'), files,
    runs: runs.map(({ result_enc, ...r }) => ({ ...r, result: result_enc && v.open(result_enc, 'run.result') })),
    steps: steps.map(s => {
      const input = s.input_enc && JSON.parse(v.open(s.input_enc, 'step.input'))
      return { id: s.id, kind: s.kind, status: s.status, model: s.model_used, title: input?.title ?? null, args: input?.args?.slice(0, 4000) ?? null,
        output: s.kind === 'tool' && s.output_enc ? v.open(s.output_enc, 'step.output').slice(0, 2000) : null }
    }),
  }
}))

const patch = z.union([
  z.object({ action: z.enum(['run', 'cancel']) }).strict(),
  taskFields.partial().extend({ version: z.int() }).strict(),
])
export const PATCH = route({ can: ['tasks', 'update'], body: patch }, x => x.tx(async c => {
  const t = found((await c.query('select * from tasks where id = $1 and deleted_at is null for update', [x.params.id])).rows[0])
  const b = x.body
  if ('action' in b) {
    if (b.action === 'cancel') {
      await c.query("update tasks set status = 'cancelled', next_run_at = null where id = $1", [t.id])
      await c.query("update task_runs set status = 'cancelled', finished_at = now() where task_id = $1 and status in ('running','waiting_approval')", [t.id])
    } else {
      if (['running', 'waiting_approval'].includes(t.status)) throw new HttpError(409, 'المهمة شغالة بالفعل')
      await c.query("update tasks set status = 'queued', next_run_at = now() where id = $1", [t.id])
    }
    await x.audit(c, `task_${b.action}`, 'tasks', t.id)
    return
  }
  if (b.version !== t.version) throw new HttpError(409, 'المهمة اتعدلت من مكان تاني، حدّث الصفحة')
  if (['running', 'waiting_approval'].includes(t.status)) throw new HttpError(409, 'استنى المهمة تخلص أو أوقفها')
  const cron = b.cron === undefined ? t.cron : b.cron, tz = b.timezone ?? t.timezone
  const bad = cron && cronError(cron, tz)
  if (bad) throw new HttpError(400, bad)
  const v = await vault(c, x.tenantId)
  const timing = b.cron !== undefined || b.runAt !== undefined || b.timezone !== undefined
  await c.query(
    `update tasks set title_enc = $2, prompt_enc = $3, priority = $4, agent_id = $5, cron = $6, timezone = $7,
       next_run_at = case when $8 then $9::timestamptz else next_run_at end, status = case when $8 then 'scheduled' else status end where id = $1`,
    [t.id, b.title ? v.seal(b.title, 'task.title') : t.title_enc, b.prompt ? v.seal(b.prompt, 'task.prompt') : t.prompt_enc, b.priority ?? t.priority, b.agentId ?? t.agent_id, cron, tz, timing, cron ? nextRun(cron, tz) : b.runAt ?? new Date()])
  if (b.telegram === false) await c.query('delete from task_channels where task_id = $1', [t.id])
  if (b.telegram) await linkTelegram(c, x, t.id)
  await x.audit(c, 'task_updated', 'tasks', t.id)
}))

export const DELETE = route({ can: ['tasks', 'delete'] }, x => x.tx(async c => {
  found((await c.query("update tasks set deleted_at = now(), status = 'cancelled', next_run_at = null where id = $1 and deleted_at is null returning id", [x.params.id])).rows[0])
  await x.audit(c, 'task_deleted', 'tasks', x.params.id)
}))
