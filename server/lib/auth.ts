import { randomBytes, randomUUID } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { SignJWT, jwtVerify } from 'jose'
import { Secret, TOTP } from 'otpauth'
import { v7 } from 'uuid'
import { openMaster, sha256 } from './crypto'
import { withAuth, type Db } from './db'
import { env } from './env'
import { HttpError } from './http'
import { allow, redis } from './redis'

const ACCESS = 15 * 60
const REFRESH_DAYS = 30
const argon = { memoryCost: 19456, timeCost: 2, parallelism: 1 } // Argon2id is the library default
export const hashPassword = (p: string) => hash(p, argon)
export const makeTotp = (secret: string, label: string) =>
  new TOTP({ issuer: 'Wakeel', label, secret: Secret.fromBase32(secret) })

let dummy: Promise<string> | undefined
const badLogin = () => new HttpError(401, 'بيانات الدخول غير صحيحة')
const key = () => new TextEncoder().encode(env().JWT_SECRET)

async function issue(c: Db, s: { userId: string; tenantId: string; family: string; ip: string; ua: string }) {
  const refresh = randomBytes(32).toString('base64url')
  const id = v7()
  await c.query(
    `insert into sessions (id, tenant_id, user_id, family_id, refresh_hash, ip, user_agent, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7, now() + $8 * interval '1 day')`,
    [id, s.tenantId, s.userId, s.family, sha256(refresh), s.ip, s.ua.slice(0, 300), REFRESH_DAYS])
  const access = await new SignJWT({ tid: s.tenantId, sid: s.family }).setProtectedHeader({ alg: 'HS256' })
    .setSubject(s.userId).setIssuer('wakeel').setIssuedAt().setExpirationTime(`${ACCESS}s`).sign(key())
  return { id, tokens: { access, refresh } }
}

export const audit = (c: Db, e: { tenantId: string | null; userId: string | null; action: string; entity?: string; entityId?: string; ip?: string; meta?: object }) =>
  c.query('insert into audit_log (id, tenant_id, user_id, action, entity, entity_id, ip, meta) values ($1,$2,$3,$4,$5,$6,$7,$8)',
    [v7(), e.tenantId, e.userId, e.action, e.entity ?? null, e.entityId ?? null, e.ip ?? null, e.meta ?? {}])

export async function login(i: { email: string; password: string; code: string }, ip: string, ua: string) {
  const email = i.email.toLowerCase()
  if (!(await allow(`login:ip:${ip}`, 20, 900)) || !(await allow(`login:mail:${email}`, 10, 900)))
    throw new HttpError(429, 'محاولات كثيرة، جرّب بعد 15 دقيقة')
  const user = await withAuth(async c => (await c.query(
    `select u.id, u.password_hash, u.totp_secret_enc, u.locked_until > now() as locked, m.tenant_id
     from users u join memberships m on m.user_id = u.id and m.status = 'ACTIVE'
     where lower(u.email) = $1 and u.totp_enabled_at is not null order by m.id limit 1`, [email])).rows[0])
  // Same work and same answer whether or not the account exists.
  const passOk = await verify(user?.password_hash ?? await (dummy ??= hashPassword(randomUUID())), i.password)
  let ok = !!user && passOk && !user.locked
  if (ok) {
    const delta = makeTotp(openMaster(user.totp_secret_enc, `totp:${user.id}`), email).validate({ token: i.code, window: 1 })
    // Each code works once.
    ok = delta !== null && (await redis().set(`totp:${user.id}:${i.code}`, 1, 'EX', 120, 'NX')) === 'OK'
  }
  const out = await withAuth(async c => {
    if (!ok) {
      if (user && !user.locked) await c.query(
        `update users set locked_until = case when failed_logins >= 4 then now() + interval '15 minutes' end,
           failed_logins = case when failed_logins >= 4 then 0 else failed_logins + 1 end where id = $1`, [user.id])
      await audit(c, { tenantId: user?.tenant_id ?? null, userId: user?.id ?? null, action: 'login_failed', ip })
      return null
    }
    await c.query('update users set failed_logins = 0, locked_until = null where id = $1', [user.id])
    await audit(c, { tenantId: user.tenant_id, userId: user.id, action: 'login', ip })
    return issue(c, { userId: user.id, tenantId: user.tenant_id, family: randomUUID(), ip, ua })
  })
  if (!out) throw badLogin()
  return out.tokens
}

async function revokeFamily(c: Db, family: string) {
  await c.query('update sessions set revoked_at = now() where family_id = $1 and revoked_at is null', [family])
  await redis().set(`revoked:${family}`, 1, 'EX', ACCESS + 60)
}

export async function refresh(token: string, ip: string, ua: string) {
  if (!(await allow(`refresh:${ip}`, 60, 900))) throw new HttpError(429, 'محاولات كثيرة')
  const out = await withAuth(async c => {
    const s = (await c.query(
      `select s.*, exists (select from memberships m where m.user_id = s.user_id and m.tenant_id = s.tenant_id and m.status = 'ACTIVE') as active
       from sessions s where refresh_hash = $1 for update of s`, [sha256(token)])).rows[0]
    if (!s || new Date(s.expires_at) < new Date()) return null
    if (s.revoked_at || s.replaced_by || !s.active) { // a rotated token came back: someone copied it
      await revokeFamily(c, s.family_id)
      await audit(c, { tenantId: s.tenant_id, userId: s.user_id, action: 'refresh_reuse', ip })
      return null
    }
    const next = await issue(c, { userId: s.user_id, tenantId: s.tenant_id, family: s.family_id, ip, ua })
    await c.query('update sessions set replaced_by = $2 where id = $1', [s.id, next.id])
    return next.tokens
  })
  if (!out) throw new HttpError(401, 'انتهت الجلسة، سجّل الدخول من جديد')
  return out
}

export const logout = (family: string, tenantId: string, userId: string, ip: string) => withAuth(async c => {
  await revokeFamily(c, family)
  await audit(c, { tenantId, userId, action: 'logout', ip })
})

export async function readAccess(header: string | null) {
  const unauth = new HttpError(401, 'سجّل الدخول')
  if (!header?.startsWith('Bearer ')) throw unauth
  const { payload } = await jwtVerify(header.slice(7), key(), { algorithms: ['HS256'], issuer: 'wakeel' }).catch(() => { throw unauth })
  if (await redis().exists(`revoked:${payload.sid}`)) throw unauth
  return { userId: payload.sub!, tenantId: payload.tid as string, sid: payload.sid as string }
}
