import { z } from 'zod'
import { refresh } from '@/lib/auth'
import { clientIp, parseBody, respond } from '@/lib/http'

const body = z.object({ refresh: z.string().min(20).max(200) }).strict()
export const POST = (req: Request) => respond(async () =>
  refresh((await parseBody(req, body)).refresh, clientIp(req), req.headers.get('user-agent') ?? ''))
