import { router } from 'expo-router'
import { useState } from 'react'
import { ClearTasks } from '../components/cleartasks'
import { Card, Chips, Empty, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Rows = { rows: { id: string; title: string; state: string; at: number }[]; more: boolean }
/** Deletes tasks of one Notion table, into Notion's own trash. */
export default function NotionTasks() {
  const c = useColors(), tables = useApi<{ id: string; name: string }[]>('/notion/tables'), [table, setTable] = useState(''), [list, setList] = useState<Rows | null>(null), [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [said, setSaid] = useState('')
  const find = (id: string, from: number, to: number) => api<Rows>('POST', '/notion/find', { table: id, from, to })
  const open = async (id: string) => { setTable(id); setPicked([]); setList(null); setError(''); setBusy(true); try { setList(await find(id, 0, Date.now() + 86_400_000)) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('امسح مهام من نوشن', 'Delete Notion tasks')} onRefresh={() => tables.refetch()}>
    {error || tables.error ? <Note bad text={error || tables.error!.message} /> : said ? <Note text={said} /> : null}
    {tables.isLoading ? <Skeleton rows={2} /> : tables.data?.length ? <Card style={{ gap: 12 }}><T w={700}>{t('أنهي جدول؟', 'Which table?')}</T><Chips value={table} onChange={id => { setSaid(''); open(id) }} items={tables.data.map(x => ({ v: x.id, label: x.name }))} /><T size={13} dim>{t('المسح في الجدول اللي تختاره بس، والفترة بتاريخ إنشاء المهمة.', 'Only in the table you choose. Periods go by the day a task was made.')}</T></Card>
      : tables.error ? null : <Empty icon="document-text-outline" title={t('مفيش جداول', 'No tables')} text={t('شارك جدول المهام مع وكيلي من نوشن.', 'Share your tasks table with Wakeel in Notion.')} />}
    {busy ? <Skeleton rows={3} /> : null}
    {list && !busy ? list.rows.length ? <>
      <ClearTasks key={table} picked={picked} timed={0} note={t('هتروح سلة مهملات نوشن، وتقدر ترجعها من هناك. وأي تنبيه ليها في وكيلي هيقف.', "They go to Notion's trash, where you can bring them back. Their alerts in Wakeel stop.")} onAll={() => setPicked(list.rows.slice(0, 200).map(x => x.id))} onClose={() => router.back()}
        find={async (from, to) => { const l = await find(table, from, to); return { ids: l.rows.map(x => x.id), timed: 0, more: l.more } }}
        remove={async (ids, tell) => { for (let i = 0; i < ids.length; i += 10) { await api('POST', '/notion/trash', { ids: ids.slice(i, i + 10) }); tell(Math.min(i + 10, ids.length)) } setSaid(t(`اتنقل ${ids.length} لسلة مهملات نوشن`, `${ids.length} moved to Notion's trash`)) }} onGone={() => open(table)} />
      {list.rows.slice(0, 200).map(x => { const on = picked.includes(x.id); return <Card key={x.id} label={x.title} onPress={() => setPicked(on ? picked.filter(z => z !== x.id) : [...picked, x.id])} style={on ? { borderColor: c.bad, borderWidth: 1.5 } : undefined}><Row><Icon name={on ? 'checkbox' : 'square-outline'} color={on ? c.bad : c.dim} /><T w={500} lines={2} style={{ flex: 1 }}>{x.title}</T></Row><T size={13} dim>{[x.state, when(x.at)].filter(Boolean).join(' · ')}</T></Card> })}
      {list.rows.length > 200 || list.more ? <T dim>{t('ظاهر أحدث 200 مهمة. للأقدم اختار فترة.', 'The newest 200 are shown. Choose a period for older ones.')}</T> : null}</>
      : <Empty icon="checkmark-circle-outline" title={t('الجدول فاضي', 'The table is empty')} text="" /> : null}
  </Screen>
}
