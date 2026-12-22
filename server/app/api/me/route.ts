import { route } from '@/lib/http'
import { telegramOn } from '@/lib/telegram'

export const GET = route({ can: ['settings', 'view'] }, x => x.tx(async c => {
  const { rows: [u] } = await c.query('select id, name, email from users where id = $1', [x.userId])
  const linked = (await c.query("select 1 from channels where user_id = $1 and kind = 'telegram' and verified_at is not null", [x.userId])).rowCount
  const ready = (await c.query('select 1 from agents a join model_providers p on p.id = a.provider_id where a.is_enabled and p.is_enabled limit 1')).rowCount
  return { ...u, telegram: { available: telegramOn(), linked: !!linked }, ready: !!ready }
}))
