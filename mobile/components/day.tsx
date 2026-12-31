import { View } from 'react-native'
import { clock, dayName, t } from '../lib/i18n'
import { dateText, isDate } from '../lib/dates'
import { DateField, TimeField } from './time'
import { Chips, Field, T } from './ui'

/** A day and an hour. `day` counts from today, and 'date' means the one written in `date`. */
export type Moment = { day: number | 'date'; date: string; time: string }
const two = (n: number) => String(n).padStart(2, '0')
export const dayText = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
export const momentOf = (at: number): Moment => { const d = new Date(at); return { day: 'date', date: dayText(at), time: `${two(d.getHours())}:${two(d.getMinutes())}` } }
export const inDays = (day: number, time = '10:00'): Moment => ({ day, date: '', time })
/** Throws with what to fix when the day or the hour cannot be read. */
export function timeOf(m: Moment) {
  const hm = clock(m.time), d = new Date(), date = isDate(m.date) ? dateText(m.date).match(/^(\d{4})-(\d\d)-(\d\d)$/) : null
  if (!hm) throw new Error(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
  if (m.day !== 'date') d.setDate(d.getDate() + m.day)
  else {
    if (date) d.setFullYear(+date[1], +date[2] - 1, +date[3])
    if (!date || d.getDate() !== +date[3] || d.getMonth() !== +date[2] - 1) throw new Error(t('اختار التاريخ', 'Choose the date'))
  }
  return d.setHours(hm[0], hm[1], 0, 0)
}
/** `days` are the short ways: 0 is today. Without `hour` only the day matters. */
export function When({ label, value, onChange, days, hour }: { label: string; value: Moment; onChange: (v: Moment) => void; days: number[]; hour?: boolean }) {
  const name = (n: number) => n === 0 ? t('النهارده', 'Today') : n === 1 ? t('بكرة', 'Tomorrow') : n < 7 ? dayName((new Date().getDay() + n) % 7) : n % 7 ? t(`بعد ${n} يوم`, `In ${n} days`) : n === 7 ? t('بعد أسبوع', 'In a week') : n === 14 ? t('بعد أسبوعين', 'In two weeks') : t(`بعد ${n} يوم`, `In ${n} days`)
  return <View style={{ gap: 10 }}><T w={500} size={14}>{label}</T>
    <Chips<number | 'date'> value={value.day} onChange={day => onChange({ ...value, day })} items={[...days.map(v => ({ v, label: name(v) })), { v: 'date' as const, label: t('تاريخ تاني', 'Other date') }]} />
    {value.day === 'date' ? <DateField label={t('التاريخ', 'Date')} value={value.date} onChange={date => onChange({ ...value, date })} /> : null}
    {hour ? <TimeField label={t('الساعة', 'Time')} value={value.time} onChange={time => onChange({ ...value, time })} /> : null}</View>
}
