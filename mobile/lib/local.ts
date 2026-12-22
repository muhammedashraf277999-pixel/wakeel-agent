import * as Crypto from 'expo-crypto'
import * as SQLite from 'expo-sqlite'
import { delSecret, getSecret, setSecret } from './secure'

// SQLCipher database. The key lives in the Android Keystore and never leaves the phone.
const NAME = 'wakeel.db'
let opening: Promise<SQLite.SQLiteDatabase> | null = null
async function connect() {
  let key = await getSecret('dbkey')
  if (!key) {
    key = Array.from(Crypto.getRandomBytes(32), b => b.toString(16).padStart(2, '0')).join('')
    await SQLite.deleteDatabaseAsync(NAME).catch(() => {}) // a file without its key is unreadable
    await setSecret('dbkey', key)
  }
  const d = await SQLite.openDatabaseAsync(NAME)
  await d.execAsync(`pragma key = "x'${key}'"`)
  await d.execAsync('pragma journal_mode = wal; create table if not exists kv (k text primary key, v text not null)')
  return d
}
const db = () => (opening ??= connect().catch(e => { opening = null; throw e }))

export const readLocal = async <T>(k: string): Promise<T | null> => {
  const r = await (await db()).getFirstAsync<{ v: string }>('select v from kv where k = ?', k)
  return r ? JSON.parse(r.v) : null
}
export const writeLocal = async (k: string, v: unknown) => void await (await db()).runAsync('insert or replace into kv (k, v) values (?, ?)', k, JSON.stringify(v))
export async function wipeLocal() {
  const d = await db().catch(() => null)
  opening = null
  await d?.closeAsync()
  await SQLite.deleteDatabaseAsync(NAME).catch(() => {})
  await delSecret('dbkey')
}
