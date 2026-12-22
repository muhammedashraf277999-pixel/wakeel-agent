import { randomBytes } from 'node:crypto'
import { v7 } from 'uuid'
import { sha256 } from '@/lib/crypto'
import { HttpError, route } from '@/lib/http'
import { redis } from '@/lib/redis'
import { getBotName, telegramOn } from '@/lib/telegram'

export const POST = route({ can: ['settings', 'update'] }, async x => {
  if (!telegramOn()) throw new HttpError(409, 'أضف توكن البوت في إعدادات السيرفر الأول')
  const token = randomBytes(24).toString('base64url')
  await redis().set(`tglink:${sha256(token).toString('hex')}`, JSON.stringify({ tenantId: x.tenantId, userId: x.userId, channelId: v7() }), 'EX', 600)
  const bot = await getBotName().catch(() => { throw new HttpError(502, 'تعذر الوصول لتيليجرام') })
  return { url: `https://t.me/${bot}?start=${token}` }
})
export const DELETE = route({ can: ['settings', 'update'] }, x => x.tx(async c => {
  await c.query("delete from channels where user_id = $1 and kind = 'telegram'", [x.userId])
  await x.audit(c, 'telegram_unlinked')
}))
