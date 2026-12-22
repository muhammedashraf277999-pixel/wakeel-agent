import { found, route } from '@/lib/http'

export const DELETE = route({ can: ['settings', 'update'] }, x => x.tx(async c => {
  found((await c.query('delete from model_providers where id = $1 returning id', [x.params.id])).rows[0])
  await x.audit(c, 'provider_deleted', 'model_providers', x.params.id)
}))
