import { vault } from '@/lib/crypto'
import { route } from '@/lib/http'

export const GET = route({ can: ['agents', 'view'] }, x => x.tx(async c => {
  const v = await vault(c, x.tenantId)
  return (await c.query('select id, body_enc from agent_memories where user_id = $1 order by id desc', [x.userId])).rows.map(m => ({ id: m.id, text: v.open(m.body_enc, 'memory') }))
}))
