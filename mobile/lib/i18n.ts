import { useSyncExternalStore } from 'react'
import { getSecret, setSecret } from './secure'

export type Lang = 'ar' | 'en'
let lang: Lang = 'ar'
const subs = new Set<() => void>()
export const t = (ar: string, en: string) => (lang === 'ar' ? ar : en)
export const getLang = () => lang
export const useLang = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, getLang)
export type Theme = 'auto' | 'light' | 'dark'
let theme: Theme = 'auto'
export const useTheme = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => theme)
export async function setTheme(v: Theme) { theme = v; subs.forEach(f => f()); await setSecret('theme', v) }
export async function setLang(l: Lang) { lang = l; subs.forEach(f => f()); await setSecret('lang', l) }
export async function loadLang() {
  const v = await getSecret('theme')
  if (v === 'light' || v === 'dark') { theme = v; subs.forEach(f => f()) }
  if ((await getSecret('lang')) === 'en') { lang = 'en'; subs.forEach(f => f()) } }

export const day = (at: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at))
export const when = (iso: number | null) => iso
  ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : ''
export const statusText = (s: string) => ({
  queued: t('في الانتظار', 'Queued'), running: t('بينفّذ', 'Running'), waiting_approval: t('محتاج موافقتك', 'Needs your OK'),
  scheduled: t('مجدولة', 'Scheduled'), done: t('خلصت', 'Done'), failed: t('فشلت', 'Failed'), cancelled: t('متوقفة', 'Stopped'), waiting_quota: t('هيكمل لوحده بعد شوية', 'Goes on by itself soon'), waiting_phone: t('مستني تفتح الموبايل', 'Waiting for you to unlock'), waiting_network: t('مستني الإنترنت', 'Waiting for internet'),
}[s] ?? s)
export function cronText(cron: string | null) {
  const m = cron?.match(/^(\d+) (\d+) \* \* (\*|\d)$/)
  const hours = cron?.match(/^\d+ \*\/(\d+) \* \* \*$/)?.[1]
  if (hours) return hours === '1' ? t('كل ساعة', 'Every hour') : t(`كل ${hours} ساعات`, `Every ${hours} hours`)
  if (!m) return cron ? t('متكررة', 'Repeats') : ''
  const time = `${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`
  return m[3] === '*' ? t(`كل يوم ${time}`, `Daily at ${time}`) : t(`كل ${dayName(+m[3])} ${time}`, `Every ${dayName(+m[3])} at ${time}`)
}
export const dayName = (d: number) => (lang === 'ar' ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])[d]
/** "8:30" or "٨:٣٠" as [8, 30]. */
export const clock = (s: string): [number, number] | null => { const m = s.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/^([01]?\d|2[0-3]):([0-5]\d)$/); return m ? [+m[1], +m[2]] : null }
