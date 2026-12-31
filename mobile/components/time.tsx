import { Platform, View } from 'react-native'
import { pickDate, pickTime } from '../lib/background'
import { dateText, isDate } from '../lib/dates'
import { clock, getLang, t } from '../lib/i18n'
import { Field, Icon, Press, T, useColors } from './ui'

/** A time as 08:30. Phones open their own clock, computers type it. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const c = useColors()
  if (Platform.OS === 'web') return <Field ltr label={`${label} (${t('24 ساعة', '24-hour')})`} value={value} onChangeText={onChange} maxLength={5} />
  const [h, m] = clock(value) ?? [8, 0], shown = new Date(2000, 0, 1, h, m).toLocaleTimeString(t('ar-EG-u-nu-latn', 'en-US'), { hour: 'numeric', minute: '2-digit' })
  return <View style={{ gap: 6 }}><T w={500} size={14}>{label}</T>
    <Press accessibilityRole="button" accessibilityLabel={`${label} ${shown}`} onPress={async () => { const v = await pickTime(h, m); if (v) onChange(v) }}
      style={{ minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="time-outline" color={c.accent} /><T size={16} w={500}>{shown}</T></Press></View>
}

/** A day as 2027-01-31. Phones open their own calendar, computers type it, in the way people write it too: 31/1/2027. */
export function DateField({ label, value, onChange, optional }: { label: string; value: string; onChange: (v: string) => void; optional?: boolean }) {
  const c = useColors()
  if (Platform.OS === 'web') return <Field ltr label={label} placeholder="31/1/2027" value={value} onChangeText={onChange} maxLength={10} />
  const d = isDate(value) ? new Date(`${dateText(value)}T12:00:00`) : null, shown = d ? d.toLocaleDateString(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : optional ? t('اختياري، دوس تختار', 'Optional, tap to choose') : t('دوس تختار اليوم', 'Tap to choose the day')
  return <View style={{ gap: 6 }}><T w={500} size={14}>{label}</T>
    <Press accessibilityRole="button" accessibilityLabel={`${label} ${shown}`} onPress={async () => { const n = d ?? new Date(), v = await pickDate(n.getFullYear(), n.getMonth() + 1, n.getDate()); if (v) onChange(v) }}
      style={{ minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="calendar-outline" color={c.accent} /><T size={16} w={500} dim={!d} style={{ flex: 1 }}>{shown}</T>
      {d && optional ? <Press accessibilityRole="button" accessibilityLabel={t(`امسح ${label}`, `Clear ${label}`)} hitSlop={10} onPress={() => onChange('')}><Icon name="close-circle" color={c.dim} /></Press> : null}</Press></View>
}
