import { t } from '../lib/i18n'

/** Requests of a run, by who answered. */
export type Used = Record<string, { calls: number; tokens: number }>
export const total = (u: Used) => Object.values(u).reduce((a, x) => ({ calls: a.calls + x.calls, tokens: a.tokens + x.tokens }), { calls: 0, tokens: 0 })
export const add = (l: Used[]): Used => { const out: Used = {}; for (const u of l) for (const [k, x] of Object.entries(u)) out[k] = { calls: (out[k]?.calls ?? 0) + x.calls, tokens: (out[k]?.tokens ?? 0) + x.tokens }; return out }
export const useText = (u: Used) => { const { calls } = total(u); return t(`${calls} ${calls > 2 && calls < 11 ? 'طلبات' : 'طلب'}`, `${calls} request${calls === 1 ? '' : 's'}`) }
