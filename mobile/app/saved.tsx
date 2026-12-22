import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Field, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

const blank = () => ({ id: uuidv7(), title: '', prompt: '' })
export default function Saved() {
  const q = useApi<{ id: string; title: string; prompt: string }[]>('/saved'), client = useQueryClient()
  const [f, set] = useState(blank), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const editing = q.data?.some(x => x.id === f.id)
  return <Screen back title={t('قائمتي الثابتة', 'My list')}>
    <Card style={{ gap: 12 }}><Field label={t('اسم المهمة', 'Task name')} maxLength={200} value={f.title} onChangeText={title => set({ ...f, title })} />
      <Field multiline label={t('ينفذ إيه كل مرة؟', 'What should it do each time?')} maxLength={20000} value={f.prompt} onChangeText={prompt => set({ ...f, prompt })} />
      {error ? <Note bad text={error} /> : null}
      <Button icon={editing ? 'checkmark' : 'add'} busy={busy === 'save'} disabled={!!busy || !f.title.trim() || !f.prompt.trim()} title={editing ? t('احفظ التعديل', 'Save changes') : t('أضف للقائمة', 'Add to list')} onPress={() => act('save', async () => { await api('POST', '/saved', { ...f, title: f.title.trim(), prompt: f.prompt.trim() }); set(blank()) })} />
      {editing ? <Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => set(blank())} /> : null}</Card>
    {q.isLoading ? <Skeleton rows={2} /> : q.data?.map(x => <Card key={x.id}><T w={700}>{x.title}</T><T size={13} dim lines={3}>{x.prompt}</T>
      <Row><Button style={{ flex: 1 }} kind="soft" title={t('تعديل', 'Edit')} onPress={() => set(x)} /><Button style={{ flex: 1 }} kind="soft" title={t('حدد موعد', 'Schedule')} onPress={() => router.push({ pathname: '/new', params: { prompt: x.prompt, mode: 'daily' } })} /><Button style={{ flex: 1 }} kind="bad" busy={busy === x.id} title={t('حذف', 'Delete')} onPress={() => act(x.id, () => api('DELETE', `/saved/${x.id}`))} /></Row></Card>)}
  </Screen>
}
