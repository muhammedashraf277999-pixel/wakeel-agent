import { chat, type Message, type Provider, type ToolDef } from './net'
import { NetworkError, type Platform } from './platform'

export type Kind = 'fast' | 'deep' | 'code' | 'see'
/** What the task needs, read from its words so the choice costs no request. */
export function kindOf(prompt: string): Kind {
  if (/\b(code|script|function|bug|regex|sql|python|javascript|typescript|html|css|api)\b|كود|برمج|سكربت|دالة/i.test(prompt)) return 'code'
  if (prompt.length > 500 || /\b(research|analy[sz]e|compare|report|plan|study|strategy)\b|ابحث|بحث|حلل|تحليل|قارن|مقارن|تقرير|خطة|دراسة|استراتيج/i.test(prompt)) return 'deep'
  return 'fast'
}
const sees = /gemini|gpt-4o|gpt-4\.1|gpt-5|claude|llava|vision|-vl|pixtral|gemma-[3-9]|llama-4|scout|maverick|mistral-(small|medium)|omni/i
const big = /\bpro\b|large|opus|120b|235b|405b|70b|deepseek|reason|thinking|glm-|kimi/i, small = /lite|mini|small|nano|instant|\b[1-9]b\b|haiku/i, coder = /code|coder|codestral|devstral/i
/** Names are the only thing every provider tells us about a model. */
export function fit(model: string, kind: Kind) {
  if (model === 'auto') return 3 // FreeLLMAPI chooses by itself
  if (kind === 'see') return sees.test(model) ? (small.test(model) ? 3 : 4) : 0
  if (/preview|exp\b|beta/i.test(model)) return 0
  if (kind === 'code') return coder.test(model) ? 4 : big.test(model) ? 3 : small.test(model) ? 1 : 2
  if (coder.test(model)) return 0
  if (kind === 'deep') return big.test(model) ? 4 : small.test(model) ? 1 : 3
  return small.test(model) || /flash|turbo/i.test(model) ? 4 : big.test(model) ? 1 : 3
}
/** Every key is used up for now. `wait` says for how long. */
export class QuotaError extends Error { constructor(public wait: number) { super('كل الحصص المجانية خلصت مؤقتاً') } }
export type Source = Provider & { id: string; models: string[]; auto: boolean }
type Pick = { v: Provider; key: string; fit: number; fixed: boolean }
/** `until: null` means the key itself was refused, and stays off until the person saves it again or resets it. */
type Rest = { until: number | null; times: number; why: number }
type State = { rest: Record<string, Rest>; use: Record<string, { day: string; calls: number; tokens: number; model: string; at: number }> }

/** Spreads the work over all keys: the best model for the job first, then whichever rested longest. */
export function createRouter(p: Platform, pause?: number) {
  let state: State = { rest: {}, use: {} }, turn = 0
  const used = new Map<string, number>(), today = () => new Date().toDateString()
  const picks = (all: Source[], kind: Kind): Pick[] => all.flatMap(s => {
    const names = s.auto ? [...new Set([...[...s.models].sort((a, b) => fit(b, kind) - fit(a, kind)).slice(0, 4), s.model])] : [s.model]
    return names.map(model => ({ v: { ...s, model }, key: `${s.id}|${model}`, fit: fit(model, kind), fixed: !s.auto }))
  })
  const resting = (k: string, now: number) => { const r = state.rest[k]; return !!r && (r.until === null || r.until > now) }
  return {
    async chat(all: Source[], kind: Kind, first: string | null, messages: Message[], tools: ToolDef[]) {
      const now = Date.now(), dead = (x: Pick) => state.rest[x.key.split('|')[0]]?.until === null
      let list = picks(all, kind).sort((a, b) => Number(b.key === first) - Number(a.key === first) || b.fit - a.fit || (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0))
      if (kind === 'see') { list = list.filter(x => x.fit > 0 || x.fixed); if (!list.length) throw new Error('محتاج نموذج بيشوف الصور. أضف مفتاح Gemini مجاني من الإعدادات') }
      list = list.filter(x => !dead(x))
      if (!list.length) throw new Error('كل المفاتيح مرفوضة من مواقعها. راجعها من الإعدادات')
      const ready = list.filter(x => !resting(x.key, now))
      let quota = ready.length < list.length, last: unknown
      const bad = new Set<string>()
      for (const x of ready) {
        const id = x.key.split('|')[0]
        if (bad.has(id)) continue
        try {
          const r = await chat(p, [x.v], messages, tools, pause)
          delete state.rest[x.key]; used.set(x.key, ++turn)
          const u = state.use[id]
          state.use[id] = { day: today(), calls: (u?.day === today() ? u.calls : 0) + 1, tokens: (u?.day === today() ? u.tokens : 0) + r.tokens, model: x.v.model, at: Date.now() }
          return { ...r, key: x.key }
        } catch (e) {
          if (e instanceof NetworkError) { bad.add(id); continue }
          last = e
          const { code = 0, after } = e as { code?: number; after?: number }, times = (state.rest[x.key]?.times ?? 0) + 1
          // Spent quotas and broken servers rest for a while; a server that keeps failing rests longer each time.
          if (code === 429 || code === 402 || code >= 500) { quota = true; state.rest[x.key] = { times, why: code, until: Date.now() + (after ?? Math.min(60_000 * 3 ** (times - 1), 3600_000)) } }
          if (code === 403) { bad.add(id); state.rest[x.key] = { times, why: code, until: Date.now() + 3600_000 } }
          if (code === 401) { bad.add(id); state.rest[id] = { times, why: code, until: null } }
        }
      }
      if (quota) throw new QuotaError(Math.max(1000, Math.min(...list.flatMap(x => { const u = state.rest[x.key]?.until; return u && u > Date.now() ? [u - Date.now()] : [] }), 60_000)))
      throw last ?? new NetworkError('لا يوجد اتصال')
    },
    forget: (id: string) => { for (const k of Object.keys(state.rest)) if (k === id || k.startsWith(`${id}|`)) delete state.rest[k] },
    load: (s: string | null) => { state = s ? JSON.parse(s) : { rest: {}, use: {} }; used.clear() },
    dump: () => JSON.stringify(state),
    /** What the screen shows about one key. Never the key itself. */
    status: (s: Source) => {
      const now = Date.now(), refused = state.rest[s.id]?.until === null, u = state.use[s.id], names = picks([s], 'fast').map(x => x.key), off = names.filter(k => resting(k, now))
      return { refused, resting: off.length && off.length === names.length ? Math.min(...off.map(k => state.rest[k].until ?? Infinity)) : null, why: off.length ? state.rest[off[0]].why : null, model: u?.model ?? null, at: u?.at ?? null, calls: u?.day === today() ? u.calls : 0, tokens: u?.day === today() ? u.tokens : 0 }
    },
  }
}
