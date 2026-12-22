import { z } from 'zod'
import { route } from '@/lib/http'
import { createTask, taskFields } from '@/lib/tasks'

export const GET = route({ can: ['tasks', 'view'] }, x => x.tx(async c => (await c.query(
  `select t.id, t.title, t.status, t.priority, t.cron, t.timezone, t.next_run_at, t.created_at, a.name as agent,
     (select max(finished_at) from task_runs r where r.task_id = t.id) as last_run_at
   from tasks t join agents a on a.id = t.agent_id where t.deleted_at is null
   order by (t.status = 'waiting_approval') desc, t.updated_at desc limit 300`)).rows))

export const POST = route({ can: ['tasks', 'create'], body: taskFields.extend({ id: z.uuid() }) }, x => x.tx(async c => {
  const { id, ...fields } = x.body
  const r = await createTask(c, x, fields, { id })
  if (r.created) await x.audit(c, 'task_created', 'tasks', id)
  return r
}))
