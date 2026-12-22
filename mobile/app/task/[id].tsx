import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable, Share } from 'react-native'
import { Badge, Button, Card, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { Rich } from '../../components/rich'
import { Speak } from '../../components/voice'
import { api, useApi, uuidv7 } from '../../lib/api'
import { cronText, statusText, t, when } from '../../lib/i18n'
import { openFile } from '../../lib/transfer'

type Run = { id: string; status: string; result: string | null; error: string | null; started_at: number; finished_at: number | null }
const ask = (s: string | null) => { try { return String(JSON.parse(s ?? '{}').question ?? '') } catch { return '' } }
type Step = { id: string; name: string | null; kind: 'model' | 'tool'; status: string; title: string | null; args: string | null; output: string | null }
type Task = { id: string; title: string; prompt: string; status: string; cron: string | null; next_run_at: number | null; agent: string; runs: Run[]; steps: Step[]; files: { id: string; run_id: string; name: string }[] }
const pretty = (s: string | null) => { try { return Object.entries(JSON.parse(s || '{}')).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') } catch { return s ?? '' } }

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const c = useColors(), client = useQueryClient()
  const q = useApi<Task>(`/tasks/${id}`, d => (d && ['queued', 'running', 'waiting_network', 'waiting_quota', 'waiting_phone'].includes(d.status) ? 2000 : 15_000))
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [open, setOpen] = useState(''), [older, setOlder] = useState(''), [savedId] = useState(uuidv7), [kept, setKept] = useState(false), [reply, setReply] = useState('')
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setError('')
    try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  const remove = () => {
    const go = () => act('del', async () => { await api('DELETE', `/tasks/${id}`); router.back() })
    if (Platform.OS === 'web') return void go()
    Alert.alert(t('حذف المهمة؟', 'Delete this task?'), t('هتتمسح المهمة ونتائجها من القائمة.', 'The task and its results leave your list.'), [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('حذف', 'Delete'), style: 'destructive', onPress: go }])
  }
  const d = q.data
  if (!d) return <Screen back title={t('المهمة', 'Task')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={3} />}</Screen>
  const [last, ...rest] = d.runs
  const active = ['queued', 'running', 'waiting_approval', 'waiting_network', 'waiting_quota', 'waiting_phone'].includes(d.status)
  return <Screen back title={d.title} onRefresh={() => q.refetch()} refreshing={q.isRefetching && busy === 'pull'}
    action={<Pressable accessibilityRole="button" accessibilityLabel={t('حذف المهمة', 'Delete task')} hitSlop={12} onPress={remove}><Icon name="trash-outline" color={c.bad} /></Pressable>}>
    <Row><Badge status={d.status} /><T size={13} dim style={{ flex: 1 }}>{d.status === 'scheduled' ? `${d.cron ? `${cronText(d.cron)} · ` : ''}${when(d.next_run_at)}` : d.agent}</T></Row>
    {error ? <Note bad text={error} /> : null}

    {d.steps.filter(s => s.status === 'waiting_approval' && s.name === 'ask_user').map(s => <Card key={s.id} style={{ borderColor: c.accent, borderWidth: 1.5, gap: 12 }}>
      <Row><Icon name="chatbubble-ellipses" color={c.accent} /><T w={700} style={{ flex: 1 }}>{ask(s.args)}</T></Row>
      <Field label={t('ردك', 'Your answer')} multiline maxLength={4000} value={reply} onChangeText={setReply} />
      <Row><Button style={{ flex: 1 }} title={t('ابعت الرد', 'Send answer')} busy={busy === s.id} disabled={!!busy || !reply.trim()} onPress={() => act(s.id, async () => { await api('POST', `/steps/${s.id}/answer`, { text: reply.trim() }); setReply('') })} />
        <Button style={{ flex: 1 }} kind="soft" title={t('كمّل من غيري', 'Decide for me')} disabled={!!busy} onPress={() => act(`${s.id}s`, () => api('POST', `/steps/${s.id}`, { approve: true }))} /></Row>
    </Card>)}
    {d.steps.filter(s => s.status === 'waiting_approval' && s.name !== 'ask_user').map(s => <Card key={s.id} style={{ borderColor: c.warn, borderWidth: 1.5 }}>
      <T w={700}>{t('الوكيل عايز يستخدم', 'The agent wants to use')}: {s.title}</T>
      <T dim selectable>{pretty(s.args)}</T>
      <Row><Button style={{ flex: 1 }} title={t('موافق', 'Allow')} busy={busy === s.id} disabled={!!busy} onPress={() => act(s.id, () => api('POST', `/steps/${s.id}`, { approve: true }))} />
        <Button style={{ flex: 1 }} kind="bad" title={t('ارفض', 'Refuse')} disabled={!!busy} onPress={() => act(`${s.id}n`, () => api('POST', `/steps/${s.id}`, { approve: false }))} /></Row>
    </Card>)}

    {last?.result ? <Card>
      <Rich text={last.result} />
      <Row><Speak text={last.result} /><Button style={{ flex: 1 }} kind="soft" icon="share-social-outline" title={t('مشاركة', 'Share')} onPress={() => Share.share({ message: last.result! }).catch(() => {})} /></Row>
    </Card> : last?.error ? <Note bad text={last.error} /> : null}
    {d.files.filter(f => f.run_id === last?.id).map(f => <Card key={f.id} onPress={() => act(f.id, () => openFile(f.id))}><Row><Icon name="document-text-outline" color={c.accent} /><T w={500} style={{ flex: 1 }}>{f.name}</T><Icon name="download-outline" /></Row></Card>)}

    <Row>{active
      ? <Button style={{ flex: 1 }} kind="bad" icon="stop" title={t('إيقاف', 'Stop')} busy={busy === 'cancel'} onPress={() => act('cancel', () => api('PATCH', `/tasks/${id}`, { action: 'cancel' }))} />
      : <Button style={{ flex: 1 }} kind="soft" icon="refresh" title={d.runs.length ? t('شغّلها تاني', 'Run again') : t('شغّلها دلوقتي', 'Run now')} busy={busy === 'run'} onPress={() => act('run', () => api('PATCH', `/tasks/${id}`, { action: 'run' }))} />}
      {d.status === 'scheduled' ? <Button style={{ flex: 1 }} kind="bad" title={t('وقّف التكرار', 'Stop schedule')} onPress={() => act('cancel', () => api('PATCH', `/tasks/${id}`, { action: 'cancel' }))} /> : null}</Row>

    <Button kind="soft" icon={kept ? 'checkmark' : 'bookmark-outline'} disabled={kept || !!busy} busy={busy === 'keep'} title={kept ? t('محفوظة في قائمتك', 'In your list') : t('احفظها في قائمتي الثابتة', 'Save to my list')} onPress={() => act('keep', async () => { await api('POST', '/saved', { id: savedId, title: d.title, prompt: d.prompt }); setKept(true) })} />

    <Button kind="soft" icon="git-branch-outline" title={t('بعدها نفّذ مهمة تانية', 'Then do another task')} onPress={() => router.push({ pathname: '/new', params: { after: d.id, afterTitle: d.title } })} />
    <T w={700}>{t('المطلوب', 'Request')}</T><T dim selectable>{d.prompt}</T>
    {d.steps.some(s => s.kind === 'tool') ? <><T w={700}>{t('خطوات التنفيذ', 'Steps')}</T>
      {d.steps.filter(s => s.kind === 'tool').map(s => <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ expanded: open === s.id }} onPress={() => setOpen(open === s.id ? '' : s.id)} style={{ borderStartWidth: 2, borderColor: s.status === 'failed' ? c.bad : c.accent, paddingStart: 12, paddingVertical: 6 }}>
        <T w={500} size={14}>{s.title}{s.status === 'done' ? '' : ` · ${s.status === 'rejected' ? t('رفضتها', 'Refused') : s.status === 'failed' ? t('لم تنجح', 'Did not work') : statusText(s.status)}`}</T>
        <T size={13} dim lines={open === s.id ? undefined : 1}>{pretty(s.args)}</T>
        {open === s.id && s.output ? <T size={13} dim selectable>{s.output}</T> : null}
      </Pressable>)}</> : null}
    {rest.length ? <><T w={700}>{t('مرات سابقة', 'Earlier runs')}</T>{rest.map(r => <Card key={r.id} onPress={() => setOlder(older === r.id ? '' : r.id)}><Row><T size={14} style={{ flex: 1 }}>{when(r.started_at)}</T><Badge status={r.status} /></Row>
      {older === r.id ? <Rich text={r.result ?? r.error ?? ''} /> : null}</Card>)}</> : null}
  </Screen>
}
