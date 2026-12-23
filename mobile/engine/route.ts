import { chat, chats, type Live, type Message, type Provider, type ToolDef } from './net'
import { onOllama } from './local'
import { NetworkError, type Platform } from './platform'

export type Kind = 'chat' | 'fast' | 'deep' | 'code' | 'see'
/** What the task needs, read from its words so the choice costs no request. */
export function kindOf(prompt: string): Kind {
  if (/\b(code|script|function|bug|regex|sql|python|javascript|typescript|html|css|api)\b|كود|برمج|سكربت|دالة/i.test(prompt)) return 'code'
  if (prompt.length > 500 || /\b(research|analy[sz]e|compare|report|plan|study|strategy)\b|ابحث|بحث|حلل|تحليل|قارن|مقارن|تقرير|خطة|دراسة|استراتيج|[اإ]شرح|فهمني|رشح|[اإ]قترح|[اأ]حسن|[اأ]فضل|الفرق|بالتفصيل|معلومات عن|\b(explain|recommend|best|difference)\b/i.test(prompt)) return 'deep'
  return 'fast'
}
const sees = /gemini|gpt-4o|gpt-4\.1|gpt-[5-9]|claude|llava|vision|-vl|pixtral|gemma-[3-9]|llama-4|scout|maverick|mistral-(small|medium)|omni|command-a-(plus|vision)|aya-vision/i
const big = /\bpro\b|large|opus|sonnet|argon|ultra|super|\d{3}b|70b|deepseek|reason|thinking|glm-|kimi|gpt-[5-9]|grok|command-a/i, light = /lite|(?<!ge)mini(?!max|stral)|small|haiku|lightning/i, tiny = /r7b|nano|tiny|instant|\b[1-9](\.\d)?b\b/i, flash = /flash|turbo/i, coder = /code|coder|codestral|devstral/i
/** Names are the only thing every provider tells us about a model. Small ones lose their way in a task with tools, so they come last. */
export function fit(model: string, kind: Kind) {
  if (model.startsWith('wakeel-')) return kind === 'see' ? 0 : 0.6 // on this computer: free but weak, so it waits for the others to run out
  if (model === 'auto' || model === 'openrouter/free') return 3 // these choose by themselves
  if (kind === 'see') return sees.test(model) ? (tiny.test(model) || light.test(model) ? 3 : 4) : 0
  if (/preview|exp\b|beta/i.test(model)) return 0.5
  if (tiny.test(model)) return 1
  if (/(^|\/)gpt-[\d.]+-pro/.test(model)) return 0.4 // not offered where tools and chats are asked for
  if (/astra/i.test(model)) return kind === 'deep' || kind === 'code' ? 3.7 : 1.5 // the dearest one
  if (/luna/i.test(model)) return kind === 'chat' || kind === 'fast' ? 3.6 : 2.6
  if (coder.test(model)) return kind === 'code' ? 4 : 1.5
  // Talk wants a quick answer: any able model will do, except those that think for long.
  if (kind === 'chat') return /\bpro\b|opus|ultra|reason|thinking|-r1/i.test(model) ? 2.5 : 4
  if (light.test(model)) return 2
  if (flash.test(model)) return kind === 'fast' ? 4 : 3.2
  return big.test(model) ? (kind === 'fast' ? 3.5 : kind === 'deep' ? 4 : 3.8) : 2.8
}
/** The newer of two of one family first. */
const age = (m: string) => (m === 'gemini-flash-latest' || m.startsWith('command-a-plus') ? 99 : Number(m.match(/(?:^|\/)(?:gemini-|gpt-|glm-|qwen-?|llama-)(\d+(\.\d+)?)/)?.[1]) || 0)
/** Providers that charge for every request. Whether an account has free use is not known, so these come after equals that do not, and as soon as those run out. */
const PAID = /\/\/(api\.(openai|anthropic|deepseek|fireworks|deepinfra|together|x|moonshot)\.|dashscope)/, SMALL = /groq\.com|cerebras\.ai/
export const best = (names: string[], kind: Kind) => names.filter(chats).sort((a, b) => fit(b, kind) - fit(a, kind) || age(b) - age(a))
/** Free plans take only so much text in one request. Old tool output is cut first, then the tools that most tasks can do without. */
const tooBig = (e: unknown) => { const { code, why = '' } = e as { code?: number; why?: string }; return code === 413 || ((code === 400 || code === 429) && /too large|context.?(length|window)|maximum context|reduce the length|too many tokens|input token count/i.test(why)) }
const NEEDED = new Set(['web_search', 'read_web', 'read_page', 'watch_video', 'calculate', 'read_file', 'search_files', 'analyze_table', 'translate_file', 'plan_day', 'write_file', 'make_document', 'add_event', 'schedule_task', 'ask_user', 'ask_team', 'more_tools', 'set_lessons', 'make_quiz', 'daily_follow', 'check_facts', 'make_cards', 'deep_research', 'make_flow'])
export const shrink = (messages: Message[], max: number): Message[] => {
  const now = messages.findLastIndex(m => m.role === 'user') // what came before it is earlier talk
  return messages.map((m, i) => (typeof m.content !== 'string' || m.content.length <= max || m.role === 'system' ? m
    : m.role === 'tool' ? { ...m, content: `${m.content.slice(0, max)}\n…(الباقي اتقص علشان حد المزود)\n</tool_output>` } : i < now ? { ...m, content: `${m.content.slice(0, max)} …` } : m))
}
/** Every key is used up for now. `wait` says for how long. */
export class QuotaError extends Error { constructor(public wait: number) { super('كل الحصص المجانية خلصت مؤقتاً') } }
export type Source = Provider & { id: string; models: string[]; auto: boolean }
/** Whether any key has a model that sees pictures. One that the person fixed is taken at their word. */
export const canSee = (all: Source[]) => all.some(s => !s.auto || [...s.models, s.model].some(m => fit(m, 'see') > 0))
type Pick = { v: Provider; key: string; fit: number; fixed: boolean }
/** `until: null` means the key itself was refused, and stays off until the person saves it again or resets it. */
type Rest = { until: number | null; times: number; why: number }
type State = { rest: Record<string, Rest>; use: Record<string, { day: string; calls: number; tokens: number; model: string; at: number; quota?: { limit: number; left: number } }>; /** How many requests a key gave in a day before it ran out. */ most: Record<string, number>; /** Milliseconds each model takes to begin answering. */ speed: Record<string, number>; /** Shares of the person's own quality test, by kind of work. */ good: Record<string, Partial<Record<Kind, number>>> }

