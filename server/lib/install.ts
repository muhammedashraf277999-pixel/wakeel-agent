import { z } from 'zod'
import { HttpError } from './http'
import { fetchSkill, inspectMcp, toolHash } from './store'

const headers = z.record(z.string().regex(/^[A-Za-z0-9-]{1,64}$/), z.string().min(1).max(4000).regex(/^[^\r\n]*$/)).refine(h => Object.keys(h).length <= 10).default({})
export const source = z.discriminatedUnion('source', [
  z.object({ source: z.enum(['mcp_registry', 'mcp_url']), ref: z.string().min(1).max(300), title: z.string().trim().min(1).max(120), version: z.string().min(1).max(100).default('live'), url: z.url().startsWith('https://').max(500), headers }).strict(),
  z.object({ source: z.literal('skill'), repo: z.string().max(200), sha: z.string(), path: z.string().max(400) }).strict(),
])
/** What will be installed, with a hash the person's approval is tied to. */
export async function inspect(s: z.output<typeof source>) {
  const m = s.source === 'skill'
    ? await fetchSkill(s.repo, s.sha, s.path).then(k => ({ title: k.name, description: k.description, body: k.body }))
    : { title: s.title, tools: await inspectMcp(s.url, s.headers) }
  return { manifest: m, hash: toolHash(m) }
}
export async function verified(s: z.output<typeof source>, hash: string) {
  const r = await inspect(s)
  if (r.hash.toString('hex') !== hash) throw new HttpError(409, 'الأداة اتغيرت، راجعها مرة تانية')
  return r
}
