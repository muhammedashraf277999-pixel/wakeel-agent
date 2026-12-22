import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

type A = { id: string; name: string; instructions: string; provider_id: string; fallback_provider_id: string | null; model: string | null }
export default function Agent() {
  const { id } = useLocalSearchParams<{ id?: string }>(), client = useQueryClient()
  const old = useApi<A[]>('/agents').data?.find(a => a.id === id), providers = useApi<{ id: string; name: string }[]>('/providers').data ?? []
  const [newId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const [f, set] = useState({ name: old?.name ?? '', instructions: old?.instructions ?? '', provider: old?.provider_id ?? '', fallback: old?.fallback_provider_id ?? '', model: old?.model ?? '' })
  const main = f.provider || providers[0]?.id
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries(); router.back() } catch (e) { setError((e as Error).message); setBusy('') } }
  const body = { name: f.name.trim(), instructions: f.instructions.trim(), providerId: main, fallbackProviderId: f.fallback && f.fallback !== main ? f.fallback : null, model: f.model.trim() || null }
  return <Screen back title={id ? t('تعديل الوكيل', 'Edit agent') : t('وكيل جديد', 'New agent')} footer={<Button busy={busy === 'save'} disabled={!!busy || !body.name || !body.instructions || !main} title={t('حفظ', 'Save')}
    onPress={() => act('save', () => (id ? api('PATCH', `/agents/${id}`, body) : api('POST', '/agents', { id: newId, ...body })))} />}>
    <Field label={t('اسم الوكيل', 'Agent name')} value={f.name} onChangeText={name => set({ ...f, name })} />
    <Field multiline label={t('تعليماته الدائمة', 'Standing instructions')} placeholder={t('أنت مساعد تسويق. اكتب بالعامية المصرية، وهات مصدر لكل رقم.', 'You are a marketing assistant. Cite a source for every number.')} value={f.instructions} onChangeText={instructions => set({ ...f, instructions })} />
    <T w={500} size={14}>{t('المزود', 'Provider')}</T><Chips value={main ?? ''} onChange={provider => set({ ...f, provider })} items={providers.map(p => ({ v: p.id, label: p.name }))} />
    {providers.length > 1 ? <><T w={500} size={14}>{t('البديل لو المزود وقع', 'Fallback if it is down')}</T><Chips value={f.fallback} onChange={fallback => set({ ...f, fallback })} items={[{ v: '', label: t('بدون', 'None') }, ...providers.filter(p => p.id !== main).map(p => ({ v: p.id, label: p.name }))]} /></> : null}
    <Field ltr label={t('نموذج محدد (اختياري)', 'Specific model (optional)')} autoCapitalize="none" value={f.model} onChangeText={model => set({ ...f, model })} />
    {error ? <Note bad text={error} /> : null}
    {id ? <Button kind="bad" busy={busy === 'del'} title={t('حذف الوكيل', 'Delete agent')} onPress={() => act('del', () => api('DELETE', `/agents/${id}`))} /> : null}
  </Screen>
}
