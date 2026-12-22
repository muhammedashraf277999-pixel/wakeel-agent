import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import type { Db } from './db'
import { env } from './env'

const master = () => Buffer.from(env().MASTER_KEY, 'base64')
export const sha256 = (v: string | Buffer) => createHash('sha256').update(v).digest()
/** Lookup hash for low-entropy values such as chat ids. */
export const lookupHash = (v: string) => createHmac('sha256', master()).update(`lookup:${v}`).digest()

export function seal(key: Buffer, plain: string | Buffer, aad: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(aad))
  return Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()])
}
export function open(key: Buffer, box: Buffer, aad: string) {
  const d = createDecipheriv('aes-256-gcm', key, box.subarray(0, 12)).setAAD(Buffer.from(aad))
  d.setAuthTag(box.subarray(-16))
  return Buffer.concat([d.update(box.subarray(12, -16)), d.final()])
}
export const sealMaster = (plain: string, aad: string) => seal(master(), plain, aad)
export const openMaster = (box: Buffer, aad: string) => open(master(), box, aad).toString()

export const newTenantKey = (tenantId: string) => seal(master(), randomBytes(32), `dek:${tenantId}`)

export type Vault = {
  seal: (v: string | Buffer, label: string) => Buffer
  open: (v: Buffer, label: string) => string
  openRaw: (v: Buffer, label: string) => Buffer
}
/** Per-tenant field encryption. `label` (table.column) is authenticated, so values cannot be moved between fields. */
export async function vault(c: Db, tenantId: string): Promise<Vault> {
  // shortcut: a single key version, add key_version to the ciphertext when key rotation is needed
  const { rows } = await c.query('select wrapped_key from tenant_keys where tenant_id = $1 order by key_version limit 1', [tenantId])
  const key = open(master(), rows[0].wrapped_key, `dek:${tenantId}`)
  const aad = (l: string) => `${tenantId}:${l}`
  return {
    seal: (v, l) => seal(key, v, aad(l)),
    open: (v, l) => open(key, v, aad(l)).toString(),
    openRaw: (v, l) => open(key, v, aad(l)),
  }
}
