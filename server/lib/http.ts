import type { z } from 'zod'
import { audit, readAccess } from './auth'
import { withTenant, type Db } from './db'
import { allow } from './redis'

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

type Action = 'view' | 'create' | 'update' | 'delete' | 'export'
export type Ctx<B> = {
  userId: string; tenantId: string; sid: string; ip: string; body: B; params: Record<string, string>; query: URLSearchParams
  tx: <T>(fn: (c: Db) => Promise<T>) => Promise<T>
  audit: (c: Db, action: string, entity?: string, entityId?: string, meta?: object) => Promise<unknown>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// The reverse proxy appends the real client address last; anything before it is client supplied.
export const clientIp = (r: Request) => {
  const ip = r.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
  return ip && /^[0-9a-f.:]+$/i.test(ip) ? ip : '127.0.0.1'
}

export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  const text = await req.text()
  if (text.length > 100_000) throw new HttpError(413, 'البيانات أكبر من المسموح')
  let json: unknown
  try { json = JSON.parse(text || '{}') } catch { throw new HttpError(400, 'بيانات غير صالحة') }
  const r = schema.safeParse(json)
  if (!r.success) throw new HttpError(400, `بيانات غير صالحة: ${r.error.issues.map(i => i.path.join('.') || i.message).join('، ')}`)
  return r.data
}

export async function respond(fn: () => Promise<unknown>) {
  try {
    const out = await fn()
    return out instanceof Response ? out : Response.json(out ?? { ok: true })
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status })
    const code = (e as { code?: string })?.code
    if (code === '23503') return Response.json({ error: 'العنصر مستخدم في مكان تاني' }, { status: 409 })
    if (code === '23505') return Response.json({ error: 'العنصر موجود بالفعل' }, { status: 409 })
    console.error('request failed:', e instanceof Error ? `${e.name} ${(e as { code?: string }).code ?? ''} ${e.stack?.split('\n')[1]?.trim()}` : 'unknown')
    return Response.json({ error: 'حصل خطأ غير متوقع' }, { status: 500 })
  }
}

/** Authenticated route: session, live membership and permission are checked on every request. */
export function route<S extends z.ZodType = z.ZodUndefined>(
  opts: { can: [string, Action]; body?: S }, fn: (x: Ctx<z.output<S>>) => Promise<unknown>) {
  return (req: Request, a: { params: Promise<Record<string, string>> }) => respond(async () => {
    const who = await readAccess(req.headers.get('authorization'))
    if (!(await allow(`api:${who.userId}`, 300, 60))) throw new HttpError(429, 'طلبات كثيرة، انتظر دقيقة')
    const params = (await a.params) ?? {}
    if (params.id && !UUID.test(params.id)) throw new HttpError(404, 'غير موجود')
    const ip = clientIp(req)
    const tx: Ctx<unknown>['tx'] = f => withTenant(who.tenantId, f)
    const { rows } = await tx(c => c.query(
      `select r.is_owner or exists (select from role_permissions p where p.role_id = r.id and p.resource = $2 and p.action = $3) as ok,
              t.status in ('trial','active') as writable
       from memberships m join roles r on r.id = m.role_id join tenants t on t.id = m.tenant_id
       where m.user_id = $1 and m.status = 'ACTIVE'`, [who.userId, ...opts.can]))
    if (!rows[0]?.ok) throw new HttpError(403, 'ليس لديك صلاحية')
    if (!rows[0].writable && !['view', 'export'].includes(opts.can[1])) throw new HttpError(402, 'الحساب في وضع القراءة فقط')
    const body = (opts.body ? await parseBody(req, opts.body) : undefined) as z.output<S>
    return fn({
      ...who, ip, body, params, query: new URL(req.url).searchParams, tx,
      audit: (c, action, entity, entityId, meta) => audit(c, { tenantId: who.tenantId, userId: who.userId, action, entity, entityId, ip, meta }),
    })
  })
}
export const found = <T>(row: T | undefined): T => { if (!row) throw new HttpError(404, 'غير موجود'); return row }
