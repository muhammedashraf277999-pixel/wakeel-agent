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
  /** Guidance written for this person by their own model. */
  z.object({ source: z.literal('own'), title: z.string().trim().min(1).max(120), description: z.string().trim().min(1).max(600), body: z.string().trim().min(1).max(20_000) }).strict(),
])
export type Source = z.output<typeof source>
/** What would be installed. The person approves this exact content: the hash is checked again on install. */
export async function inspect(p: Platform, s: Source) {
  if (s.source === 'mcp') {
    if (/notion|نوشن/i.test(`${s.title} ${s.ref} ${s.url}`)) throw new ApiError(400, 'نوشن موجود جوه وكيلي من غير إضافات. اربطه من الأقسام > "Notion وGoogle Drive"')
    const tools = await (await mcp(p, httpsOnly(s.url), s.headers)).tools()
    if (!tools.length) throw new ApiError(502, 'الأداة فاضية')
    const m = { title: s.title, description: '', tools }
    return { ...m, hash: hashOf(m) }
  }
  if (s.source === 'own') { const m = { title: s.title, description: s.description, body: s.body }; return { ...m, hash: hashOf(m) } }
  const r = await p.fetch(`https://raw.githubusercontent.com/${s.repo}/${s.sha}/${s.path.split('/').map(encodeURIComponent).join('/')}`, { timeout: 25_000, max: 100_000 })
  if (r.status !== 200) throw new ApiError(502, 'تعذر تنزيل المهارة')
  const body = text(r.body), head = body.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  const field = (k: string) => head.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].replace(/^["']|["']$/g, '').trim()
  const m = { title: (field('name') ?? s.path.split('/').at(-2) ?? s.repo).slice(0, 120), description: (field('description') ?? '').slice(0, 600), body }
  return { ...m, hash: hashOf(m) }
}

const picked = z.object({ own: z.array(z.object({ title: z.string().min(1).max(120), description: z.string().min(1).max(600), body: z.string().min(1).max(20_000) })).max(3).catch([]), skills: z.array(z.string()).max(4).catch([]), search: z.array(z.string().regex(/^[\w -]{2,40}$/)).max(3).catch([]) })
/** Skills and tools for the work a person describes. These are only suggestions: each one is shown whole and installed by the person. */
export async function suggest(p: Platform, need: string, ask: (prompt: string) => Promise<string>) {
  const repo = 'anthropics/skills', store = await listSkills(p, repo).catch(() => null)
  const out = await ask(`A person describes the work they want their agent to be great at:\n<need>\n${need}\n</need>\nReply with one JSON object only:
{"own": up to 3 skills written for exactly this work, each {"title": short name in the person's language, "description": one sentence on when to use it, "body": a practical guide in Markdown in the person's language, 200 to 500 words: steps, quality checks, output format, common mistakes. The agent can search the web, read pages and files, watch videos, make Word/Excel/PowerPoint/PDF files and pictures, and run JavaScript. Do not mention other tools},
 "skills": names from this list that truly fit, or []: ${store?.skills.map(s => s.name).join(', ') ?? ''},
 "search": up to 2 short English keywords for outside services this work needs, or []}`)
  const from = out.indexOf('{'), to = out.lastIndexOf('}')
  const v = (() => { try { return picked.parse(JSON.parse(out.slice(from, to + 1))) } catch { throw new ApiError(502, 'معلش، ماقدرتش أقترح دلوقتي. جرّب تاني أو وضّح شغلك أكتر.') } })()
  const found = (await Promise.all(v.search.slice(0, 2).map(q => searchRegistry(p, q).catch(() => [])))).flatMap(l => l.slice(0, 3))
  return { own: v.own, skills: store?.skills.filter(s => v.skills.includes(s.name)).map(s => ({ repo, sha: store.sha, ...s })) ?? [], tools: found.filter((f, i) => found.findIndex(z => z.ref === f.ref) === i) }
}
