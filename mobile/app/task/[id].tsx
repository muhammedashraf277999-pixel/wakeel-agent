import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable, Share } from 'react-native'
import { Act, Acts, Badge, Button, Card, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { Asks, asksWords, pretty, question } from '../../components/asks'
import { Picture } from '../../components/picture'
import { Progress, type Work } from '../../components/progress'
import { Trouble, Waiting } from '../../components/trouble'
import { Rich } from '../../components/rich'
import { NotesLine, type Notes } from '../../components/notes'
import { EditPart } from '../../components/edit'
import { Room } from '../../components/room'
import { SaveAs } from '../../components/saveas'
import type { Used } from '../../components/used'
import { Wrong } from '../../components/wrong'
import { Speak } from '../../components/voice'
import { api, useApi, uuidv7 } from '../../lib/api'
import { cronText, statusText, t, when } from '../../lib/i18n'
import { copyText, openFile } from '../../lib/transfer'

type Run = { notes: Notes; used: Used | null; id: string; status: string; result: string | null; error: string | null; started_at: number; finished_at: number | null }
type Step = { id: string; name: string | null; kind: 'model' | 'tool'; status: string; title: string | null; args: string | null; output: string | null }
type Task = { space_id: string | null; chat_id: string | null; work: Work | null; id: string; title: string; prompt: string; digest: string | null; status: string; cron: string | null; home: string | null; next_run_at: number | null; agent: string; runs: Run[]; steps: Step[]; files: { id: string; run_id: string; name: string }[] }

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const c = useColors(), client = useQueryClient()
  const q = useApi<Task>(`/tasks/${id}`, d => (d && ['queued', 'running', 'waiting_network', 'waiting_quota', 'waiting_phone'].includes(d.status) ? 1000 : 15_000))
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [open, setOpen] = useState(''), [older, setOlder] = useState(''), [savedId] = useState(uuidv7), [kept, setKept] = useState(false), [copied, setCopied] = useState(false)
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
    {d.home ? <Note text={t('المهمة دي بتشتغل على جهازك التاني، ونتيجتها بتوصل هنا مع المزامنة. لو شغلتها من هنا هتتنقل للجهاز ده.', 'This task runs on your other device and its result arrives here with sync. Run it here and it moves to this device.')} /> : null}

    <Asks steps={d.steps} onDone={() => client.invalidateQueries()} />

    {last?.result ? <Card style={{ gap: 14, padding: 18 }}>
      <Rich text={last.result} />
      <NotesLine notes={last.notes} />
    </Card> : last && ['failed', 'cancelled'].includes(last.status) && !active ? <Trouble task={id} error={last.error} stopped={last.status === 'cancelled'} /> : null}
    {last?.result ? <Acts><Act icon={copied ? 'checkmark' : 'copy-outline'} title={copied ? t('اتنسخ', 'Copied') : t('انسخ', 'Copy')} onPress={() => { copyText(last.result!).then(() => setCopied(true), () => {}) }} /><Speak text={last.result} /><Act icon="share-social-outline" title={t('مشاركة', 'Share')} onPress={() => { Share.share({ message: last.result! }).catch(() => {}) }} />
      {active ? null : <><SaveAs title={d.title} text={last.result} />{last.status === 'done' ? <EditPart key={`e${last.id}`} task={id} text={last.result} onDone={() => client.invalidateQueries()} /> : null}<Wrong task={id} digest={!!d.digest} onDone={() => client.invalidateQueries()} /></>}</Acts> : null}
    <Waiting status={d.status} />
    {d.status === 'running' && d.work ? <Card><Progress work={d.work} /></Card> : null}
    {d.files.filter(f => f.run_id === last?.id && /\.(png|jpe?g|webp)$/i.test(f.name)).map(f => <Picture key={`p${f.id}`} id={f.id} name={f.name} />)}
    {d.files.filter(f => f.run_id === last?.id).map(f => <Card key={f.id} onPress={() => act(f.id, () => openFile(f.id))}><Row><Icon name="document-text-outline" color={c.accent} /><T w={500} style={{ flex: 1 }}>{f.name}</T><Icon name="download-outline" /></Row></Card>)}

    <Row>{active
      ? <Button style={{ flex: 1 }} kind="bad" icon="stop" title={t('إيقاف', 'Stop')} busy={busy === 'cancel'} onPress={() => act('cancel', () => api('PATCH', `/tasks/${id}`, { action: 'cancel' }))} />
      : <Button style={{ flex: 1 }} kind="soft" icon="refresh" title={d.runs.length ? t('شغّلها تاني', 'Run again') : t('شغّلها دلوقتي', 'Run now')} busy={busy === 'run'} onPress={() => act('run', () => api('PATCH', `/tasks/${id}`, { action: 'run' }))} />}
      {d.status === 'scheduled' ? <Button style={{ flex: 1 }} kind="bad" title={t('وقّف التكرار', 'Stop schedule')} onPress={() => act('cancel', () => api('PATCH', `/tasks/${id}`, { action: 'cancel' }))} /> : null}</Row>

    <Acts><Act icon={kept ? 'checkmark' : 'bookmark-outline'} disabled={kept || !!busy} busy={busy === 'keep'} title={kept ? t('محفوظة في قائمتك', 'In your list') : t('احفظها في قائمتي الثابتة', 'Save to my list')} onPress={() => act('keep', async () => { await api('POST', '/saved', { id: savedId, title: d.title, prompt: d.prompt }); setKept(true) })} />
    <Act icon="git-branch-outline" title={t('بعدها نفّذ مهمة تانية', 'Then do another task')} onPress={() => router.push({ pathname: '/new', params: { after: d.id, afterTitle: d.title } })} /></Acts>
    {d.chat_id ? null : <Room kind="task" id={d.id} now={d.space_id} />}
    <T w={700}>{t('المطلوب', 'Request')}</T><T dim selectable>{d.prompt}</T>
    {d.steps.some(s => s.kind === 'tool') ? <><T w={700}>{t('خطوات التنفيذ', 'Steps')}</T>
      {d.steps.filter((s, i, a) => s.kind === 'tool' && (s.status !== 'failed' || i === a.length - 1) /* a try that was mended or passed over is not the person's concern */).map(s => <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ expanded: open === s.id }} onPress={() => setOpen(open === s.id ? '' : s.id)} style={{ borderStartWidth: 2, borderColor: s.status === 'failed' ? c.bad : c.accent, paddingStart: 12, paddingVertical: 6 }}>
        <T w={500} size={14}>{s.title}{s.status === 'done' ? '' : ` · ${s.status === 'rejected' ? t('رفضتها', 'Refused') : s.status === 'failed' ? t('لم تنجح', 'Did not work') : statusText(s.status)}`}</T>
        <T size={13} dim lines={open === s.id ? undefined : 1}>{asksWords(s.name) ? question(s.args) : pretty(s.args)}</T>
        {open !== s.id && s.status === 'failed' && s.output ? <T size={13} dim>{t('معلش، الخطوة دي ما كملتش.', 'Sorry, this step did not finish.')}</T> : null}
        {open === s.id && s.output ? <T size={13} dim selectable>{s.output}</T> : null}
      </Pressable>)}</> : null}
    {rest.length ? <><T w={700}>{t('مرات سابقة', 'Earlier runs')}</T>{rest.map(r => <Card key={r.id} onPress={() => setOlder(older === r.id ? '' : r.id)}><Row><T size={14} style={{ flex: 1 }}>{when(r.started_at)}</T><Badge status={r.status} /></Row>
      {older === r.id ? <Rich text={r.result ?? r.error ?? ''} /> : null}</Card>)}</> : null}
  </Screen>
}
