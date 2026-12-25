import { events, explain, getJson, post, refuses, renews, type Live, type Message, type Provider, type ToolCall, type ToolDef } from './net'
import { ApiError, text, type Platform } from './platform'

const ROOT = 'https://generativelanguage.googleapis.com'
type Reply = { text: string; sources: { title: string; url: string }[] }
export const isGemini = (url: string) => url.startsWith(`${ROOT}/`)
/** Google's own word for a call that another model made. */
export const SKIP = 'skip_thought_signature_validator'
const own = (all: Provider[]) => all.filter(v => isGemini(v.base_url))
export const hasGemini = (all: Provider[]) => own(all).length > 0
/** Newest flash model first: they watch video and have a free quota. */
export const flashModels = (names: string[]) => [...names.map(n => n.replace(/^models\//, '')).filter(n => /^gemini-[\d.]+-flash(-lite)?$/.test(n)).sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7)) || a.length - b.length).slice(0, 4), 'gemini-flash-latest']
/** Google's own interface: it takes video and web search, which the shared one does not. */
export async function native(p: Platform, all: Provider[], body: object, timeout = 60_000): Promise<Reply> {
  let last: unknown
  for (const v of own(all)) for (const m of flashModels((v as Provider & { models?: string[] }).models ?? [])) {
    const r = await p.fetch(`${ROOT}/v1beta/models/${m}:generateContent`, { method: 'POST', timeout, max: 4_000_000, headers: { 'content-type': 'application/json', 'x-goog-api-key': v.api_key }, body: JSON.stringify(body) })
    const raw = text(r.body)
    if (r.status === 200) {
      const c = JSON.parse(raw).candidates?.[0], out = ((c?.content?.parts ?? []) as { text?: string; thought?: boolean }[]).filter(x => x.text && !x.thought).map(x => x.text).join('')
      if (out) return { text: out, sources: ((c.groundingMetadata?.groundingChunks ?? []) as { web?: { uri: string; title: string } }[]).flatMap(x => (x.web ? [{ title: x.web.title, url: x.web.uri }] : [])) }
      last = new Error('Gemini رجّع رداً فارغاً'); continue
    }
    const e = Object.assign(new ApiError(502, `Gemini رد بخطأ ${r.status}`), { code: r.status, why: raw.slice(0, 2000) })
    if (r.status !== 404 || !last) last = e // a model that is gone says nothing about the request
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key/i.test(raw))) break // the same answer from every model of this key
  }
  throw last ?? new Error('مفيش مفتاح Gemini')
}
/** Puts a file on Google's side for one question. `drop` removes it again. */
export async function lend(p: Platform, all: Provider[], mime: string, data: Uint8Array) {
  const v = own(all)[0], key = { 'x-goog-api-key': v.api_key }
  const start = await p.fetch(`${ROOT}/upload/v1beta/files`, { method: 'POST', headers: { ...key, 'content-type': 'application/json', 'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start', 'x-goog-upload-header-content-length': String(data.length), 'x-goog-upload-header-content-type': mime }, body: '{"file":{"display_name":"media"}}' })
  const to = start.headers['x-goog-upload-url'] ?? ''
  if (start.status !== 200 || !to.startsWith(`${ROOT}/`)) throw new Error(`Gemini رفض الملف (${start.status})`)
  const up = await p.fetch(to, { method: 'POST', timeout: 900_000, headers: { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' }, body: data })
  if (up.status !== 200) throw new Error(`رفع الملف لـ Gemini فشل (${up.status})`)
  let f = JSON.parse(text(up.body)).file as { name: string; uri: string; state: string }
  const drop = () => p.fetch(`${ROOT}/v1beta/${f.name}`, { method: 'DELETE', headers: key }).then(() => {}, () => {})
  try {
    for (let i = 0; f.state === 'PROCESSING'; i++) { if (i > 100) throw new Error('Gemini أخد وقت طويل في تجهيز الفيديو'); await new Promise(r => setTimeout(r, 3000)); f = await getJson(p, `${ROOT}/v1beta/${f.name}`, { headers: key }) }
    if (f.state === 'FAILED') throw new Error('Gemini مقدرش يفتح الفيديو ده')
  } catch (e) { await drop(); throw e }
  return { uri: f.uri, provider: v, drop }
}

/** The same conversation in Google's own form, for keys that its shared interface refuses. */
export async function nativeChat(p: Platform, v: Provider, messages: Message[], tools: ToolDef[], live?: Live): Promise<{ message: Message; model: string; tokens: number }> {
  type Part = Record<string, unknown>
  const contents: { role: string; parts: Part[] }[] = [], names = new Map<string, string>()
  const add = (role: string, parts: Part[]) => { const last = contents.at(-1); if (last?.role === role) last.parts.push(...parts); else contents.push({ role, parts }) }
  for (const m of messages) {
    if (m.role === 'user') add('user', typeof m.content === 'string' ? [{ text: m.content }] : (m.content ?? []).map(c => { if (c.type === 'text') return { text: c.text }; const [, mime_type, data] = c.image_url.url.match(/^data:([^;]+);base64,(.*)$/s) ?? []; return { inline_data: { mime_type, data } } }))
    if (m.role === 'assistant') add('model', [...(m.content ? [{ text: m.content }] : []), ...(m.tool_calls ?? []).map((c, i) => { names.set(c.id, c.function.name); const sign = c.extra_content?.google?.thought_signature ?? (i ? undefined : SKIP); let args = {}; try { args = JSON.parse(c.function.arguments || '{}') } catch { /* the tool already reported it */ } return { functionCall: { name: c.function.name, args }, ...(sign ? { thoughtSignature: sign } : {}) } })])
    if (m.role === 'tool') add('user', [{ functionResponse: { name: names.get(m.tool_call_id!) ?? 'tool', response: { result: m.content } } }])
  }
  const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n')
  const still = `${v.model}|still`, think = live?.quick && !refuses.has(still) ? { generationConfig: { thinkingConfig: /2\.5/.test(v.model) ? { thinkingBudget: 0 } : { thinkingLevel: 'low' } } } : {}
  type Said = { text?: string; thought?: boolean; thoughtSignature?: string; functionCall?: { name: string; args?: object } }
  const partsOf = (e: any) => (e.candidates?.[0]?.content?.parts ?? []) as Said[]
  const r = await post(p, `${ROOT}/v1beta/models/${v.model}:${live ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, { method: 'POST', timeout: 120_000, max: 4_000_000, headers: { 'content-type': 'application/json', 'x-goog-api-key': v.api_key },
    body: JSON.stringify({ contents, ...think, ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}), ...(tools.length ? { tools: [{ functionDeclarations: tools.map(t => ({ name: t.function.name, description: t.function.description, ...(Object.keys((t.function.parameters as { properties?: object }).properties ?? {}).length ? { parametersJsonSchema: t.function.parameters } : {}) })) }] } : {}) }) }, live, e => (partsOf(e).length ? partsOf(e).filter(x => x.text && !x.thought).map(x => x.text).join('') : null))
  if (r.status !== 200) { const why = text(r.body).slice(0, 4000), told = explain(v, r.status, why); if (r.status === 400 && 'generationConfig' in think && /think/i.test(why)) { refuses.add(still); return nativeChat(p, v, messages, tools, live) } throw Object.assign(new Error(told.message), { retry: r.status >= 500, code: told.code, why, daily: r.status === 429 && /per ?day/i.test(why), after: r.status === 429 && /per ?day/i.test(why) ? renews(ROOT) : undefined }) }
  const all = live ? events(text(r.body)) : [JSON.parse(text(r.body))], b = all.at(-1) ?? {}, parts = all.flatMap(partsOf)
  const calls: ToolCall[] = parts.filter(x => x.functionCall).map(x => ({ id: `g${Math.random().toString(36).slice(2, 10)}`, type: 'function', function: { name: x.functionCall!.name, arguments: JSON.stringify(x.functionCall!.args ?? {}) }, ...(x.thoughtSignature ? { extra_content: { google: { thought_signature: x.thoughtSignature } } } : {}) }))
  const content = parts.filter(x => x.text && !x.thought).map(x => x.text).join('') || null
  if (!content && !calls.length) throw Object.assign(new Error(`${v.name} رجّع رداً فارغاً`), { retry: true })
  return { message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}) }, model: `${v.name} · ${b.modelVersion ?? v.model}`, tokens: Number(b.usageMetadata?.totalTokenCount) || 0 }
}
