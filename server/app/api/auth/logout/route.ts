import { logout, readAccess } from '@/lib/auth'
import { clientIp, respond } from '@/lib/http'

export const POST = (req: Request) => respond(async () => {
  const who = await readAccess(req.headers.get('authorization'))
  await logout(who.sid, who.tenantId, who.userId, clientIp(req))
})
