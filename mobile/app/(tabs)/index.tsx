import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Badge, Button, Card, Chips, Empty, Note, Row, Screen, Skeleton, T } from '../../components/ui'
import { dropQueued, isOffline, readOutbox, useApi } from '../../lib/api'
import { cronText, t, when } from '../../lib/i18n'

type Task = { id: string; title: string; status: string; cron: string | null; next_run_at: string | null; last_run_at: string | null; agent: string }
const open = ['queued', 'running', 'waiting_approval']
let kept: 'all' | 'open' | 'scheduled' | 'done' = 'all' // keeps the filter when the screen is opened again

export default function Tasks() {
  const [filter, setFilter] = useState(kept)
  const q = useApi<Task[]>('/tasks', d => (d?.some(x => open.includes(x.status)) ? 3000 : 20_000))
  const me = useApi<{ ready: boolean }>('/me')
  const waiting = useQuery({ queryKey: ['outbox'], queryFn: readOutbox, refetchInterval: 5000 })
  const list = (q.data ?? []).filter(x => filter === 'all' || (filter === 'open' ? open.includes(x.status) : filter === 'scheduled' ? x.status === 'scheduled' : ['done', 'failed', 'cancelled'].includes(x.status)))
  const needs = (q.data ?? []).filter(x => x.status === 'waiting_approval').length
  return <Screen title={t('مهامك', 'Your tasks')} onRefresh={() => { q.refetch(); me.refetch() }} refreshing={q.isRefetching && !q.isLoading}
    footer={<Button icon="add" title={t('مهمة جديدة', 'New task')} onPress={() => router.push('/new')} />}>
    {me.data && !me.data.ready ? <Card onPress={() => router.push('/provider')}><T w={700}>{t('اربط النموذج الأول', 'Connect a model first')}</T><T dim>{t('الوكيل محتاج FreeLLMAPI أو أي مزود متوافق علشان يشتغل.', 'The agent needs FreeLLMAPI or any compatible provider.')}</T></Card> : null}
    {needs ? <Note text={t(`عندك ${needs} مهمة مستنية موافقتك`, `${needs} waiting for your OK`)} /> : null}
    <Chips value={filter} onChange={v => { kept = v; setFilter(v) }} items={[{ v: 'all', label: t('الكل', 'All') }, { v: 'open', label: t('شغالة', 'Active') }, { v: 'scheduled', label: t('مجدولة', 'Scheduled') }, { v: 'done', label: t('منتهية', 'Finished') }]} />
    {(waiting.data ?? []).map(x => <Card key={x.id}><Row><T w={500} lines={2} style={{ flex: 1 }}>{x.prompt}</T><Badge status="offline" /></Row>
      <Button kind="bad" title={t('حذف', 'Delete')} onPress={() => dropQueued(x.id).then(() => waiting.refetch())} /></Card>)}
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={isOffline(q.error) ? t('لا يوجد اتصال، ولسه مفيش بيانات محفوظة على الموبايل.', 'No connection, and nothing is saved on this phone yet.') : q.error.message} />
      : list.length ? list.map(x => <Card key={x.id} label={x.title} onPress={() => router.push(`/task/${x.id}`)}>
        <Row style={{ alignItems: 'flex-start' }}><T w={500} lines={2} style={{ flex: 1 }}>{x.title}</T><Badge status={x.status} /></Row>
        <T size={13} dim>{x.status === 'scheduled' ? `${x.cron ? `${cronText(x.cron)} · ` : ''}${t('القادم', 'Next')}: ${when(x.next_run_at)}` : x.last_run_at ? when(x.last_run_at) : x.agent}</T>
      </Card>)
      : !waiting.data?.length ? <Empty icon="flash-outline" title={t('مفيش مهام هنا', 'Nothing here')} text={t('اكتب أول مهمة، مثلاً: "كل يوم الساعة 8 لخصلي أخبار التكنولوجيا".', 'Try: "Every day at 8, summarize tech news for me".')} /> : null}
  </Screen>
}
