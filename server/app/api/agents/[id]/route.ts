import { z } from 'zod'
import { vault } from '@/lib/crypto'
import { found, HttpError, route } from '@/lib/http'

const body = z.object({
  name: z.string().trim().min(1).max(80), instructions: z.string().trim().min(1).max(10_000),
  providerId: z.uuid(), fallbackProviderId: z.uuid().nullish(), model: z.string().trim().max(200).nullish(),
}).strict()
export const PATCH = route({ can: ['agents', 'update'], body }, x => x.tx(async c => {
  const b = x.body
  found((await c.query('update agents set name = $2, instructions_enc = $3, provider_id = $4, fallback_provider_id = $5, model = $6 where id = $1 returning id',
    [x.params.id, b.name, (await vault(c, x.tenantId)).seal(b.instructions, 'agent.instructions'), b.providerId, b.fallbackProviderId ?? null, b.model || null])).rows[0])
  await x.audit(c, 'agent_updated', 'agents', x.params.id)
}))
export const DELETE = route({ can: ['agents', 'delete'] }, x => x.tx(async c => {
  const open = (await c.query("select 1 from tasks where agent_id = $1 and deleted_at is null and status in ('queued','scheduled','running','waiting_approval') limit 1", [x.params.id])).rowCount
  if (open) throw new HttpError(409, 'الوكيل عنده مهام مفتوحة، أوقفها الأول')
  found((await c.query('update agents set is_enabled = false where id = $1 returning id', [x.params.id])).rows[0])
  await x.audit(c, 'agent_deleted', 'agents', x.params.id)
}))
