import { route } from '@/lib/http'

export const GET = route({ can: ['settings', 'view'] }, x => x.tx(async c => (await c.query(
  'select id, action, host(ip) as ip, created_at from audit_log where user_id = $1 order by created_at desc limit 100', [x.userId])).rows))
