import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useDeferredValue, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Chips, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api } from '../lib/api'
import { t, when } from '../lib/i18n'
import { openFile } from '../lib/transfer'

type Item = { id: string; task: string | null; chat: string | null; title: string; asked: string; note?: 'memory' | 'event'; at: number | null; start: string; news: number; course: number }
/** Everything written so far: lessons, news and answers, found by their words and saved as PDF. */
export default function Library() {
  const c = useColors(), [find, setFind] = useState(''), wanted = useDeferredValue(find.trim()), [kind, setKind] = useState<'all' | 'lessons' | 'news' | 'notes'>('all'), [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const q = useQuery<Item[]>({ queryKey: ['library', kind, wanted], queryFn: () => api('POST', '/library', { find: wanted, kind }), placeholderData: d => d })
  return <Screen back title={t('مكتبتي', 'My library')} onRefresh={() => q.refetch()} footer={picked.length ? <Row><Button style={{ flex: 1 }} kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setPicked([])} /><Button style={{ flex: 2 }} icon="document" busy={busy} disabled={busy} title={t(`PDF من ${picked.length}`, `PDF of ${picked.length}`)} onPress={async () => { setBusy(true); setError(''); try { const f = await api<{ id: string }>('POST', '/library/pdf', { ids: picked }); setPicked([]); await openFile(f.id) } catch (e) { setError((e as Error).message) } setBusy(false) }} /></Row> : null}>
    <Field label={t('دوّر في كل اللي اتكتب', 'Search everything written')} placeholder={t('كلمة أو أكتر', 'One word or more')} value={find} onChangeText={setFind} maxLength={200} />
    <Chips value={kind} onChange={setKind} items={[{ v: 'all', label: t('الكل', 'All') }, { v: 'lessons', label: t('الدروس', 'Lessons') }, { v: 'news', label: t('الأخبار', 'News') }, { v: 'notes', label: t('الذاكرة والمواعيد', 'Memory and events') }]} />
    {error ? <Note bad text={error} /> : null}
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} /> : q.data?.length ? <>{kind === 'notes' ? null : <T size={13} dim>{t('علّم على اللي عايزه في ملف PDF.', 'Tick what you want in a PDF.')}</T>}{q.data.map(x => { const on = picked.includes(x.id); return <Card key={x.id} label={x.title} onPress={() => router.push(x.note === 'memory' ? '/memory' : x.note ? '/events' : x.chat ? `/chat/${x.chat}` : `/task/${x.task}`)} style={on ? { borderColor: c.accent } : undefined}><Row style={{ alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 4 }}><Row style={{ gap: 6 }}><Icon size={16} name={x.note === 'memory' ? 'bookmark' : x.note ? 'calendar' : x.news ? 'newspaper' : x.course ? 'school' : 'document-text'} color={c.accent} /><T w={700} lines={1} style={{ flex: 1 }}>{x.title}</T></Row>{x.chat ? <T size={13} lines={1}>{x.asked}</T> : null}<T size={13} dim lines={2}>{x.start.replace(/[#*|`]/g, '').trim()}</T>{x.at ? <T size={12} dim>{when(x.at)}</T> : null}</View>
      {x.note ? null : <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t(`اختار ${x.title}`, `Select ${x.title}`)} hitSlop={10} onPress={() => setPicked(p => (on ? p.filter(y => y !== x.id) : [...p, x.id].slice(-50)))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon size={24} name={on ? 'checkbox' : 'square-outline'} color={on ? c.accent : c.dim} /></Pressable>}</Row></Card> })}</>
      : <Empty icon="library-outline" title={wanted ? t('مالقيتش حاجة', 'Nothing found') : t('المكتبة لسه فاضية', 'The library is empty')} text={wanted ? t('جرّب كلمة تانية أو أقل.', 'Try another word, or fewer.') : t('كل درس ونشرة ورد بيتحفظ هنا لوحده.', 'Every lesson, digest and answer is kept here by itself.')} />}
  </Screen>
}
