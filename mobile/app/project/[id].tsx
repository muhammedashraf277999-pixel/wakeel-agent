import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { Rich } from '../../components/rich'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { api, uuidv7, useApi } from '../../lib/api'
import { t } from '../../lib/i18n'
import { openFile } from '../../lib/transfer'
import { Bar } from '../projects'

type Item = { id: string; title: string; note: string; who: 'me' | 'agent'; status: 'todo' | 'doing' | 'done' | 'stuck'; due: number | null; task_id: string | null; task: string | null; result: string | null }
type P = { id: string; title: string; goal: string; auto: number; closed: number; report: string | null; items: Item[]; files: { id: string; name: string }[] }
const ICON: Record<Item['status'], IconName> = { todo: 'ellipse-outline', doing: 'sync', done: 'checkmark-circle', stuck: 'alert-circle' }
const day = (n: number) => new Date(n).toLocaleDateString(t('ar-EG', 'en-GB'), { day: 'numeric', month: 'long' })
export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), q = useApi<P>(`/projects/${id}`, d => (d && (d.auto || d.items.some(i => i.status === 'doing')) ? 2000 : false)), d = q.data
  const [open, setOpen] = useState(''), [title, setTitle] = useState(''), [who, setWho] = useState<Item['who']>('me'), [due, setDue] = useState(-1), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn(); await q.refetch(); await client.invalidateQueries({ queryKey: ['/projects'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  if (q.error && !d) return <Screen back title={t('المشروع', 'Project')}><Note bad text={(q.error as Error).message} /></Screen>
  if (!d) return <Screen back title={t('المشروع', 'Project')}><Skeleton /></Screen>
  const done = d.items.filter(i => i.status === 'done').length, set = (b: object) => () => api('PATCH', `/projects/${id}`, b), item = (i: Item, action: string) => act(i.id + action, () => api('PATCH', `/items/${i.id}`, { action })), wait = d.items.find(i => i.status === 'doing' && i.task === 'waiting_approval')
  return <Screen back title={d.title} footer={d.auto ? <Button kind="bad" icon="pause" busy={busy === 'auto'} disabled={!!busy} title={t('وقّف الوكيل', 'Pause the agent')} onPress={act('auto', set({ auto: false }))} /> : <Button icon="rocket" busy={busy === 'auto'} disabled={!!busy} title={d.closed ? t('كمّل عليه تاني', 'Work on it again') : t('خلي الوكيل يكمله لوحده', 'Let the agent finish it')} onPress={act('auto', set({ auto: true }))} />}>
    <Card style={{ gap: 10 }}><Row><T w={700} style={{ flex: 1 }}>{d.closed ? t('خلص', 'Finished') : d.auto ? (d.items.length ? t('الوكيل شغال فيه', 'The agent is working on it') : t('بيكتب الخطة...', 'Writing the plan...')) : t('المتابعة عندك', 'You follow it')}</T><T color={c.accent} w={700}>{done}/{d.items.length}</T></Row><Bar share={d.items.length ? done / d.items.length : 0} /></Card>
    {wait ? <Button icon="hand-left" title={t('محتاج موافقتك: افتحها', 'Needs your yes: open it')} onPress={() => router.push(`/task/${wait.task_id}`)} /> : null}
    {error ? <Note bad text={error} /> : null}
    {d.report ? <Card style={{ gap: 10 }}><T w={700}>{t('النتيجة', 'Result')}</T><Rich text={d.report} /></Card> : null}
    {d.files.map(f => <Button key={f.id} kind="soft" icon="document-outline" title={f.name} onPress={act(f.id, () => openFile(f.id))} />)}
    {d.items.map(i => <Card key={i.id} style={{ gap: 10 }}>
      <Row><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: i.status === 'done' }} accessibilityLabel={t(`خلصت: ${i.title}`, `Done: ${i.title}`)} hitSlop={12} disabled={i.status === 'doing' || !!busy} onPress={item(i, i.status === 'done' ? 'todo' : 'done')}><Icon name={ICON[i.status]} size={24} color={i.status === 'stuck' ? c.bad : i.status === 'todo' ? c.dim : c.accent} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={i.title} accessibilityState={{ expanded: open === i.id }} onPress={() => setOpen(open === i.id ? '' : i.id)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}><T w={500}>{i.title}</T>
          <T size={13} color={i.due && i.due < Date.now() && i.status !== 'done' ? c.warn : c.dim}>{i.who === 'me' ? t('عليك', 'Yours') : t('الوكيل', 'Agent')}{i.due ? ` · ${t('لحد', 'by')} ${day(i.due)}` : ''}{i.status === 'stuck' ? ` · ${t('ما كملتش', 'Not finished')}` : i.status === 'doing' ? ` · ${t('شغالة', 'Running')}` : ''}</T></Pressable></Row>
      {open === i.id ? <>{i.note ? <T size={14} dim>{i.note}</T> : null}{i.result ? <Rich text={i.result} /> : null}
        <Row style={{ flexWrap: 'wrap' }}>{i.task_id ? <Button kind="soft" icon="open-outline" title={t('الخطوات', 'Steps')} onPress={() => router.push(`/task/${i.task_id}`)} /> : null}
          {i.status !== 'doing' && !d.auto ? <Button kind="soft" icon="play" disabled={!!busy} title={t('خلي الوكيل يعملها', 'Let the agent do it')} onPress={item(i, 'run')} /> : null}
          {i.status !== 'doing' ? <Button kind="bad" icon="trash-outline" disabled={!!busy} title={t('شيلها', 'Remove')} onPress={item(i, 'remove')} /> : null}</Row></> : null}
    </Card>)}
    <More title={t('ضيف خطوة', 'Add a step')}>
      <Field label={t('الخطوة', 'Step')} value={title} onChangeText={setTitle} maxLength={150} />
      <Chips value={who} onChange={setWho} items={[{ v: 'me', label: t('عليّا', 'Mine') }, { v: 'agent', label: t('على الوكيل', 'The agent’s') }]} />
      <Chips value={due} onChange={setDue} items={[{ v: -1, label: t('من غير ميعاد', 'No date') }, { v: 0, label: t('النهارده', 'Today') }, { v: 1, label: t('بكرة', 'Tomorrow') }, { v: 7, label: t('بعد أسبوع', 'In a week') }, { v: 30, label: t('بعد شهر', 'In a month') }]} />
      <Button kind="soft" icon="add" busy={busy === 'add'} disabled={!!busy || title.trim().length < 2} title={t('ضيف', 'Add')} onPress={act('add', async () => { await api('POST', `/projects/${id}/items`, { id: uuidv7(), title: title.trim(), who, days: due < 0 ? null : due }); setTitle('') })} />
    </More>
    <More title={t('الهدف والإعدادات', 'Goal and settings')}><T selectable>{d.goal}</T>
      {d.closed ? null : <Button kind="soft" icon="checkmark-done" disabled={!!busy} title={t('اقفله كأنه خلص', 'Close it as finished')} onPress={act('close', set({ closed: true }))} />}
      <Button kind="bad" icon="trash-outline" disabled={!!busy || !!d.auto} title={t('امسح المشروع', 'Delete the project')} onPress={act('del', async () => { await api('DELETE', `/projects/${id}`); router.back() })} /></More>
  </Screen>
}
