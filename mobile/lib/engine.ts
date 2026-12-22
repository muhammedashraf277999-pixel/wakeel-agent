import * as Crypto from 'expo-crypto'
import * as SQLite from 'expo-sqlite'
import { createEngine } from '../engine'
import { ApiError, bytes, NetworkError } from '../engine/platform'
import Native from '../modules/wakeel-native'
import { delSecret, getSecret, setSecret } from './secure'

/** The engine on Android. One copy serves the screens and the background service. */
export const engine = createEngine({
  async openDb(name, key) {
    const d = await SQLite.openDatabaseAsync(name)
    await d.execAsync(`pragma key = "x'${key}'"`)
    return { exec: s => d.execAsync(s), run: async (s, p) => (await d.runAsync(s, p)).changes, all: (s, p) => d.getAllAsync(s, p), close: () => d.closeAsync() }
  },
  deleteDb: name => SQLite.deleteDatabaseAsync(name),
  argon2: Native.argon2, random: n => Crypto.getRandomBytes(n), pdfText: Native.pdfText, notify: Native.notify,
  getSecret: k => getSecret(k), setSecret, delSecret,
  async fetch(url, r, loopback = false) {
    try { return await Native.fetch(url, r.method ?? 'GET', r.headers ?? {}, r.body === undefined ? null : typeof r.body === 'string' ? bytes(r.body) : r.body, r.timeout ?? 25_000, r.max ?? 5_000_000, loopback) } catch (e) {
      const { code, message } = e as { code?: string; message: string }
      if (code === 'ERR_NETWORK') throw new NetworkError('لا يوجد اتصال')
      throw new ApiError(502, message)
    }
  },
})
