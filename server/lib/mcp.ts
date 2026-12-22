import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { RequestInit } from 'undici'
import { sha256 } from './crypto'
import { publicFetch } from './net'

export type McpTool = { name: string; description: string; inputSchema: object }
const LIMIT = 4_000_000

const limitedFetch = async (url: string | URL, init?: unknown) => {
  const i = (init ?? {}) as RequestInit
  const res = await publicFetch(url, { ...i, headers: Object.fromEntries(new Headers(i.headers as HeadersInit)) }, true)
  let size = 0
  const cap = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) { (size += chunk.length) > LIMIT ? ctl.error(new Error('رد الأداة أكبر من المسموح')) : ctl.enqueue(chunk) },
  })
  const body = res.body ? (res.body as unknown as ReadableStream<Uint8Array>).pipeThrough(cap) : null
  return new Response(body, { status: res.status, statusText: res.statusText, headers: Object.fromEntries(res.headers) })
}

export async function withMcp<T>(url: string, headers: Record<string, string>, fn: (c: Client) => Promise<T>) {
  const client = new Client({ name: 'wakeel', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers }, fetch: limitedFetch as unknown as typeof fetch })
  try {
    await client.connect(transport, { timeout: 20_000 })
    return await fn(client)
  } finally { await client.close().catch(() => {}) }
}

export async function listMcpTools(c: Client): Promise<McpTool[]> {
  const { tools } = await c.listTools(undefined, { timeout: 20_000 })
  return tools.slice(0, 60).map(t => ({ name: t.name, description: (t.description ?? t.title ?? '').slice(0, 1000), inputSchema: t.inputSchema }))
}
const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canonical(x)])) : v
export const toolHash = (t: unknown) => sha256(JSON.stringify(canonical(t)))

/** Runs a tool only if the server still describes it exactly as it did when the person installed it. */
export const callMcpTool = (url: string, headers: Record<string, string>, approved: McpTool, args: object) =>
  withMcp(url, headers, async c => {
    const live = (await listMcpTools(c)).find(t => t.name === approved.name)
    if (!live || !toolHash(live).equals(toolHash(approved))) throw new Error('الأداة اتغيرت من وقت تثبيتها. أعد تثبيتها من المتجر بعد مراجعتها.')
    const r = await c.callTool({ name: approved.name, arguments: args as Record<string, unknown> }, undefined, { timeout: 90_000 })
    const text = ((r.content ?? []) as { type: string; text?: string }[]).map(p => p.type === 'text' ? p.text : `[${p.type}]`).join('\n')
    const out = text || JSON.stringify(r.structuredContent ?? {})
    if (r.isError) throw new Error(out.slice(0, 2000))
    return out
  })
