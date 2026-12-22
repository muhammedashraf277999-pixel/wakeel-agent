import { readFileSync } from 'node:fs'
import pg from 'pg'

const url = process.env.DATABASE_URL_OWNER
const app = process.env.APP_DB_PASSWORD, auth = process.env.AUTH_DB_PASSWORD
if (!url || !app || !auth) throw new Error('DATABASE_URL_OWNER, APP_DB_PASSWORD and AUTH_DB_PASSWORD are required')

const c = new pg.Client({ connectionString: url })
await c.connect()
const { rows } = await c.query("select to_regclass('public.tenants') is not null as done")
if (!rows[0].done) await c.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
// Login roles hold only the restricted group role, never table ownership.
for (const [login, group, pass] of [['wakeel_app', 'app_user', app], ['wakeel_auth', 'app_auth', auth]] as const) {
  const exists = (await c.query('select 1 from pg_roles where rolname = $1', [login])).rowCount
  await c.query(`${exists ? 'alter' : 'create'} role ${login} login password ${c.escapeLiteral(pass)}`)
  await c.query(`grant ${group} to ${login}`)
}
await c.end()
console.log(rows[0].done ? 'database already up to date' : 'database created')
