import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Field, Note, Screen } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

export default function Provider() {
  const { id } = useLocalSearchParams<{ id?: string }>(), client = useQueryClient()
  const old = useApi<{ id: string; name: string; base_url: string; default_model: string }[]>('/providers').data?.find(p => p.id === id)
  const [newId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const [f, set] = useState({ name: old?.name ?? 'FreeLLMAPI', baseUrl: old?.base_url ?? 'http://freellmapi:3001/v1', apiKey: '', model: old?.default_model ?? 'auto' })
  const on = (k: keyof typeof f) => (v: string) => set(p => ({ ...p, [k]: v }))
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries(); router.back() } catch (e) { setError((e as Error).message); setBusy('') } }
  return <Screen back title={t('مزود النموذج', 'Model provider')} footer={<Button busy={busy === 'save'} disabled={!!busy || !f.name || !f.baseUrl || !f.model || (!id && !f.apiKey)} title={t('جرّب الاتصال واحفظ', 'Test and save')}
    onPress={() => act('save', () => api('POST', '/providers', { id: id ?? newId, name: f.name.trim(), baseUrl: f.baseUrl.trim(), model: f.model.trim(), ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}) }))} />}>
    <Field label={t('الاسم', 'Name')} value={f.name} onChangeText={on('name')} />
    <Field ltr label={t('العنوان', 'Address')} hint={t('العنوان الجاهز هو FreeLLMAPI المثبت مع السيرفر. لأي مزود آخر متوافق مع OpenAI اكتب رابط https الخاص به.', 'The default is the FreeLLMAPI installed with your server. For any other OpenAI-compatible provider, enter its https address.')} autoCapitalize="none" value={f.baseUrl} onChangeText={on('baseUrl')} />
    <Field ltr label={t('المفتاح', 'API key')} secureTextEntry autoCapitalize="none" placeholder={id ? '••••••••' : 'freellmapi-...'} value={f.apiKey} onChangeText={on('apiKey')} />
    <Field ltr label={t('النموذج', 'Model')} autoCapitalize="none" value={f.model} onChangeText={on('model')} hint={t('auto يخلي FreeLLMAPI يختار أفضل نموذج متاح.', 'auto lets FreeLLMAPI pick the best available model.')} />
    {error ? <Note bad text={error} /> : null}
    {id ? <Button kind="bad" busy={busy === 'del'} title={t('حذف المزود', 'Delete provider')} onPress={() => act('del', () => api('DELETE', `/providers/${id}`))} /> : null}
  </Screen>
}
