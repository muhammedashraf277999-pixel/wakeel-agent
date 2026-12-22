import { found, route } from '@/lib/http'

export const DELETE = route({ can: ['agents', 'update'] }, x => x.tx(async c => {
  found((await c.query('delete from agent_memories where id = $1 and user_id = $2 returning id', [x.params.id, x.userId])).rows[0])
}))
