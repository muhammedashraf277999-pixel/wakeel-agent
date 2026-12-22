import { localText } from './cron'
import { getJsonless } from './net'
import type { Platform } from './platform'

export type Entry = { title: string; at: number; end: number; allDay: boolean; place: string }
const DAY = 86_400_000, DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
// shortcut: a time with a zone name is read as this device's time, support zones when someone keeps a calendar in another country.
const stamp = (v: string) => { const m = v.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?/); if (!m) return NaN; const a = [+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)] as const; return m[7] ? Date.UTC(...a) : +new Date(...a) }
/** Events of an iCal file between two moments, repeats included. */
export function readIcal(ics: string, from: number, to: number): Entry[] {
  const out: Entry[] = [], lines = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), moved = new Set<string>()
  type E = Record<string, string> & { ex: string }
  const list: E[] = []
  let e: E | null = null
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') e = { ex: '' } as E
    else if (l === 'END:VEVENT') { if (e) list.push(e); e = null } else if (e) { const i = l.indexOf(':'), k = l.slice(0, i).split(';')[0]; if (k === 'EXDATE') e.ex += `,${l.slice(i + 1)}`; else if (!(k in e)) e[k] = l.slice(i + 1) }
  }
  for (const x of list) if (x['RECURRENCE-ID']) moved.add(`${x.UID}|${stamp(x['RECURRENCE-ID'])}`)
  const clean = (s = '') => s.replace(/\\n/gi, ' ').replace(/\\(.)/g, '$1')
  for (const x of list) {
    const start = stamp(x.DTSTART ?? ''), allDay = /^\d{8}$/.test(x.DTSTART ?? ''), long = Math.max(0, (stamp(x.DTEND ?? '') || start + (allDay ? DAY : 0)) - start)
    if (Number.isNaN(start) || x.STATUS === 'CANCELLED') continue
    const add = (at: number) => { if (at + long >= from && at < to && out.length < 500) out.push({ title: clean(x.SUMMARY) || '(من غير عنوان)', at, end: at + long, allDay, place: clean(x.LOCATION) }) }
    if (!x.RRULE) { add(start); continue }
    const r = Object.fromEntries(x.RRULE.split(';').map(s => s.split('='))) as Record<string, string>, every = Math.max(1, +(r.INTERVAL ?? 1)), until = r.UNTIL ? stamp(r.UNTIL) + (r.UNTIL.length === 8 ? DAY - 1 : 0) : Infinity, count = +(r.COUNT ?? Infinity)
    const skip = new Set(x.ex.split(',').map(stamp)), s = new Date(start), week = new Date(s.getFullYear(), s.getMonth(), s.getDate() - s.getDay()), by = (r.BYDAY ?? '').split(',').filter(Boolean)
    const fits = (d: Date) => {
      const days = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +new Date(s.getFullYear(), s.getMonth(), s.getDate())) / DAY), months = (d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth()
      const day = by.some(b => { const n = +b.slice(0, -2), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return b.slice(-2) === DAYS[d.getDay()] && (!n || (n > 0 ? Math.ceil(d.getDate() / 7) === n : Math.ceil((last - d.getDate() + 1) / 7) === -n)) })
      if (r.FREQ === 'DAILY') return days % every === 0 && (!by.length || day)
      if (r.FREQ === 'WEEKLY') return Math.floor(Math.round((+d - +week) / DAY) / 7) % every === 0 && (by.length ? day : d.getDay() === s.getDay())
      if (r.FREQ === 'MONTHLY') return months % every === 0 && (by.length ? day : r.BYMONTHDAY ? r.BYMONTHDAY.split(',').includes(String(d.getDate())) : d.getDate() === s.getDate())
      return r.FREQ === 'YEARLY' && months % (12 * every) === 0 && d.getDate() === s.getDate()
    }
    for (let i = 0, n = 0; i < 366 * 30 && n < count; i++) {
      const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i, s.getHours(), s.getMinutes())
      if (+d >= to || +d > until) break
      if (!fits(d)) continue
      n++
      if (!skip.has(+d) && !moved.has(`${x.UID}|${+d}`)) add(+d)
    }
  }
  return out.sort((a, b) => a.at - b.at)
}
export const isIcal = (u: string) => /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s?#]+\.ics$/.test(u)
/** The phone's own calendar when it may be read, otherwise the private Google Calendar link. */
export async function calendarBetween(p: Platform, link: string | null, from: number, to: number): Promise<Entry[] | null> {
  if (p.calendar?.ready()) return p.calendar.read(from, to)
  return link ? readIcal(await getJsonless(p, link), from, to) : null
}
export const entryText = (e: Entry) => `${e.allDay ? localText(new Date(e.at)).slice(0, 10) + ' طول اليوم' : localText(new Date(e.at))} ${e.title}${e.place ? ` (${e.place})` : ''}`
