import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { api } from '../lib/api'
import { day, t } from '../lib/i18n'
import { Sources, type Source } from './rich'
import { Act, Icon, Row, T, useColors, type IconName } from './ui'

export type Notes = { used: string[]; learned?: string[]; newest?: number; sites?: number; ultra?: string[]; from?: Source[]; moved?: { from: string; to: string; why: string }[]; changes?: Change[] } | null
export type Change = { id: string; t: 'memory' | 'rule'; was: string | null; now: string | null; at: number; undone: number; chat?: string | null; task?: string | null }
const whys: Record<string, () => string> = { cap: () => t('وصل للحد اليومي اللي حددته', 'it reached the daily limit you set'), quota: () => t('حصته خلصت', 'its share ran out'), slow: () => t('اتأخر في الرد', 'it took too long'), down: () => t('موقعه فيه مشكلة', 'its site has a problem'), refused: () => t('مفتاحه مرفوض', 'its key was refused') }
/** One change it made to what it remembers, with the way back. */
export function ChangeLine({ change: m }: { change: Change }) {
  const c = useColors(), client = useQueryClient(), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const undo = async () => { setBusy(true); setError(''); try { await api('POST', `/memory-log/${m.id}/undo`); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.soft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 4 }}><Row style={{ gap: 8 }}><Icon name={m.undone ? 'arrow-undo' : 'bookmark'} size={16} color={c.accent} />
    <View style={{ flex: 1 }}><T size={13} w={500}>{m.undone ? t('اتراجعت عن التعديل ده', 'This change was undone') : m.now === null ? t('نسي', 'Forgot') : m.was === null ? t('حفظ في ذاكرته', 'Remembered') : t('عدّل في ذاكرته', 'Changed what it remembers')}</T>{m.undone ? null : <T size={13} dim>{m.was !== null && m.now !== null ? t(`${m.now} (كان: ${m.was})`, `${m.now} (was: ${m.was})`) : m.now ?? m.was}</T>}</View>
    {m.undone ? null : <Act icon="arrow-undo" busy={busy} disabled={busy} title={t('تراجع', 'Undo')} onPress={undo} />}</Row>{error ? <T size={12} color={c.bad}>{error}</T> : null}</View>
}
/** Under a reply: how many sources it stands on and how new they are, what it followed of the person's ways, and what it just learned. */
export function NotesLine({ notes }: { notes?: Notes }) {
  const c = useColors(), [open, setOpen] = useState(false); if (!notes) return null
  const { used, learned = [], newest, sites, ultra = [], from = [], moved = [], changes = [] } = notes
  const line = (icon: IconName, text: string) => <Row style={{ gap: 6 }}><Icon name={icon} size={14} color={c.accent} /><T size={12} dim style={{ flexShrink: 1 }}>{text}</T></Row>
  return <View style={{ gap: 8 }}>
    <Sources list={from} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
      {ultra.length ? line('diamond', t(`ألترا: ${ultra.join('، ')}`, `Ultra: ${ultra.join(', ')}`)) : null}
      {sites ? line('globe-outline', `${sites === 1 ? t('مصدر واحد', '1 source') : sites === 2 ? t('مصدرين', '2 sources') : t(`${sites} ${sites > 10 ? 'مصدر' : 'مصادر'}`, `${sites} sources`)}${newest ? t(`، أحدثها ${day(newest)}`, `, newest ${day(newest)}`) : ''}`) : null}
      {used.length ? <Pressable accessibilityRole="button" accessibilityLabel={t('اللي اتعلمه منك', 'What it learned from you')} accessibilityState={{ expanded: open }} hitSlop={10} onPress={() => setOpen(!open)}>{line('sparkles', t(`اشتغل على اللي اتعلمه منك (${used.length})`, `Worked by what it learned from you (${used.length})`))}</Pressable> : null}
    </View>
    {open ? used.map(u => <T key={u} size={13} dim>• {u}</T>) : null}
    {moved.map(m => <View key={m.from}>{line('swap-horizontal', t(`كمّلت بمفتاح ${m.to}، لأن ${m.from} ${whys[m.why]?.() ?? ''}`, `Went on with ${m.to}: ${m.from}, ${whys[m.why]?.() ?? ''}`))}</View>)}
    {changes.slice(0, 4).map(m => <ChangeLine key={m.id} change={m} />)}
    {learned.length && !changes.length ? <Pressable accessibilityRole="button" accessibilityLabel={t('اتعلم منك', 'Learned from you')} onPress={() => router.push('/memory')} style={{ alignSelf: 'flex-start', backgroundColor: c.soft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, justifyContent: 'center' }}><Row style={{ gap: 8 }}><Icon name="school" size={16} color={c.accent} /><T size={13} w={500} color={c.accent} style={{ flexShrink: 1 }}>{t('اتعلم منك', 'Learned from you')}: {learned.join('، ')}</T></Row></Pressable> : null}
  </View>
}
