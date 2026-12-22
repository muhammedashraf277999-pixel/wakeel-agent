import { z } from 'zod'
import { found, route } from '@/lib/http'

const body = z.object({ mode: z.enum(['auto', 'ask', 'deny']) }).strict()
export const PATCH = route({ can: ['tools', 'update'], body }, x => x.tx(async c => {
  found((await c.query('select 1 from tool_installs where id = $1', [x.params.id])).rows[0])
  await c.query(`insert into agent_tools (tenant_id, agent_id, tool_id, mode) select tenant_id, id, $1, $2 from agents
    on conflict (tenant_id, agent_id, tool_id) do update set mode = excluded.mode`, [x.params.id, x.body.mode])
  await x.audit(c, 'tool_mode', 'tool_installs', x.params.id, { mode: x.body.mode })
}))
export const DELETE = route({ can: ['tools', 'delete'] }, x => x.tx(async c => {
  found((await c.query('delete from tool_installs where id = $1 returning id', [x.params.id])).rows[0])
  await x.audit(c, 'tool_removed', 'tool_installs', x.params.id)
}))
