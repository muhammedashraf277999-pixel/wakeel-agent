import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { asFile, Kinds, type Kind } from '../../components/saveas'
import { Badge, Button, Card, Chips, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { startChat } from '../../lib/ask'
import { t, when } from '../../lib/i18n'
import { openFile, pickAndUpload } from '../../lib/transfer'

type Space = { id: string; title: string; about: string; chats: { id: string; title: string; updated_at: number }[]; tasks: { id: string; title: string; status: string }[]; projects: { id: string; title: string; closed: number; auto: number }[]; files: { id: string; name: string; created_at: number }[] }
export default function SpaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), q = useApi<Space>(`/spaces/${id}`, 5000), d = q.data
  const [text, setText] = useState(''), [goal, setGoal] = useState(0), [kind, setKind] = useState<Kind>(''), [edit, setEdit] = useState<{ title: string; about: string } | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  if (!d) return <Screen back title={t('المساحة', 'Space')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const start = act('go', async () => {
    if (!goal) await startChat(`${text.trim()}${asFile(kind)}`, text.trim().split('\n')[0], { space: id, typed: true })
    else { const p = uuidv7(); await api('POST', '/projects', { id: p, goal: text.trim(), auto: true, space: id }); router.push(`/project/${p}`) }
    setText('')
  })
  const line = (icon: IconName, key: string, title: string, end: React.ReactNode, onPress: () => unknown) => <Card key={key} label={title} onPress={onPress} style={{ paddingVertical: 12 }}><Row><Icon name={icon} color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{title}</T>{end}</Row></Card>
  return <Screen back title={d.title} onRefresh={() => q.refetch()}>
    {edit ? <Card style={{ gap: 12 }}><Field label={t('الاسم', 'Name')} value={edit.title} onChangeText={title => setEdit({ ...edit, title })} maxLength={100} /><Field multiline label={t('التفاصيل اللي الوكيل يعرفها', 'What the agent should know')} value={edit.about} onChangeText={about => setEdit({ ...edit, about })} maxLength={3000} />
      <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || !edit.title.trim()} title={t('احفظ', 'Save')} onPress={act('save', async () => { await api('POST', '/spaces', { id, title: edit.title.trim(), about: edit.about.trim() }); setEdit(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row></Card>
      : <Card label={t('عدّل التفاصيل', 'Edit the details')} onPress={() => setEdit({ title: d.title, about: d.about })}><Row style={{ alignItems: 'flex-start' }}><Icon name="information-circle-outline" color={c.accent} /><T dim={!d.about} style={{ flex: 1 }}>{d.about || t('ضيف تفاصيل العميل علشان الوكيل يشتغل بيها', 'Add details for the agent to work with')}</T><Icon name="create-outline" size={18} color={c.dim} /></Row></Card>}
    <Card style={{ gap: 12 }}><Field multiline label={t('عايز إيه للمساحة دي؟', 'What do you need for this space?')} placeholder={t('اعمل عرض سعر للشهر الجاي بنفس شروط الملف اللي فات', 'Write next month\u2019s quote on the terms of the last file')} value={text} onChangeText={setText} maxLength={6000} />
      <Chips value={goal} onChange={setGoal} items={[{ v: 0, label: t('طلب', 'A request') }, { v: 1, label: t('هدف ينفذه لحد الآخر', 'A goal, to its end') }]} />
      {goal ? null : <Kinds value={kind} onChange={setKind} />}
      {error ? <Note bad text={error} /> : null}
      <Row><Button style={{ flex: 1 }} icon="arrow-up" busy={busy === 'go'} disabled={!!busy || text.trim().length < (goal ? 5 : 2)} title={t('ابدأ الشغل', 'Start')} onPress={start} /><Button kind="soft" icon="attach" busy={busy === 'file'} disabled={!!busy} title={t('ضيف ملف', 'Add a file')} onPress={act('file', () => pickAndUpload(id))} /></Row></Card>
    {d.files.length ? <><T w={700}>{t('الملفات', 'Files')}</T>{d.files.map(f => line('document-text-outline', f.id, f.name, <Icon name="open-outline" size={18} color={c.dim} />, act(f.id, () => openFile(f.id))))}</> : null}
    {d.chats.length ? <><T w={700}>{t('المحادثات', 'Chats')}</T>{d.chats.map(x => line('chatbubble-outline', x.id, x.title, <T size={12} dim>{when(x.updated_at)}</T>, () => router.push(`/chat/${x.id}`)))}</> : null}
    {d.projects.length ? <><T w={700}>{t('الأهداف', 'Goals')}</T>{d.projects.map(x => line('rocket-outline', x.id, x.title, <T size={12} dim>{x.closed ? t('خلص', 'Finished') : x.auto ? t('شغال', 'Working') : ''}</T>, () => router.push(`/project/${x.id}`)))}</> : null}
    {d.tasks.length ? <><T w={700}>{t('المهام', 'Tasks')}</T>{d.tasks.map(x => line('flash-outline', x.id, x.title, <Badge status={x.status} />, () => router.push(`/task/${x.id}`)))}</> : null}
    <More title={t('مسح المساحة', 'Delete the space')}><T size={14} dim>{t('المحادثات والملفات والمهام بتفضل في التطبيق. المساحة وتفاصيلها بس اللي بتتمسح.', 'Chats, files and tasks stay in the app. Only the space and its details go.')}</T><Button kind="bad" icon="trash-outline" disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني', 'Sure? Tap again') : t('امسح المساحة', 'Delete the space')} onPress={() => (sure ? act('del', async () => { await api('DELETE', `/spaces/${id}`); router.back() })() : setSure(true))} /></More>
  </Screen>
}
