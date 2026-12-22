import { isGemini, nativeChat, SKIP } from './gemini'
import { ApiError, bytes, hex, NetworkError, text, type Platform, type Req, type Row } from './platform'

const LOOP = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/
export const isLoopback = (u: string) => LOOP.test(u)
export const isAllowedProvider = (u: string) => isLoopback(u) || u.startsWith('https://')
export function httpsOnly(u: string) { if (!/^https:\/\//.test(u)) throw new ApiError(400, 'الرابط لازم يبدأ بـ https'); return u }

export async function getJson(p: Platform, url: string, r: Req = {}, loopback = false) {
  const res = await p.fetch(url, { timeout: 25_000, max: 8_000_000, ...r }, loopback)
  if (res.status >= 400) throw Object.assign(new ApiError(502, `المصدر رد بخطأ ${res.status}`), { code: res.status })
  return JSON.parse(text(res.body))
}

export async function getJsonless(p: Platform, url: string) {
  const res = await p.fetch(url, { timeout: 25_000, max: 8_000_000 })
  if (res.status !== 200) throw new ApiError(502, `المصدر رد بخطأ ${res.status}`)
  return text(res.body)
}

// ---- models
export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string }; extra_content?: { google?: { thought_signature?: string } } }
export type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export type Message = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null | Part[]; tool_calls?: ToolCall[]; tool_call_id?: string }
export type ToolDef = { type: 'function'; function: { name: string; description: string; parameters: object } }
export type Provider = { name: string; base_url: string; api_key: string; model: string }
const base = (u: string) => u.replace(/\/+$/, '')

// Some free models refuse tools. They get the tools described in words and answer with one JSON object.
const wordy = new Set<string>(), nativeOnly = new Set<string>()
const inWords = (messages: Message[], tools: ToolDef[]): Message[] => messages.map((m, i): Message => i === 0 && tools.length
  ? { role: 'system', content: `${m.content}\n\nTools you can use:\n${tools.map(t => `${t.function.name}: ${t.function.description}\n  args: ${JSON.stringify((t.function.parameters as { properties?: object }).properties ?? {})}`).join('\n')}\n\nTo use a tool, reply with only {"tool": "name", "args": {...}} and nothing else. You will get its output, then continue. When finished, reply with the final answer as normal text.` }
  : m.tool_calls?.length ? { role: 'assistant', content: m.tool_calls.map(c => `{"tool": ${JSON.stringify(c.function.name)}, "args": ${c.function.arguments || '{}'}}`).join('\n') } : m.role === 'tool' ? { role: 'user', content: m.content } : m)
