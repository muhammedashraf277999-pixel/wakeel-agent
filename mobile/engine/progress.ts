/** How far a running task is, from what it really finished. Kept in memory only. */
type Stage = { from: number; at: number; /** Parts already kept from an earlier try, which say nothing about the pace. */ kept: number; done: number; total: number; whole: boolean }
export type Work = { from: number; label: string; steps: number; /** Seconds such work took before, or null. */ usual: number | null; stage?: Stage; top: number }
export type Seen = { label: string; steps: number; /** 0 to 1, or null when nothing can be measured. */ share: number | null; /** Seconds left as an estimate, or null when unknown. */ left: number | null }
export const newWork = (usual: number | null, now = Date.now()): Work => ({ from: now, label: 'بيفهم الطلب', steps: 0, usual, top: 0 })
/** `whole` means that these parts are the entire task, not one step of it. */
export function tick(w: Work, label: string, done: number, total: number, o: { whole?: boolean; kept?: boolean } = {}, now = Date.now()) {
  w.label = label
  if (!w.stage || w.stage.whole !== !!o.whole) w.stage = { from: now, at: now, kept: done, done, total, whole: !!o.whole }
  const s = w.stage; if (o.kept) s.kept += Math.max(0, done - s.done)
  s.done = done; s.total = total; s.at = now
}
export function estimate(w: Work, now = Date.now()): Seen {
  const s = w.stage, spent = (now - w.from) / 1000; let share: number | null = null, left: number | null = null
  if (s?.whole) {
    const live = s.done - s.kept; share = s.done / s.total
    if (live > 0) left = (s.at - s.from) / 1000 / live * (s.total - s.done) - (now - s.at) / 1000
  } else if (w.usual) { left = w.usual - spent; share = Math.min(0.95, spent / w.usual) }
  else if (s) return { label: w.label, steps: w.steps, share: s.total ? s.done / s.total : null, left: null } // the bar of this step alone
  if (share !== null) share = w.top = Math.max(w.top, Math.min(share, 0.99))
  return { label: w.label, steps: w.steps, share, left: left !== null && left > 0 ? Math.ceil(left) : null }
}
export const middle = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : null)
export type Paces = Record<string, number[]>
/** Three runs are the least that say what is usual. */
export const usualOf = (p: Paces, key: string) => ((p[key]?.length ?? 0) >= 3 ? middle(p[key]) : null)
export const addPace = (p: Paces, keys: string[], seconds: number): Paces => ({ ...p, ...Object.fromEntries([...new Set(keys)].map(k => [k, [...(p[k] ?? []), Math.max(1, Math.round(seconds))].slice(-9)])) })
