import { chat, type Message, type Provider, type ToolDef } from './net'
import { NetworkError, type Platform } from './platform'

export type Kind = 'fast' | 'deep' | 'code'
/** What the task needs, read from its words so the choice costs no request. */
export function kindOf(prompt: string): Kind {
  if (/\b(code|script|function|bug|regex|sql|python|javascript|typescript|html|css|api)\b|كود|برمج|سكربت|دالة/i.test(prompt)) return 'code'
  if (prompt.length > 500 || /\b(research|analy[sz]e|compare|report|plan|study|strategy)\b|ابحث|بحث|حلل|تحليل|قارن|مقارن|تقرير|خطة|دراسة|استراتيج/i.test(prompt)) return 'deep'
  return 'fast'
}
const big = /\bpro\b|large|opus|120b|235b|405b|70b|deepseek|reason|thinking|glm-|kimi/i, small = /lite|mini|small|nano|instant|\b[1-9]b\b|haiku/i, coder = /code|coder|codestral|devstral/i
/** Names are the only thing every provider tells us about a model. */
export function fit(model: string, kind: Kind) {
  if (model === 'auto') return 3 // FreeLLMAPI chooses by itself
  if (/preview|exp\b|beta/i.test(model)) return 0
  if (kind === 'code') return coder.test(model) ? 4 : big.test(model) ? 3 : small.test(model) ? 1 : 2
  if (coder.test(model)) return 0
  if (kind === 'deep') return big.test(model) ? 4 : small.test(model) ? 1 : 3
  return small.test(model) || /flash|turbo/i.test(model) ? 4 : big.test(model) ? 1 : 3
}
/** Every key is used up for now. `wait` says for how long. */
export class QuotaError extends Error { constructor(public wait: number) { super('كل الحصص المجانية خلصت مؤقتاً') } }
export type Source = Provider & { id: string; models: string[]; auto: boolean }
type Pick = { v: Provider; key: string; fit: number }

/** Spreads the work over all keys: the best model for the job first, then whichever rested longest. */
export function createRouter(p: Platform, pause?: number) {
  const rest = new Map<string, { until: number; times: number }>(), used = new Map<string, number>()
  let turn = 0
  const picks = (all: Source[], kind: Kind): Pick[] => all.flatMap(s => {
    const names = s.auto ? [...new Set([...[...s.models].sort((a, b) => fit(b, kind) - fit(a, kind)).slice(0, 4), s.model])] : [s.model]
    return names.map(model => ({ v: { ...s, model }, key: `${s.id}|${model}`, fit: fit(model, kind) }))
  })
  return {
    async chat(all: Source[], kind: Kind, first: string | null, messages: Message[], tools: ToolDef[]) {
      const now = Date.now(), list = picks(all, kind).sort((a, b) => Number(b.key === first) - Number(a.key === first) || b.fit - a.fit || (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0))
      const ready = list.filter(x => (rest.get(x.key)?.until ?? 0) <= now)
      let quota = ready.length < list.length, network = 0, last: unknown
      const bad = new Set<string>()
      for (const x of ready) {
        const id = x.key.split('|')[0]
        if (bad.has(id)) continue
        try {
          const r = await chat(p, [x.v], messages, tools, pause)
          rest.delete(x.key); used.set(x.key, ++turn)
          return { ...r, key: x.key }
        } catch (e) {
          if (e instanceof NetworkError) { network++; bad.add(id); continue }
          last = e
          const { code, after } = e as { code?: number; after?: number }, times = (rest.get(x.key)?.times ?? 0) + 1
          if (code === 429 || code === 402) { quota = true; rest.set(x.key, { times, until: Date.now() + (after ?? Math.min(60_000 * 3 ** (times - 1), 3600_000)) }) }
          if (code === 401 || code === 403) bad.add(id) // the key itself, not the model
        }
      }
      if (quota) throw new QuotaError(Math.max(1000, Math.min(...list.flatMap(x => { const u = rest.get(x.key)?.until; return u && u > Date.now() ? [u - Date.now()] : [] }), 60_000)))
      throw last ?? new NetworkError('لا يوجد اتصال')
    },
    forget: (id: string) => { for (const k of rest.keys()) if (k.startsWith(`${id}|`)) rest.delete(k) },
  }
}