/** A tool call written as text, by a model that has no other way or that slipped. */
export function calledInWords(content: string, tools: ToolDef[]): ToolCall[] {
  const s = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  if (!s.startsWith('{') || !s.endsWith('}')) return []
  try {
    const j = JSON.parse(s), name = j.tool ?? j.name, args = j.args ?? j.arguments ?? j.parameters ?? {}
    return tools.some(t => t.function.name === name) ? [{ id: `w${Math.random().toString(36).slice(2, 11)}`, type: 'function', function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }] : []
  } catch { return [] }
}
export const auth = (v: { base_url: string; api_key: string }): Record<string, string> => ({ authorization: `Bearer ${v.api_key}`, ...(v.base_url.includes('//api.anthropic.com') ? { 'x-api-key': v.api_key, 'anthropic-version': '2023-06-01' } : {}) })
/** Each provider refuses fields it does not know, so a conversation that moves between keys is written again for the one that gets it. */
function forHost(v: Provider, messages: Message[]): Message[] {
  const google = isGemini(v.base_url), short = v.base_url.includes('mistral.ai')
  // Mistral takes only ids of nine letters and digits.
  const name = (id = '') => { if (!short || /^[a-zA-Z0-9]{9}$/.test(id)) return id; let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 101559956668415; return h.toString(36).padStart(9, '0').slice(-9) }
  return messages.map(m => {
    const x = m as Message & { reasoning_content?: string; reasoning_details?: unknown }
    if (m.role === 'tool') return { role: 'tool', tool_call_id: name(m.tool_call_id), content: m.content }
    if (m.role !== 'assistant') return { role: m.role, content: m.content }
    const calls = m.tool_calls?.map(c => ({ id: name(c.id), type: 'function' as const, function: { name: c.function.name, arguments: c.function.arguments || '{}' }, ...(google && c.extra_content ? { extra_content: c.extra_content } : {}) }))
    // Gemini wants its own mark on the first call; a call made by another model says so.
    if (google && calls?.length && !calls.some(c => c.extra_content)) calls[0].extra_content = { google: { thought_signature: SKIP } }
    return { role: 'assistant', content: m.content, ...(calls?.length ? { tool_calls: calls } : {}), ...(v.base_url.includes('deepseek.com') && x.reasoning_content ? { reasoning_content: x.reasoning_content } : {}), ...(v.base_url.includes('openrouter.ai') && x.reasoning_details ? { reasoning_details: x.reasoning_details } : {}) } as Message
  })
}
/** What the provider said was wrong, in words the person can act on. The key never appears in it. */
export function explain(v: { name: string; base_url: string; api_key: string }, status: number, raw: string) {
  let said = raw
  try { const j = [JSON.parse(raw)].flat()[0]; said = String(j.error?.message ?? j.message ?? j.detail ?? j.error ?? raw) } catch { said = /<html|<!doctype/i.test(raw) ? '' : raw }
  said = said.replace(/\s+/g, ' ').split(v.api_key || '\0').join('•••').slice(0, 300)
  if (status === 401 || (status === 400 && /api key|auth key/i.test(said))) return { code: 401, message: `${v.name}: المفتاح مرفوض. انسخه كامل من صفحة المفاتيح، ولو قديم اعمل واحد جديد. (${said})` }
  if (/data policy|privacy|guardrail/i.test(said)) return { code: status, message: `${v.name}: لازم تسمح بالنماذج المجانية من openrouter.ai/settings/privacy وبعدها جرّب تاني. (${said})` }
  if (/location is not supported|country|region/i.test(said)) return { code: status, message: `${v.name} مش متاح من بلدك أو من الـ VPN اللي شغال. (${said})` }
  if (status === 402) return { code: 402, message: `${v.name}: النموذج ده محتاج رصيد مدفوع. (${said})` }
  if (status === 429) return { code: 429, message: `${v.name}: المفتاح سليم بس الحصة خلصت دلوقتي. (${said})` }
  return { code: status, message: `${v.name} رد بخطأ ${status}${said ? `: ${said}` : ''}` }
}
async function once(p: Platform, v: Provider, messages: Message[], tools: ToolDef[]): Promise<{ message: Message; model: string; tokens: number }> {
  const lane = `${v.base_url}|${v.model}`, plain = wordy.has(lane) && messages.length > 1
  if (isGemini(v.base_url) && nativeOnly.has(v.api_key)) return nativeChat(p, v, messages, tools)
  // Gemini refuses an empty list of parameters.
  const listed = isGemini(v.base_url) ? tools.map(t => (Object.keys((t.function.parameters as { properties?: object }).properties ?? {}).length ? t : { type: t.type, function: { name: t.function.name, description: t.function.description } })) : tools
  const res = await p.fetch(`${base(v.base_url)}/chat/completions`, {
    method: 'POST', timeout: 120_000, max: 4_000_000, headers: { 'content-type': 'application/json', ...auth(v) },
    body: JSON.stringify({ model: v.model, messages: forHost(v, plain ? inWords(messages, tools) : messages), ...(tools.length && !plain ? { tools: listed, tool_choice: 'auto' } : {}) }),
  }, isLoopback(v.base_url))
  if (res.status !== 200) {
    const why = text(res.body).slice(0, 4000), told = explain(v, res.status, why)
    // Google's newer keys may be taken only by its own interface.
    if (told.code === 401 && isGemini(v.base_url)) { const r = await nativeChat(p, v, messages, tools).catch(() => null); if (r) { nativeOnly.add(v.api_key); return r } }
    if (!plain && tools.length && messages.length > 1 && [400, 404, 422].includes(res.status) && /tool|function/i.test(why)) { wordy.add(lane); return once(p, v, messages, tools) }
    const after = Number(res.headers['retry-after']) * 1000 || undefined
    throw Object.assign(new Error(told.message), { retry: res.status >= 500, code: told.code, why, after: res.status === 429 && /per[ _-]?day|daily/i.test(why) ? Math.max(after ?? 0, 3600_000) : after })
  }
  const b = JSON.parse(text(res.body)), m = b.choices?.[0]?.message
  if (Array.isArray(m?.content)) m.content = (m.content as { type: string; text?: string }[]).map(c => (c.type === 'text' ? c.text ?? '' : '')).join('') // some reasoning models answer in parts
  if (b.error && !m) { const told = explain(v, Number(b.error.code) || 502, JSON.stringify(b)); throw Object.assign(new Error(told.message), { retry: told.code >= 500, code: told.code, why: told.message }) }
  if (!m || (!m.content && !m.tool_calls?.length)) throw Object.assign(new Error(`${v.name} رجّع رداً فارغاً`), { retry: true })
  const calls: ToolCall[] = m.tool_calls?.length ? m.tool_calls : calledInWords(m.content ?? '', tools)
  return { tokens: Number(b.usage?.total_tokens) || 0, message: { ...m, role: 'assistant', content: m.tool_calls?.length || !calls.length ? m.content ?? null : null, ...(calls.length ? { tool_calls: calls } : {}) } as Message, model: `${v.name} · ${res.headers['x-routed-via'] ?? b.model ?? v.model}` }
}
/** Tries each provider in turn, twice when it is down. */
export async function chat(p: Platform, providers: Provider[], messages: Message[], tools: ToolDef[], pause = 1500) {
  let last: unknown, reached = false
  for (const v of providers) for (let i = 0; i < 2; i++) {
    try { return await once(p, v, messages, tools) } catch (e) {
      // An offline phone still "reaches" nothing; keep that apart from a provider that answered with an error.
      if (!(e instanceof NetworkError)) { last = e; reached = true } else last ??= e
      if (!(e instanceof NetworkError) && !(e as { retry?: boolean }).retry) break
      if (i === 0) await new Promise(r => setTimeout(r, pause))
    }
  }
  throw reached ? last : new NetworkError('لا يوجد اتصال')
}
/** Models that only draw, listen, rank or call one tool cannot run a task. */
export const chats = (m: string) => !/embed|whisper|tts|image|imagen|veo|guard|moderation|audio|live|aqa|ocr|transcri|rerank|robotics|computer-use|lyria|banana|decider|toolcall|safety|reward|translate|parakeet|starcoder|gliner|raven-/i.test(m)
export async function listModels(p: Platform, url: string, key: string, name = 'المزود'): Promise<string[]> {
  const router = url.includes('//openrouter.ai'), v = { name, base_url: url, api_key: key }
  let res = await p.fetch(`${base(url)}/models${router ? '?supported_parameters=tools' : ''}`, { timeout: 40_000, max: 12_000_000, headers: auth(v) }, isLoopback(url))
  if (res.status >= 400 && isGemini(url)) res = await p.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { timeout: 40_000, headers: { 'x-goog-api-key': key } })
  if (res.status >= 400) { const told = explain(v, res.status, text(res.body)); throw Object.assign(new ApiError(502, told.message), { code: told.code }) }
  let r: { data?: Row[]; models?: Row[] }
  try { r = JSON.parse(text(res.body)) } catch { throw Object.assign(new ApiError(502, 'العنوان ده مش بيرجّع قائمة نماذج'), { code: 404 }) }
  const all = (r.data ?? r.models ?? []).filter(m => !router || Number(m.pricing?.prompt) === 0).map(m => String(m.id ?? m.name).replace(/^models\//, '')).filter(chats)
  return all.sort((a, b) => Number(b.endsWith(':free')) - Number(a.endsWith(':free'))).slice(0, 200)
}

// ---- MCP over streamable HTTP
export type McpTool = { name: string; description: string; inputSchema: object }
export async function mcp(p: Platform, url: string, headers: Record<string, string>) {
  httpsOnly(url)
  let session = '', version = '2025-06-18', n = 0
  const send = async (method: string, params: object | undefined, timeout: number, reply = true) => {
    const id = ++n
    const res = await p.fetch(url, { method: 'POST', timeout, max: 4_000_000,
      headers: { ...headers, 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session } : {}), ...(method === 'initialize' ? {} : { 'mcp-protocol-version': version }) },
      body: JSON.stringify({ jsonrpc: '2.0', ...(reply ? { id } : {}), method, ...(params ? { params } : {}) }) })
    if (res.status === 401 || res.status === 403) throw new ApiError(502, 'الأداة محتاجة مفتاح دخول صحيح')
    if (res.status >= 400) throw new ApiError(502, `الأداة ردت بخطأ ${res.status}`)
    session = res.headers['mcp-session-id'] ?? session
    if (!reply) return null
    const raw = text(res.body)
    const all = (res.headers['content-type'] ?? '').includes('event-stream')
      ? raw.split(/\r?\n\r?\n/).map(e => e.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n')).filter(Boolean).map(d => JSON.parse(d)) : [JSON.parse(raw)].flat()
    const m = all.find(x => x.id === id)
    if (!m) throw new ApiError(502, 'الأداة لم ترد')
    if (m.error) throw new ApiError(502, String(m.error.message ?? 'خطأ من الأداة').slice(0, 500))
    return m.result
  }
  const hi = await send('initialize', { protocolVersion: version, capabilities: {}, clientInfo: { name: 'wakeel', version: '2.0.0' } }, 25_000)
  version = hi.protocolVersion ?? version
  await send('notifications/initialized', undefined, 25_000, false)
  return {
    async tools(): Promise<McpTool[]> {
      const out: McpTool[] = []
      let cursor: string | undefined
      do {
        const r = await send('tools/list', cursor ? { cursor } : {}, 25_000)
        for (const t of r.tools ?? []) out.push({ name: String(t.name), description: String(t.description ?? t.title ?? '').slice(0, 1000), inputSchema: t.inputSchema ?? { type: 'object' } })
        cursor = r.nextCursor
      } while (cursor && out.length < 60)
      return out.slice(0, 60)
    },
    async call(name: string, args: object) {
      const r = await send('tools/call', { name, arguments: args }, 90_000)
      const out = ((r.content ?? []) as { type: string; text?: string }[]).map(c => (c.type === 'text' ? c.text : `[${c.type}]`)).join('\n') || JSON.stringify(r.structuredContent ?? {})
      if (r.isError) throw new Error(out.slice(0, 2000))
      return out
    },
  }
}

