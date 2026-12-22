import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

type A = { id: string; name: string; instructions: string; provider_id: string | null; model: string | null }
export default function Agent() {
  const { id, ...from } = useLocalSearchParams<{ id?: string; name?: string; instructions?: string }>(), client = useQueryClient()
  const old = useApi<A[]>('/agents').data?.find(a => a.id === id), providers = useApi<{ id: string; name: string }[]>('/providers').data ?? []
  const [newId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const [f, set] = useState({ name: old?.name ?? from.name ?? '', instructions: old?.instructions ?? from.instructions ?? '', provider: old?.provider_id ?? '', model: old?.model ?? '' })
  const main = f.provider || null
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries(); router.back() } catch (e) { setError((e as Error).message); setBusy('') } }
  const body = { name: f.name.trim(), instructions: f.instructions.trim(), providerId: main, model: f.model.trim() || null }
  return <Screen back title={id ? t('تعديل الوكيل', 'Edit agent') : t('وكيل جديد', 'New agent')} footer={<Button busy={busy === 'save'} disabled={!!busy || !body.name || !body.instructions} title={t('حفظ', 'Save')}
    onPress={() => act('save', () => api('POST', '/agents', { id: id ?? newId, ...body }))} />}>
    <Field label={t('اسم الوكيل', 'Agent name')} value={f.name} onChangeText={name => set({ ...f, name })} />
    <Field multiline label={t('تعليماته الدائمة', 'Standing instructions')} placeholder={t('أنت مساعد تسويق. اكتب بالعامية المصرية، وهات مصدر لكل رقم.', 'You are a marketing assistant. Cite a source for every number.')} value={f.instructions} onChangeText={instructions => set({ ...f, instructions })} />
    <T w={500} size={14}>{t('المزود', 'Provider')}</T><Chips value={f.provider} onChange={provider => set({ ...f, provider, model: '' })} items={[{ v: '', label: t('تلقائي: الأنسب للمهمة', 'Auto: best for the task') }, ...providers.map(p => ({ v: p.id, label: p.name }))]} />
    {providers.length > 1 ? <T size={13} dim>{t('لو حصته خلصت أو وقع، الوكيل بيكمل بباقي المزودين لوحده.', 'If its quota ends or it is down, the agent carries on with your other providers.')}</T> : null}
    {f.provider ? <Field ltr label={t('نموذج محدد (اختياري)', 'Specific model (optional)')} autoCapitalize="none" value={f.model} onChangeText={model => set({ ...f, model })} /> : null}
    {error ? <Note bad text={error} /> : null}
    {id ? <Button kind="bad" busy={busy === 'del'} title={t('حذف الوكيل', 'Delete agent')} onPress={() => act('del', () => api('DELETE', `/agents/${id}`))} /> : null}
  </Screen>
}
