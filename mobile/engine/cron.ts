const RANGE = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]] as const
function field(src: string, [lo, hi]: readonly [number, number]) {
  const out = new Set<number>()
  for (const part of src.split(',')) {
    const m = part.match(/^(?:\*|(\d{1,2})(?:-(\d{1,2}))?)(?:\/(\d{1,2}))?$/)
    if (!m) throw new Error('cron')
    const a = m[1] === undefined ? lo : +m[1], b = m[2] !== undefined ? +m[2] : m[1] === undefined || m[3] ? hi : a, step = m[3] ? +m[3] : 1
    if (a < lo || b > hi || a > b || !step) throw new Error('cron')
    for (let i = a; i <= b; i += step) out.add(i)
  }
  return out
}
/** Next time after `from`, in the device's own timezone. */
export function nextRun(cron: string, from = new Date()): Date {
  const f = cron.trim().split(/\s+/)
  if (f.length !== 5) throw new Error('cron')
  const [min, hour, dom, mon, dow] = f.map((x, i) => field(x, RANGE[i]))
  if (dow.has(7)) dow.add(0)
  const anyDom = f[2] === '*', anyDow = f[4] === '*'
  for (let d = 0; d < 1500; d++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + d)
    if (!mon.has(day.getMonth() + 1)) continue
    const inDom = dom.has(day.getDate()), inDow = dow.has(day.getDay())
    if (!(anyDom ? inDow : anyDow ? inDom : inDom || inDow)) continue
    for (const h of [...hour].sort((a, b) => a - b)) for (const m of [...min].sort((a, b) => a - b)) {
      const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
      if (t > from) return t
    }
  }
  throw new Error('cron')
}
export function cronError(cron: string) {
  try {
    let t = nextRun(cron)
    for (let i = 0; i < 50; i++) { const n = nextRun(cron, t); if (+n - +t < 15 * 60_000) return 'أقل فاصل بين مرتين هو 15 دقيقة'; t = n }
    return null
  } catch { return 'الموعد المتكرر غير صالح' }
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const localText = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
export const nowText = (d = new Date()) => `${['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()]} ${localText(d)}`
