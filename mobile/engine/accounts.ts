import { gcm } from '@noble/ciphers/aes.js'
import { ApiError, bytes, hex, unhex, type Platform } from './platform'

export type Account = { id: string; name: string }
type Lock = { salt: string; box: string; fails: number; until: number }
export type Opened = Account & { key: string }

/** Every person has a separate database file. Its random key is stored only wrapped by their password (Argon2id + AES-256-GCM). */
export function accounts(p: Platform) {
  const list = async (): Promise<Account[]> => JSON.parse((await p.getSecret('accounts')) ?? '[]')
  const lockOf = async (id: string): Promise<Lock> => { const v = await p.getSecret(`acct.${id}`); if (!v) throw new ApiError(404, 'الحساب غير موجود'); return JSON.parse(v) }
  const save = (id: string, l: Lock) => p.setSecret(`acct.${id}`, JSON.stringify(l))
  const strong = (s: string) => { if (s.length < 10 || s.length > 200 || !/\d/.test(s) || !/\p{L}/u.test(s)) throw new ApiError(400, 'كلمة المرور لازم 10 خانات على الأقل، فيها حروف وأرقام') }
  async function seal(id: string, password: string, key: string): Promise<Lock> {
    const salt = p.random(16), nonce = p.random(12)
    const box = gcm(await p.argon2(password, salt), nonce, bytes(id)).encrypt(unhex(key))
    return { salt: hex(salt), box: hex(nonce) + hex(box), fails: 0, until: 0 }
  }
  async function verify(id: string, password: string) {
    const l = await lockOf(id)
    if (l.until > Date.now()) throw new ApiError(429, `محاولات كثيرة. جرّب بعد ${Math.ceil((l.until - Date.now()) / 60_000)} دقيقة`)
    // Counted before the check, so closing the app mid-check does not give a free guess.
    const fails = l.fails + 1
    await save(id, { ...l, fails, until: fails % 5 === 0 ? Date.now() + 15 * 60_000 * 2 ** Math.min(fails / 5 - 1, 6) : 0 })
    const kek = await p.argon2(password, unhex(l.salt)), raw = unhex(l.box)
    let key: string
    try { key = hex(gcm(kek, raw.slice(0, 12), bytes(id)).decrypt(raw.slice(12))) } catch { throw new ApiError(401, 'كلمة المرور غير صحيحة') }
    await save(id, { ...l, fails: 0, until: 0 })
    return key
  }
  const opened = async (id: string, key: string): Promise<Opened> => {
    const a = (await list()).find(x => x.id === id)
    if (!a) throw new ApiError(404, 'الحساب غير موجود')
    await p.setSecret('session', JSON.stringify({ id, key }))
    return { ...a, key }
  }
  return {
    list,
    async create(name: string, password: string) {
      const clean = name.trim(), all = await list()
      if (!clean || clean.length > 40) throw new ApiError(400, 'اكتب اسم الحساب')
      if (all.some(a => a.name === clean)) throw new ApiError(409, 'الاسم ده موجود')
      if (all.length >= 20) throw new ApiError(409, 'وصلت لأقصى عدد حسابات')
      strong(password)
      const id = hex(p.random(8)), key = hex(p.random(32))
      await save(id, await seal(id, password, key))
      await p.setSecret('accounts', JSON.stringify([...all, { id, name: clean }]))
      return opened(id, key)
    },
    login: async (id: string, password: string) => opened(id, await verify(id, password)),
    async restore(): Promise<Opened | null> {
      const s = JSON.parse((await p.getSecret('session')) ?? 'null') as { id: string; key: string } | null
      const a = s && (await list()).find(x => x.id === s.id)
      return a ? { ...a, key: s!.key } : null
    },
    logout: () => p.delSecret('session'),
    async changePassword(id: string, old: string, next: string) { strong(next); await save(id, await seal(id, next, await verify(id, old))) },
    verify,
    async remove(id: string) {
      // Without its wrapped key the file cannot be read even if a copy survives.
      await p.delSecret('session'); await p.delSecret(`acct.${id}`)
      await p.setSecret('accounts', JSON.stringify((await list()).filter(a => a.id !== id)))
      await p.deleteDb(`user-${id}.db`)
    },
  }
}
