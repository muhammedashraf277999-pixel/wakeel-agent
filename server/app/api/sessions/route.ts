import { route } from '@/lib/http'

export const GET = route({ can: ['settings', 'view'] }, x => x.tx(async c => (await c.query(
  `select family_id as id, family_id = $2 as current, max(created_at) as last_seen, (array_agg(user_agent order by created_at desc))[1] as device, host((array_agg(ip order by created_at desc))[1]) as ip
   from sessions where user_id = $1 group by family_id having bool_and(revoked_at is null) and max(expires_at) > now() order by 2 desc, 3 desc limit 30`, [x.userId, x.sid])).rows))
