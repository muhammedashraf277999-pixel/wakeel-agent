import { CronExpressionParser } from 'cron-parser'
import { DateTime } from 'luxon'

const MIN_GAP = 15 * 60_000
export const validZone = (z: string) => DateTime.local().setZone(z).isValid

export function nextRun(cron: string, tz: string, from = new Date()) {
  return CronExpressionParser.parse(cron, { tz, currentDate: from }).next().toDate()
}
/** Returns an error message, or null when the expression is fine. */
export function cronError(cron: string, tz: string) {
  if (cron.trim().split(/\s+/).length !== 5) return 'الموعد المتكرر غير صالح'
  try {
    const it = CronExpressionParser.parse(cron, { tz })
    let prev = it.next().getTime()
    for (let i = 0; i < 50; i++) {
      const t = it.next().getTime()
      if (t - prev < MIN_GAP) return 'أقل فاصل بين مرتين هو 15 دقيقة'
      prev = t
    }
    return null
  } catch { return 'الموعد المتكرر غير صالح' }
}
export function localToDate(local: string, tz: string) {
  const d = DateTime.fromISO(local, { zone: tz })
  return d.isValid ? d.toJSDate() : null
}
export const nowText = (tz: string) => DateTime.now().setZone(tz).setLocale('ar-EG').toFormat("cccc yyyy-MM-dd HH:mm") + ` (${tz})`
