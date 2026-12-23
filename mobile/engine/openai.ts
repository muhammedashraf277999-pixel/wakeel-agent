import type { Message, Provider, ToolDef } from './net'
import type { Req } from './platform'

/** OpenAI's newer models take tools together with thinking only through its Responses interface. */
export const wantsResponses = (v: Provider) => v.base_url.includes('//api.openai.com') && /^(gpt-(5\.[4-9]|[6-9]|\d{2})|o\d)/.test(v.model)
type Kept = { openai?: { model: string; items: any[] } }
const parts = (c: Message['content']) => (Array.isArray(c) ? c.map(x => (x.type === 'text' ? { type: 'input_text', text: x.text } : { type: 'input_image', image_url: x.image_url.url })) : c ?? '')
/** The conversation in the form this interface takes. The model's own thoughts go back to it as they came, and to no other model. */
export function asItems(v: Provider, messages: Message[], thoughts = true): object[] {
  return messages.flatMap((m): object[] => {
    if (m.role === 'tool') return [{ type: 'function_call_output', call_id: m.tool_call_id, output: String(m.content ?? '') }]
    if (m.role !== 'assistant') return [{ role: m.role, content: parts(m.content) }]
    const own = (m as Kept).openai; if (thoughts && own?.model === v.model) return own.items
    return [...(m.content ? [{ role: 'assistant', content: String(m.content) }] : []), ...(m.tool_calls ?? []).map(c => ({ type: 'function_call', call_id: c.id, name: c.function.name, arguments: c.function.arguments || '{}' }))]
  })
}
export const request = (v: Provider, messages: Message[], tools: ToolDef[], o: { quick: boolean; stream: boolean; thoughts: boolean }): Req['body'] => JSON.stringify({
  model: v.model, input: asItems(v, messages, o.thoughts), store: false, include: ['reasoning.encrypted_content'], ...(o.quick ? { reasoning: { effort: 'low' } } : {}), ...(o.stream ? { stream: true } : {}),
  ...(tools.length ? { tools: tools.map(t => ({ type: 'function', ...t.function, strict: false })) } : {}),
})
/** The words in one streamed event, or null when the model has not begun. */
export const said: Parameters<typeof import('./net').post>[4] = e => (e.type === 'response.output_text.delta' ? String(e.delta ?? '') : /^response\.(output_item|content_part|reasoning|function_call)/.test(e.type ?? '') ? '' : null)
/** The answer in the form every other provider gives. */
export function asChoice(v: Provider, all: any[]): any {
  const end = all.findLast(e => e?.output) ?? all.findLast(e => e?.response?.output)?.response, broke = all.find(e => e?.type === 'error') ?? all.findLast(e => e?.response?.error)?.response ?? all.findLast(e => e?.error)
  if (!end?.output || (end.error && !end.output.length)) return { error: broke?.error ?? broke ?? { message: 'no answer' } }
  const items = end.output as any[], calls = items.filter(i => i.type === 'function_call').map(i => ({ id: i.call_id, type: 'function', function: { name: i.name, arguments: i.arguments } }))
  const content = items.filter(i => i.type === 'message').flatMap(i => i.content ?? []).map((c: any) => c.text ?? c.refusal ?? '').join('')
  return { model: end.model, usage: end.usage, choices: [{ message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}), openai: { model: v.model, items: items.map(({ status: _, ...i }) => i) } } }] }
}
