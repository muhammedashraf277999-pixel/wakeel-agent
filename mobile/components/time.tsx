import { Platform, View } from 'react-native'
import { pickTime } from '../lib/background'
import { clock, t } from '../lib/i18n'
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
