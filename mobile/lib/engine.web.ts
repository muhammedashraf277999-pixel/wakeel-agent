import { ApiError } from '../engine/platform'
// On a computer the engine runs in the app's main process, out of reach of anything shown on screen.
type Reply = { value: unknown } | { error: string; status: number }
declare global { interface Window { wakeel: { call(method: string, path: string, body?: unknown): Promise<Reply> } } }
export const engine = {
  async call(method: string, path: string, body?: unknown): Promise<any> {
    const r = await window.wakeel.call(method, path, body)
    if ('error' in r) throw new ApiError(r.status, r.error)
    return r.value
  },
}