/** Spreads the work over all keys: the best model for the job first, then whichever rested longest. */
export function createRouter(p: Platform, pause?: number) {
  let state: State = { rest: {}, use: {}, most: {}, speed: {}, good: {} }, turn = 0
  const used = new Map<string, number>(), today = () => new Date().toDateString()
  /** Keys arrive on a phone by syncing too, but the model itself stays on the computer. */
  const here = (s: Source) => !!p.memory || !onOllama(s.base_url)
  /** What a model really did on this key moves it up or down, but never above one made for far bigger work. */
  const measured = (key: string, kind: Kind) => { const n = state.good[key]?.[kind]; return n === undefined ? 0 : (n - 0.7) * 2 }
  const picks = (all: Source[], kind: Kind): Pick[] => all.filter(here).flatMap(s => {
    const names = s.auto ? [...new Set([...best(s.models.filter(m => !s.base_url.includes('//openrouter.ai') || /:free$|^openrouter\/free$/.test(m)), kind).slice(0, 4), s.model])] : [s.model]
    return names.map(model => ({ v: { ...s, model }, key: `${s.id}|${model}`, fit: fit(model, kind) + measured(`${s.id}|${model}`, kind), fixed: !s.auto }))
  })
  /** Before the first try, the hosts known for speed go first. */
  const speed = (x: Pick) => state.speed[x.key] ?? (/groq\.com|cerebras\.ai/.test(x.v.base_url) ? 500 : 1500)
  const resting = (k: string, now: number) => { const r = state.rest[k]; return !!r && (r.until === null || r.until > now) }
  return {
    async chat(all: Source[], kind: Kind, first: string | null, messages: Message[], tools: ToolDef[], show?: Live['show']) {
      const now = Date.now(), dead = (x: Pick) => state.rest[x.key.split('|')[0]]?.until === null
      // Groq's free share is about 8,000 tokens a minute: a long request would only be cut there, so others get it first.
      const long = JSON.stringify(messages).length + JSON.stringify(tools).length > 22_000, rank = (x: Pick) => x.fit - (x.fixed ? 0 : (PAID.test(x.v.base_url) ? 1 : 0) + (long && SMALL.test(x.v.base_url) ? 1.5 : 0)), stay = (x: Pick) => Number(x.key === first && !(long && !x.fixed && SMALL.test(x.v.base_url))), cost = (x: Pick) => Number(!x.fixed && PAID.test(x.v.base_url))
      let list = picks(all, kind).sort((a, b) => stay(b) - stay(a) || (kind === 'chat' ? Number(b.fit >= 3) - Number(a.fit >= 3) || cost(a) - cost(b) || speed(a) - speed(b) : 0) || rank(b) - rank(a) || (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0))
      if (kind === 'see') { list = list.filter(x => x.fit > 0 || x.fixed); if (!list.length) throw new Error('محتاج نموذج بيشوف الصور. أضف مفتاح Gemini مجاني من الإعدادات') }
      list = list.filter(x => !dead(x))
      if (!list.length) throw new Error('كل المفاتيح مرفوضة من مواقعها. راجعها من الإعدادات')
      const ready = list.filter(x => !resting(x.key, now))
      let quota = ready.length < list.length, last: unknown
      const bad = new Set<string>()
      for (const [n, x] of ready.entries()) {
        const id = x.key.split('|')[0]
        if (bad.has(id)) continue
        // In a chat somebody is waiting: a silent model gives its turn to the next one, and only the last may take its time.
        const patience = kind === 'chat' ? 5000 : 25_000, live: Live | undefined = show && { show, quick: kind === 'chat', ...(ready.slice(n + 1).some(y => !bad.has(y.key.split('|')[0])) ? { patience } : {}) }
        try {
          let r: Awaited<ReturnType<typeof chat>> | undefined
          // A model on this computer cuts what is too long without saying so, so it gets a short request from the start.
          for (const max of onOllama(x.v.base_url) ? [4000, 1500, 250] : [Infinity, 5000, 2000, 700, 250]) try { r = await chat(p, [x.v], shrink(messages, max), max < 5000 ? tools.filter(z => NEEDED.has(z.function.name)) : tools, pause, live); break } catch (e) { if (!tooBig(e) || max === 250) throw e }
          if (!r) continue
          delete state.rest[x.key]; used.set(x.key, ++turn)
          if (live?.first !== undefined) state.speed[x.key] = Math.round(((state.speed[x.key] ?? live.first) + live.first) / 2)
          const u = state.use[id]
          state.use[id] = { day: today(), calls: (u?.day === today() ? u.calls : 0) + 1, tokens: (u?.day === today() ? u.tokens : 0) + r.tokens, model: x.v.model, at: Date.now(), ...(r.quota ? { quota: r.quota } : {}) }
          return { ...r, key: x.key }
        } catch (e) {
          if (e instanceof NetworkError) { bad.add(id); continue }
          last = last && (e as { code?: number }).code === 404 ? last : e // a missing model says less than what came before it
          const { code = 0, after } = e as { code?: number; after?: number }, times = (state.rest[x.key]?.times ?? 0) + 1
          if (code === 504) state.speed[x.key] = Math.max(state.speed[x.key] ?? 0, patience)
          // Spent quotas and broken servers rest for a while; a server that keeps failing rests longer each time.
          if (code === 429 || code === 402 || code >= 500) { quota = true; state.rest[x.key] = { times, why: code, until: Date.now() + (after ?? Math.min(60_000 * 3 ** (times - 1), 3600_000)) } }
          if (code === 429 && (after ?? 0) >= 3600_000 && state.use[id]?.day === today()) state.most[id] = state.use[id].calls // the day's share is used up, so its size is known now
          if (code === 403) { bad.add(id); state.rest[x.key] = { times, why: code, until: Date.now() + 3600_000 } }
          if (code === 401) { bad.add(id); state.rest[id] = { times, why: code, until: null } }
        }
      }
      if (quota) throw new QuotaError(Math.max(1000, Math.min(...list.flatMap(x => { const u = state.rest[x.key]?.until; return u && u > Date.now() ? [u - Date.now()] : [] }), 60_000)))
      throw last ?? new NetworkError('لا يوجد اتصال')
    },
    /** Marks of the quality test. */
    learn: (key: string, marks: Partial<Record<Kind, number>>) => { state.good[key] = marks },
    forget: (id: string) => { for (const k of Object.keys(state.rest)) if (k === id || k.startsWith(`${id}|`)) delete state.rest[k] },
    load: (s: string | null) => { state = { rest: {}, use: {}, most: {}, speed: {}, good: {}, ...(s ? JSON.parse(s) : {}) }; used.clear() },
    dump: () => JSON.stringify(state),
    /** What the screen shows about one key. Never the key itself. */
    status: (s: Source) => {
      const now = Date.now(), refused = state.rest[s.id]?.until === null, u = state.use[s.id], names = picks([s], 'fast').map(x => x.key), off = names.filter(k => resting(k, now))
      const fresh = u?.day === today() ? u : undefined, limit = fresh?.quota?.limit ?? state.most[s.id] ?? (s.base_url.includes('//openrouter.ai') ? 50 : null)
      return { limit, share: !limit ? null : Math.min(1, fresh?.quota ? 1 - fresh.quota.left / limit : (fresh?.calls ?? 0) / limit), refused, resting: off.length && off.length === names.length ? Math.min(...off.map(k => state.rest[k].until ?? Infinity)) : null, why: off.length ? state.rest[off[0]].why : null, model: u?.model ?? null, at: u?.at ?? null, calls: u?.day === today() ? u.calls : 0, tokens: u?.day === today() ? u.tokens : 0 }
    },
  }
}
