import { z } from 'zod'
import { login } from '@/lib/auth'
import { clientIp, parseBody, respond } from '@/lib/http'

const body = z.object({ email: z.email().max(200), password: z.string().min(1).max(200), code: z.string().regex(/^\d{6}$/) }).strict()
export const POST = (req: Request) => respond(async () =>
  login(await parseBody(req, body), clientIp(req), req.headers.get('user-agent') ?? ''))
