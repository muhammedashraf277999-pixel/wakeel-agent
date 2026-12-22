import { getJson } from './net'
import { ApiError, bytes, errorText, NetworkError, type Platform } from './platform'

// A model that runs on this computer through Ollama, a free program the person installs. Nothing written to it leaves the computer.
const HOST = 'http://127.0.0.1:11434', PRE = 'wakeel-'
export const LOCAL_URL = `${HOST}/v1`
export const onOllama = (url: string) => url.startsWith(`${HOST}/`)
/** Names of online models end in -cloud or :cloud: those are not local, so they are refused. */
export const localTag = /^(?!.*[-:]cloud$)[a-z0-9][a-z0-9._-]{0,60}(:[a-z0-9][a-z0-9._-]{0,40})?$/i
type Job = { model: string; share: number; state: 'busy' | 'done' | 'failed'; error: string | null }

/** Adds up what the lines of a download say. The last line decides. */
export function pullState(lines: string[], sizes = new Map<string, [number, number]>()) {
  let error: string | null = null, ok = false
  for (const l of lines) { let e: any; try { e = JSON.parse(l) } catch { continue } if (e.error) error = String(e.error).slice(0, 300); if (e.status === 'success') ok = true; if (e.digest && e.total) sizes.set(e.digest, [e.completed ?? 0, e.total]) }
  let done = 0, all = 0; for (const [d, t] of sizes.values()) { done += d; all += t }
  return { error, ok, share: all ? done / all : 0 }
}
export function localModels(p: Platform) {
  let job: Job | null = null
  const send = (path: string, body: object, timeout: number, method = 'POST', onText?: (s: string) => void) => p.fetch(HOST + path, { method, headers: { 'content-type': 'application/json' }, body: bytes(JSON.stringify(body)), timeout, max: 60_000_000, onText }, true)
  const name = (tag: string) => PRE + tag.replace(':', '-')
  return {
    async status() {
      if (!p.memory) return { here: false, running: false, memory: 0, ready: [] as { name: string; size: number }[], job: null }
      const list = await getJson(p, `${HOST}/api/tags`, { timeout: 2500 }, true).catch(() => null)
      return { here: true, running: !!list, memory: Math.round(p.memory / 1e9), ready: ((list?.models ?? []) as { name: string; size: number }[]).filter(m => m.name.startsWith(PRE)).map(m => ({ name: m.name.replace(/:latest$/, ''), size: m.size })), job }
    },
    async start(tag: string) {
      if (!p.memory) throw new ApiError(409, 'الموديل المحلي متاح على الكمبيوتر بس')
      if (job?.state === 'busy') { if (job.model === tag) return; throw new ApiError(409, 'في موديل تاني بينزل دلوقتي') }
      const mine: Job = job = { model: tag, share: 0, state: 'busy', error: null }
      void (async () => {
        const sizes = new Map<string, [number, number]>(); let rest = '', end = pullState([], sizes)
        const r = await send('/api/pull', { model: tag }, 6 * 3600_000, 'POST', s => { const l = (rest + s).split('\n'); rest = l.pop()!; const now = pullState(l, sizes); end = { ...now, error: now.error ?? end.error, ok: now.ok || end.ok }; mine.share = now.share })
        const last = pullState([rest], sizes); if (r.status !== 200 || end.error || last.error || !(end.ok || last.ok)) throw new Error(end.error ?? last.error ?? `Ollama رد بخطأ ${r.status}`)
        // Ollama reads only 4096 tokens unless told otherwise, which is less than the tools alone take.
        const c = await send('/api/create', { model: name(tag), from: tag, parameters: { num_ctx: p.memory! > 12e9 ? 16_384 : 10_240 }, stream: false }, 600_000); if (c.status !== 200) throw new Error(`Ollama رد بخطأ ${c.status}`)
        mine.share = 1; mine.state = 'done'
      })().catch(e => { mine.state = 'failed'; mine.error = e instanceof NetworkError ? 'التنزيل اتقطع. دوس تاني وهيكمل من مكانه.' : errorText(e) })
    },
    async remove(model: string) { const r = await send('/api/delete', { model }, 30_000, 'DELETE'); if (r.status !== 200 && r.status !== 404) throw new ApiError(502, `Ollama رد بخطأ ${r.status}`); if (job?.state !== 'busy') job = null },
    name,
  }
}
