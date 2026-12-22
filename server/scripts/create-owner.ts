import { createInterface } from 'node:readline/promises'
import { Secret } from 'otpauth'
import pg from 'pg'
import qrcode from 'qrcode-terminal'
import { v7 } from 'uuid'
import { hashPassword, makeTotp } from '../lib/auth'
import { newTenantKey, sealMaster } from '../lib/crypto'

const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (q: string, v?: string) => v ?? (await rl.question(q)).trim()
const email = (await ask('Email: ', process.env.OWNER_EMAIL)).toLowerCase()
const name = await ask('Name: ', process.env.OWNER_NAME)
const password = await ask('Password (12+ characters): ', process.env.OWNER_PASSWORD)
rl.close()
if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw new Error('email and name are required')
if (password.length < 12 || !/\d/.test(password) || !/\p{L}/u.test(password)) throw new Error('password needs 12+ characters with letters and digits')

const secret = new Secret({ size: 20 }).base32
const [user, tenant, role] = [v7(), v7(), v7()]
const c = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER })
await c.connect()
await c.query('begin')
await c.query('insert into users (id, email, name, password_hash, totp_secret_enc, totp_enabled_at, email_verified_at) values ($1,$2,$3,$4,$5,now(),now())',
  [user, email, name, await hashPassword(password), sealMaster(secret, `totp:${user}`)])
await c.query("insert into tenants (id, name, slug, status) values ($1,$2,$3,'active')", [tenant, name, `t-${tenant.slice(-12)}`])
await c.query('insert into tenant_keys (tenant_id, key_version, wrapped_key) values ($1,1,$2)', [tenant, newTenantKey(tenant)])
await c.query("insert into roles (id, tenant_id, name, is_owner) values ($1,$2,'owner',true)", [role, tenant])
await c.query("insert into memberships (id, tenant_id, user_id, role_id, status) values ($1,$2,$3,$4,'ACTIVE')", [v7(), tenant, user, role])
await c.query('commit')
await c.end()

const uri = makeTotp(secret, email).toString()
qrcode.generate(uri, { small: true })
console.log(`Scan the QR with Google Authenticator, or type this secret:\n${secret}`)
process.exit(0)
