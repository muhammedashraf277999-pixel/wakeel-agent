import { readCapped, llmFetch } from './net'

export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } }
export type Message = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string }
export type ToolDef = { type: 'function'; function: { name: string; description: string; parameters: object } }
export type Provider = { baseUrl: string; apiKey: string; model: string }

async function once(p: Provider, messages: Message[], tools: ToolDef[]) {
  const res = await llmFetch(`${p.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${p.apiKey}` },
    body: JSON.stringify({ model: p.model, messages, ...(tools.length ? { tools, tool_choice: 'auto' } : {}) }),
    signal: AbortSignal.timeout(120_000),
  })
  const raw = (await readCapped(res, 4_000_000)).toString()
  if (!res.ok) throw Object.assign(new Error(`مزود النموذج رد بخطأ ${res.status}`), { retry: res.status === 429 || res.status >= 500 })
  const body = JSON.parse(raw)
  const m = body.choices?.[0]?.message
  if (!m || (!m.content && !m.tool_calls?.length)) throw Object.assign(new Error('النموذج رجّع رداً فارغاً'), { retry: true })
  return {
    message: { ...m, role: 'assistant', content: m.content ?? null } as Message,
    model: res.headers.get('x-routed-via') ?? body.model ?? p.model,
    tokensIn: Number(body.usage?.prompt_tokens) || 0, tokensOut: Number(body.usage?.completion_tokens) || 0,
  }
}

/** Tries each provider in order, three attempts each. */
export async function chat(providers: Provider[], messages: Message[], tools: ToolDef[], delay = 2000) {
  let last: unknown
  for (const p of providers) {
    for (let i = 0; i < 3; i++) {
      try { return await once(p, messages, tools) } catch (e) {
        last = e
        if ((e as { retry?: boolean }).retry === false) break
        if (i < 2) await new Promise(r => setTimeout(r, delay * 2 ** i))
      }
    }
  }
  throw last
}
