import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { day, t } from '../lib/i18n'
import { Icon, Row, T, useColors, type IconName } from './ui'

export type Notes = { used: string[]; learned?: string[]; newest?: number; sites?: number; ultra?: string[] } | null
/** Under a reply: how many sources it stands on and how new they are, what it followed of the person's ways, and what it just learned. */
export function NotesLine({ notes }: { notes?: Notes }) {
  const c = useColors(), [open, setOpen] = useState(false); if (!notes) return null
  const { used, learned = [], newest, sites, ultra = [] } = notes
  const line = (icon: IconName, text: string) => <Row style={{ gap: 6 }}><Icon name={icon} size={14} color={c.accent} /><T size={12} dim style={{ flexShrink: 1 }}>{text}</T></Row>
  return <View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
      {ultra.length ? line('diamond', t(`ألترا: ${ultra.join('، ')}`, `Ultra: ${ultra.join(', ')}`)) : null}
      {sites ? line('globe-outline', `${sites === 1 ? t('مصدر واحد', '1 source') : sites === 2 ? t('مصدرين', '2 sources') : t(`${sites} ${sites > 10 ? 'مصدر' : 'مصادر'}`, `${sites} sources`)}${newest ? t(`، أحدثها ${day(newest)}`, `, newest ${day(newest)}`) : ''}`) : null}
      {used.length ? <Pressable accessibilityRole="button" accessibilityLabel={t('اللي اتعلمه منك', 'What it learned from you')} accessibilityState={{ expanded: open }} hitSlop={10} onPress={() => setOpen(!open)}>{line('sparkles', t(`اشتغل على اللي اتعلمه منك (${used.length})`, `Worked by what it learned from you (${used.length})`))}</Pressable> : null}
    </View>
    {open ? used.map(u => <T key={u} size={13} dim>• {u}</T>) : null}
    {learned.length ? <Pressable accessibilityRole="button" accessibilityLabel={t('اتعلم منك', 'Learned from you')} onPress={() => router.push('/memory')} style={{ alignSelf: 'flex-start', backgroundColor: c.soft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, justifyContent: 'center' }}><Row style={{ gap: 8 }}><Icon name="school" size={16} color={c.accent} /><T size={13} w={500} color={c.accent} style={{ flexShrink: 1 }}>{t('اتعلم منك', 'Learned from you')}: {learned.join('، ')}</T></Row></Pressable> : null}
  </View>
}