// ---- speech to text
const KNOWN: [RegExp, string][] = [[/groq\.com/, 'whisper-large-v3-turbo'], [/openai\.com/, 'whisper-1'], [/mistral\.ai/, 'voxtral-mini-latest']]
export function form(boundary: string, fields: Record<string, string>, file: { field: string; name: string; data: Uint8Array }) {
  const head = bytes(`${Object.entries(fields).map(([k, v]) => `--${boundary}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join('')}--${boundary}\r\ncontent-disposition: form-data; name="${file.field}"; filename="${file.name.replace(/["\r\n]/g, '_')}"\r\ncontent-type: application/octet-stream\r\n\r\n`), tail = bytes(`\r\n--${boundary}--\r\n`)
  const raw = new Uint8Array(head.length + file.data.length + tail.length)
  raw.set(head); raw.set(file.data, head.length); raw.set(tail, head.length + file.data.length)
  return { raw, type: `multipart/form-data; boundary=${boundary}` }
}
export const canHear = (all: Provider[]) => all.some(v => KNOWN.some(([r]) => r.test(v.base_url)))
/** `times` writes the minute before each part, where the provider gives it. */
export async function transcribe(p: Platform, all: Provider[], name: string, data: Uint8Array, times = false) {
  let last: unknown
  for (const v of all) {
    const model = KNOWN.find(([r]) => r.test(v.base_url))?.[1]
    if (!model) continue
    const f = form(`w${hex(p.random(12))}`, { model, response_format: times && !v.base_url.includes('mistral') ? 'verbose_json' : 'json' }, { field: 'file', name, data })
    try {
      const r = await p.fetch(`${base(v.base_url)}/audio/transcriptions`, { method: 'POST', timeout: times ? 300_000 : 60_000, headers: { 'content-type': f.type, ...auth(v) }, body: f.raw })
      if (r.status !== 200) throw new Error(explain(v, r.status, text(r.body)).message)
      const b = JSON.parse(text(r.body)) as { text?: string; segments?: { start: number; text: string }[] }
      if (times && b.segments?.length) return b.segments.map(z => `[${Math.floor(z.start / 60)}:${String(Math.floor(z.start % 60)).padStart(2, '0')}] ${z.text.trim()}`).join('\n')
      return String(b.text ?? '').trim()
    } catch (e) { last = e }
  }
  throw last ?? new ApiError(409, 'علشان أفهم الصوت أضف مفتاح Groq مجاني من الإعدادات')
}
