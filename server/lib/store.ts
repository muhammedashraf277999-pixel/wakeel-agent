import { env } from './env'
import { HttpError } from './http'
import { listMcpTools, toolHash, withMcp } from './mcp'
import { publicFetch, readCapped } from './net'

const getJson = async (url: string) => {
  const r = await publicFetch(url, { signal: AbortSignal.timeout(20_000) }, true)
  if (!r.ok) throw new HttpError(502, `المصدر رد بخطأ ${r.status}`)
  return JSON.parse((await readCapped(r, 8_000_000)).toString())
}
type Header = { name: string; description?: string; isRequired?: boolean; isSecret?: boolean }
type Remote = { type: string; url: string; headers?: Header[]; variables?: object }

/** Remote MCP servers from the official registry. Local-only servers are left out: nothing runs on the phone or our host. */
export async function searchRegistry(q: string) {
  const u = new URL('/v0.1/servers', env().MCP_REGISTRY)
  u.search = new URLSearchParams({ version: 'latest', limit: '60', ...(q ? { search: q } : {}) }).toString()
  const { servers } = await getJson(u.toString())
  return (servers as { server: { name: string; title?: string; description?: string; version: string; websiteUrl?: string; remotes?: Remote[] } }[]).flatMap(({ server: s }) => {
    const r = s.remotes?.find(x => x.type === 'streamable-http' && x.url.startsWith('https://') && !x.url.includes('{'))
    return r ? [{ ref: s.name, title: (s.title ?? s.name).slice(0, 120), description: s.description ?? '', version: s.version, website: s.websiteUrl ?? null, url: r.url,
      headers: (r.headers ?? []).map(h => ({ name: h.name, description: h.description ?? '', required: !!h.isRequired })) }] : []
  })
}

export async function inspectMcp(url: string, headers: Record<string, string>) {
  try {
    const tools = await withMcp(url, headers, listMcpTools)
    if (!tools.length) throw new Error('لا توجد أدوات')
    return tools
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    throw new HttpError(502, /401|403|unauthori/i.test(m) ? 'الأداة محتاجة مفتاح دخول صحيح' : `تعذر الاتصال بالأداة: ${m.slice(0, 200)}`)
  }
}

const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/
export async function listSkills(repo: string) {
  if (!REPO.test(repo)) throw new HttpError(400, 'اكتب المستودع بالشكل owner/repo')
  const { sha } = await getJson(`https://api.github.com/repos/${repo}/commits/HEAD`)
  const { tree } = await getJson(`https://api.github.com/repos/${repo}/git/trees/${sha}?recursive=1`)
  return { sha: sha as string, skills: (tree as { path: string }[]).filter(f => /(^|\/)SKILL\.md$/.test(f.path)).slice(0, 200)
    .map(f => ({ path: f.path, name: f.path.split('/').at(-2) ?? repo.split('/')[1] })) }
}
/** Text only and pinned to one commit. Scripts that ship next to a skill are never downloaded. */
export async function fetchSkill(repo: string, sha: string, path: string) {
  if (!REPO.test(repo) || !/^[0-9a-f]{40}$/.test(sha) || !/(^|\/)SKILL\.md$/.test(path) || path.split('/').includes('..')) throw new HttpError(400, 'مهارة غير صالحة')
  const r = await publicFetch(`https://raw.githubusercontent.com/${repo}/${sha}/${path.split('/').map(encodeURIComponent).join('/')}`, { signal: AbortSignal.timeout(20_000) }, true)
  if (!r.ok) throw new HttpError(502, 'تعذر تنزيل المهارة')
  const text = (await readCapped(r, 100_000)).toString()
  const head = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
  const field = (k: string) => head.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].replace(/^["']|["']$/g, '').trim()
  return { name: field('name') ?? path.split('/').at(-2) ?? repo, description: (field('description') ?? '').slice(0, 600), body: text }
}
export { toolHash }
