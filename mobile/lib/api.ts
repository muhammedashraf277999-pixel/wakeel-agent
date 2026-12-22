import { useQuery } from '@tanstack/react-query'
import * as Crypto from 'expo-crypto'
import { startBackground, stopBackground } from './background'
import { engine } from './engine'

export function uuidv7() {
  const b = Crypto.getRandomBytes(16)
  let ms = Date.now()
  for (let i = 5; i >= 0; i--) { b[i] = ms % 256; ms = Math.floor(ms / 256) }
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
export const api = <T = any>(method: string, path: string, body?: unknown): Promise<T> => engine.call(method, path, body)
export const useApi = <T>(path: string, every?: number | ((d: T | undefined) => number | false)) =>
  useQuery<T>({ queryKey: [path], queryFn: () => api<T>('GET', path), refetchInterval: typeof every === 'function' ? q => every(q.state.data) : every ?? false })

let onSignedOut = () => {}
export const setSignedOutHandler = (f: () => void) => { onSignedOut = f }
export async function restore() {
  const me = await api('POST', '/restore')
  if (me) await startBackground()
  return !!me
}
export async function signIn(how: { id: string; password: string } | { name: string; password: string }) {
  await api('POST', 'id' in how ? '/login' : '/accounts', how)
  await startBackground()
}
export async function signOut() { stopBackground(); await api('POST', '/logout'); onSignedOut() }
export async function removeAccount(password: string) { await api('POST', '/remove-account', { password }); stopBackground(); onSignedOut() }
