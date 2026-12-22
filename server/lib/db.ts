import pg from 'pg'
import { env } from './env'

pg.types.setTypeParser(20, Number) // bigint counters fit in a double
export type Db = pg.PoolClient

const pools: Record<string, pg.Pool> = {}
const pool = (url: string) => (pools[url] ??= new pg.Pool({ connectionString: url, max: 10 }))

async function tx<T>(url: string, setup: (c: Db) => Promise<unknown>, fn: (c: Db) => Promise<T>) {
  const c = await pool(url).connect()
  try {
    await c.query('begin')
    await setup(c)
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

/** Every tenant query goes through here: RLS sees only this tenant for the life of the transaction. */
export const withTenant = <T>(tenantId: string, fn: (c: Db) => Promise<T>) =>
  tx(env().DATABASE_URL_APP, c => c.query("select set_config('app.tenant_id', $1, true)", [tenantId]), fn)

/** Login and session tables only. */
export const withAuth = <T>(fn: (c: Db) => Promise<T>) => tx(env().DATABASE_URL_AUTH, async () => {}, fn)

/** No tenant context: only the claim_* and resolve_webhook functions return anything. */
export const withoutTenant = <T>(fn: (c: Db) => Promise<T>) => tx(env().DATABASE_URL_APP, async () => {}, fn)

export const closeDb = () => Promise.all(Object.values(pools).map(p => p.end()))
