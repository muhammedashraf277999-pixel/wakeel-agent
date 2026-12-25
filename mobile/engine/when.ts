import { localText } from './cron'

// The day and time form of a Telegram message. Every button carries the choice so far, so nothing is kept between presses and an old form still works after a restart.
type Button = { text: string; callback_data: string }
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], PAGE = 12
const pack = (d: Date) => localText(d).replace(/\D/g, '')
const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? 'ص' : 'م'}`
const rows = (l: Button[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))
const dayText = (d: Date, now: Date) => { const n = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000); return `${n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}` }
/** What a press means: `d` days from here, `h` hours of this day, `m` minutes of this hour, `c` look before it is sent, `o` sent. */
export const TIME_PRESS = /^tm:([0-9a-f-]{36}):([dhmco])(\d{12})$/
export const readPress = (s: string) => { const d = new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)); return pack(d) === s ? d : null }
export const timeText = (d: Date, now = new Date()) => `${dayText(d, now)} الساعة ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'ص' : 'م'}`
export function timeForm(id: string, view: string, at: Date, now = new Date()): { inline_keyboard: Button[][] } {
  const b = (text: string, v: string, d: Date): Button => ({ text, callback_data: `tm:${id}:${v}${pack(d)}` }), on = (day: number, h = 0, m = 0) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + day, h, m), today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (view === 'h') return { inline_keyboard: [...rows(Array.from({ length: 24 }, (_, h) => h).filter(h => +on(0, h, 55) > +now).map(h => b(hourText(h), 'm', on(0, h))), 4), [b(`‹ ${dayText(at, now)}، غيّر اليوم`, 'd', today)]] }
  if (view === 'm') return { inline_keyboard: [...rows(Array.from({ length: 12 }, (_, i) => i * 5).filter(m => +on(0, at.getHours(), m) > +now).map(m => b(`${at.getHours() % 12 || 12}:${String(m).padStart(2, '0')}`, 'c', on(0, at.getHours(), m))), 4), [b('‹ غيّر الساعة', 'h', on(0))]] }
  if (view === 'c') return { inline_keyboard: [[b(`تأكيد: ${timeText(at, now)} ✅`, 'o', at)], [b('‹ غيّر الميعاد', 'd', today)]] }
  const from = +at < +today ? today : on(0), day = (n: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + n), days = Array.from({ length: PAGE }, (_, i) => day(i)).filter(d => +d > +today || now.getHours() < 23 || now.getMinutes() < 55)
  return { inline_keyboard: [...rows(days.map(d => b(dayText(d, now), 'h', d)), 3), [...(+from > +today ? [b('‹ قبلها', 'd', day(-PAGE))] : []), b('أيام بعدها ›', 'd', day(PAGE))]] }
}
