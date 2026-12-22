import { withoutTenant } from '@/lib/db'
import { respond } from '@/lib/http'
import { redis } from '@/lib/redis'

export const dynamic = 'force-dynamic'
export const GET = () => respond(async () => {
  await withoutTenant(c => c.query('select 1'))
  await redis().ping()
  return { ok: true, app: 'wakeel' }
})
