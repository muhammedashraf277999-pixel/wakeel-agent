import { z } from 'zod'
import { route } from '@/lib/http'

const body = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(80), instructions: z.string().trim().min(1).max(10_000),
  providerId: z.uuid(), fallbackProviderId: z.uuid().nullish(), model: z.string().trim().max(200).nullish(),
}).strict()

export const GET = route({ can: ['agents', 'view'] }, x => x.tx(async c => (await c.query(
  'select id, name, instructions, provider_id, fallback_provider_id, model from agents where is_enabled order by id')).rows))
export const POST = route({ can: ['agents', 'create'], body }, x => x.tx(async c => {
  const b = x.body
  await c.query('insert into agents (id, tenant_id, created_by, name, instructions, provider_id, fallback_provider_id, model) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (id) do nothing',
    [b.id, x.tenantId, x.userId, b.name, b.instructions, b.providerId, b.fallbackProviderId ?? null, b.model || null])
  await x.audit(c, 'agent_created', 'agents', b.id)
}))
