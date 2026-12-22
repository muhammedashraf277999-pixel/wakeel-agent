import { useQuery } from '@tanstack/react-query'
import * as Crypto from 'expo-crypto'
import { Platform } from 'react-native'
import { readLocal, wipeLocal, writeLocal } from './local'
import { delSecret, getSecret, setSecret } from './secure'
import { t } from './i18n'

export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }
export const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0

export function uuidv7() {
  const b = Crypto.getRandomBytes(16)
  let ms = Date.now()
  for (let i = 5; i >= 0; i--) { b[i] = ms % 256; ms = Math.floor(ms / 256) }
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Names this phone in the list of signed-in devices.
const os = Platform.constants as { Brand?: string; Model?: string }
const agent: Record<string, string> = Platform.OS === 'android' ? { 'user-agent': `Wakeel Android (${os.Brand} ${os.Model})`.replace(/[^\x20-\x7e]/g, '') } : {}
let server = '', access = '', refreshing: Promise<boolean> | null = null
let onSignedOut = () => {}
export const setSignedOutHandler = (f: () => void) => { onSignedOut = f }

async function raw(method: string, path: string, body?: unknown, auth = true): Promise<Response> {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60_000)
  try {
    return await fetch(`${server}/api${path}`, {
      method, signal: ctl.signal,
      headers: { ...agent, ...(auth ? { authorization: `Bearer ${access}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch { throw new ApiError(0, t('لا يوجد اتصال بالسيرفر', 'Cannot reach the server')) } finally { clearTimeout(timer) }
}

// One refresh at a time: the server treats a reused refresh token as theft.
const renew = () => (refreshing ??= (async () => {
  const token = await getSecret('refresh')
  if (!token) return false
  const r = await raw('POST', '/auth/refresh', { refresh: token }, false)
  if (r.status === 401) { await signOutLocal(); return false }
  if (!r.ok) throw new ApiError(r.status, t('السيرفر غير متاح حالياً', 'The server is unavailable'))
  const j = await r.json()
  await setSecret('refresh', j.refresh)
  access = j.access
  return true
})().finally(() => { refreshing = null }))

export async function request(method: string, path: string, body?: unknown) {
  if (!access) await renew()
  let r = await raw(method, path, body)
  if (r.status === 401 && await renew()) r = await raw(method, path, body)
  return r
}
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await request(method, path, body)
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new ApiError(r.status, j?.error ?? t('السيرفر غير متاح حالياً', 'The server is unavailable'))
  return j
}

export async function restore() {
  server = (await getSecret('server')) ?? ''
  return !!server && !!(await getSecret('refresh'))
}
export async function signIn(address: string, email: string, password: string, code: string) {
  let u = address.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//.test(u)) u = `https://${u}`
  if (u.startsWith('http://') && !__DEV__ && !process.env.EXPO_PUBLIC_ALLOW_HTTP) throw new ApiError(400, t('العنوان لازم يبدأ بـ https', 'The address must start with https'))
  server = u
  const r = await raw('POST', '/auth/login', { email: email.trim(), password, code }, false)
  const j = await r.json().catch(() => null)
  if (!r.ok || !j?.access) throw new ApiError(r.status, j?.error ?? t('العنوان ده مش سيرفر وكيلي', 'This is not a Wakeel server'))
  access = j.access
  await setSecret('server', u)
  await setSecret('refresh', j.refresh)
}
async function signOutLocal() {
  access = ''
  await delSecret('refresh')
  await wipeLocal()
  onSignedOut()
}
export async function signOut() {
  await request('POST', '/auth/logout').catch(() => {})
  await signOutLocal()
}
export const serverName = () => server.replace(/^https?:\/\//, '')
export const fileRequest = async (id: string) => {
  await api('GET', '/me') // makes sure the access token is fresh before a native download
  return { url: `${server}/api/files/${id}`, headers: { authorization: `Bearer ${access}` } }
}
export const uploadTarget = async (name: string) => {
  await api('GET', '/me')
  return { url: `${server}/api/files?name=${encodeURIComponent(name)}`, headers: { authorization: `Bearer ${access}` } }
}

/** Shows the last saved answer when there is no connection. */
export async function cachedGet<T>(path: string): Promise<T> {
  try {
    const v = await api<T>('GET', path)
    await writeLocal(`get:${path}`, v).catch(() => {})
    return v
  } catch (e) {
    const old = isOffline(e) ? await readLocal<T>(`get:${path}`) : null
    if (old) return old
    throw e
  }
}
export const useApi = <T>(path: string, every?: number | ((d: T | undefined) => number | false)) =>
  useQuery<T>({ queryKey: [path], queryFn: () => cachedGet<T>(path), refetchInterval: typeof every === 'function' ? q => every(q.state.data) : every ?? false })

// ---- tasks written without a connection
export type NewTask = { id: string; prompt: string; runAt?: string; cron?: string; timezone: string; agentId?: string; telegram: boolean }
export const readOutbox = async () => (await readLocal<NewTask[]>('outbox')) ?? []
let flushing: Promise<number> | null = null
let lock: Promise<unknown> = Promise.resolve()
const editOutbox = (fn: (q: NewTask[]) => NewTask[]) => (lock = lock.catch(() => {}).then(async () => writeLocal('outbox', fn(await readOutbox()))))

/** Returns 'queued' when the task is waiting for a connection. The id makes a repeated send harmless. */
export async function sendTask(task: NewTask): Promise<'sent' | 'queued'> {
  try { await api('POST', '/tasks', task); return 'sent' } catch (e) {
    if (!isOffline(e)) throw e
    await editOutbox(q => [...q, task])
    return 'queued'
  }
}
export const dropQueued = (id: string) => editOutbox(q => q.filter(x => x.id !== id))
export const flushOutbox = () => (flushing ??= (async () => {
  let sent = 0
  for (const task of await readOutbox()) {
    try { await api('POST', '/tasks', task) } catch (e) {
      if (isOffline(e) || (e as ApiError).status >= 500 || [401, 429].includes((e as ApiError).status)) break
      continue // refused by the server: stays visible in the list so the person can delete it
    }
    await dropQueued(task.id)
    sent++
  }
  return sent
})().finally(() => { flushing = null }))
