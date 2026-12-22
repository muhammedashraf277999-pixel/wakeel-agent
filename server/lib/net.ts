import { lookup } from 'node:dns'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'
import { Agent, fetch as undiciFetch, type RequestInit, type Response } from 'undici'
import { env } from './env'

export const isPublicIp = (ip: string) => {
  try { return ipaddr.process(ip).range() === 'unicast' } catch { return false }
}

// The address is checked inside the socket's own DNS lookup, so a second DNS answer cannot swap it (rebinding).
const publicOnly = new Agent({
  headersTimeout: 30_000, bodyTimeout: 60_000,
  connect: {
    timeout: 10_000,
    lookup: (host, opts, cb) => lookup(host, { ...opts, all: true }, (err, addrs) => {
      if (err) return cb(err, '', 0)
      if (!addrs.length || addrs.some(a => !isPublicIp(a.address))) return cb(new Error('عنوان داخلي غير مسموح'), '', 0)
      if ((opts as { all?: boolean }).all) return (cb as unknown as (e: null, a: typeof addrs) => void)(null, addrs)
      cb(null, addrs[0].address, addrs[0].family)
    }),
  },
})

export function assertPublicUrl(raw: string | URL, httpsOnly = false) {
  const u = new URL(raw)
  if (u.protocol !== 'https:' && (httpsOnly || u.protocol !== 'http:')) throw new Error('الرابط لازم يبدأ بـ https')
  if (u.username || u.password) throw new Error('رابط غير مسموح')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && !isPublicIp(host)) throw new Error('عنوان داخلي غير مسموح') // sockets skip DNS for literal IPs
  return u
}

/** fetch for addresses that users, tools or web pages choose. Never reaches the internal network. */
export async function publicFetch(raw: string | URL, init: RequestInit = {}, httpsOnly = false): Promise<Response> {
  let url = assertPublicUrl(raw, httpsOnly)
  for (let hop = 0; hop < 5; hop++) {
    const res = await undiciFetch(url, { ...init, redirect: 'manual', dispatcher: publicOnly })
    const next = res.headers.get('location')
    if (res.status < 300 || res.status > 399 || !next) return res
    await res.body?.cancel()
    const target = assertPublicUrl(new URL(next, url), httpsOnly)
    // Never forward credentials or a request body to another place.
    if (target.origin !== url.origin && (init.headers || init.body)) throw new Error('الخادم حوّل الطلب لموقع مختلف')
    url = target
  }
  throw new Error('تحويلات كثيرة')
}

export async function readCapped(res: Response, max: number) {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const chunk of res.body ?? []) {
    size += (chunk as Uint8Array).length
    if (size > max) throw new Error('المحتوى أكبر من المسموح')
    parts.push(chunk as Uint8Array)
  }
  return Buffer.concat(parts)
}

export const isTrustedLlm = (raw: string) => {
  const list = env().TRUSTED_LLM_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
  try { return list.includes(new URL(raw).origin) } catch { return false }
}
/** Model calls: the bundled FreeLLMAPI is reachable directly, any other provider must be public https. */
export const llmFetch = (url: string, init: RequestInit) =>
  isTrustedLlm(url) ? undiciFetch(url, { ...init, redirect: 'error' }) : publicFetch(url, init, true)
