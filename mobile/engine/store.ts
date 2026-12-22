import { sha256 } from '@noble/hashes/sha2.js'
import { z } from 'zod'
import { getJson, httpsOnly, mcp } from './net'
import { ApiError, bytes, hex, text, type Platform } from './platform'

const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canonical(x)])) : v
export const hashOf = (v: unknown) => hex(sha256(bytes(JSON.stringify(canonical(v)))))

type Remote = { type: string; url: string; headers?: { name: string; description?: string; isRequired?: boolean }[] }
/** Only tools hosted by their owners: nothing from the store is ever run on this device. */
export async function searchRegistry(p: Platform, q: string) {
  const { servers } = await getJson(p, `https://registry.modelcontextprotocol.io/v0.1/servers?version=latest&limit=60${q ? `&search=${encodeURIComponent(q)}` : ''}`)
  return (servers as { server: { name: string; title?: string; description?: string; version: string; remotes?: Remote[] } }[]).flatMap(({ server: s }) => {
    const r = s.remotes?.find(x => x.type === 'streamable-http' && x.url.startsWith('https://') && !x.url.includes('{'))
    return r ? [{ ref: s.name, title: (s.title ?? s.name).slice(0, 120), description: s.description ?? '', version: s.version, url: r.url, headers: (r.headers ?? []).map(h => ({ name: h.name, description: h.description ?? '', required: !!h.isRequired })) }] : []
  })
}
const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/
export async function listSkills(p: Platform, repo: string) {
  if (!REPO.test(repo)) throw new ApiError(400, 'اكتب المستودع بالشكل owner/repo')
  const h = { headers: { 'user-agent': 'wakeel' } }
  const { sha } = await getJson(p, `https://api.github.com/repos/${repo}/commits/HEAD`, h)
  const { tree } = await getJson(p, `https://api.github.com/repos/${repo}/git/trees/${sha}?recursive=1`, h)
  return { sha: sha as string, skills: (tree as { path: string }[]).filter(f => /(^|\/)SKILL\.md$/.test(f.path)).slice(0, 200).map(f => ({ path: f.path, name: f.path.split('/').at(-2) ?? repo.split('/')[1] })) }
}
const headers = z.record(z.string().regex(/^[A-Za-z0-9-]{1,64}$/), z.string().min(1).max(4000).regex(/^[^\r\n]*$/))
export const source = z.discriminatedUnion('source', [
  z.object({ source: z.literal('mcp'), ref: z.string().min(1).max(500), title: z.string().trim().min(1).max(120), version: z.string().min(1).max(100), url: z.string().max(500), headers }).strict(),
  z.object({ source: z.literal('skill'), repo: z.string().regex(REPO), sha: z.string().regex(/^[0-9a-f]{40}$/), path: z.string().max(400).regex(/(^|\/)SKILL\.md$/).refine(x => !x.split('/').includes('..')) }).strict(),
])
export type Source = z.output<typeof source>
/** What would be installed. The person approves this exact content: the hash is checked again on install. */
export async function inspect(p: Platform, s: Source) {
  if (s.source === 'mcp') {
    const tools = await (await mcp(p, httpsOnly(s.url), s.headers)).tools()
    if (!tools.length) throw new ApiError(502, 'الأداة فاضية')
    const m = { title: s.title, description: '', tools }
    return { ...m, hash: hashOf(m) }
  }
  const r = await p.fetch(`https://raw.githubusercontent.com/${s.repo}/${s.sha}/${s.path.split('/').map(encodeURIComponent).join('/')}`, { timeout: 25_000, max: 100_000 })
  if (r.status !== 200) throw new ApiError(502, 'تعذر تنزيل المهارة')
  const body = text(r.body), head = body.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  const field = (k: string) => head.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].replace(/^["']|["']$/g, '').trim()
  const m = { title: (field('name') ?? s.path.split('/').at(-2) ?? s.repo).slice(0, 120), description: (field('description') ?? '').slice(0, 600), body }
  return { ...m, hash: hashOf(m) }
}
