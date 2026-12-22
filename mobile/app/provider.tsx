import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Platform } from 'react-native'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

// `best` picks the model offered first; the person can choose any other from the provider's own list.
const presets = [
  { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey', best: [/^gemini-flash-latest$/, /^gemini-[\d.]+-flash$/, /flash/] },
  { name: 'Groq', url: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys', best: [/gpt-oss-120b/, /llama-3\.3-70b/, /70b|120b/] },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys', best: [/^openrouter\/free$/, /:free$/] },
  { name: 'Cerebras', url: 'https://api.cerebras.ai/v1', keys: 'https://cloud.cerebras.ai', best: [/gpt-oss-120b/, /70b|120b/] },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys', best: [/^mistral-small-latest$/, /small/] },
  { name: 'FreeLLMAPI', url: Platform.OS === 'web' ? 'http://127.0.0.1:31415/v1' : 'http://127.0.0.1:3001/v1', keys: 'https://github.com/tashfeenahmed/freellmapi', best: [/^auto$/] },
]
const other = 'other'

export default function Provider() {
  const { id } = useLocalSearchParams<{ id?: string }>(), client = useQueryClient()
  const all = useApi<{ id: string; name: string; base_url: string; model: string; auto: number }[]>('/providers').data, old = all?.find(p => p.id === id)
  const [newId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const [f, set] = useState({ name: old?.name ?? 'Gemini', baseUrl: old?.base_url ?? presets[0].url, apiKey: '', model: old?.model ?? '' }), [auto, setAuto] = useState(old?.auto ?? 1)
  const [models, setModels] = useState<string[]>([])
  const key = useApi<{ id: string; refused: boolean; resting: number | null }[]>('/keys').data?.find(k => k.id === id)
  const preset = presets.find(p => p.url === f.baseUrl)
  const on = (k: keyof typeof f) => (v: string) => set(p => ({ ...p, [k]: v }))
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const leave = async () => { await client.invalidateQueries(); router.back() }
  const address = () => ({ baseUrl: f.baseUrl.trim(), ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}) })
  const load = () => act('models', async () => {
    const list = await api<string[]>('POST', '/providers/models', { ...(id ? { id } : {}), ...address() })
    const best = preset?.best.map(r => list.find(m => r.test(m))).find(Boolean) ?? list[0] ?? ''
    setModels(list); set(p => ({ ...p, model: list.includes(p.model) ? p.model : best }))
  })
  // A second key for the same provider gets a number, so the two can be told apart.
  const label = (n: string) => { const taken = new Set(all?.map(p => p.name)); let name = n; for (let i = 2; taken.has(name); i++) name = `${n} ${i}`; return name }
  const local = preset?.name === 'FreeLLMAPI'
  return <Screen back title={t('مزود النموذج', 'Model provider')} footer={f.model
    ? <Button busy={busy === 'save'} disabled={!!busy || !f.name.trim() || !f.baseUrl || (!id && !f.apiKey)} title={t('جرّب الاتصال واحفظ', 'Test and save')}
      onPress={() => act('save', async () => { await api('POST', '/providers', { id: id ?? newId, name: id || !preset ? f.name.trim() : label(f.name), model: f.model.trim(), auto: !!auto, ...address() }); await leave() })} />
    : <Button busy={busy === 'models'} disabled={!!busy || !f.baseUrl || !f.apiKey} title={t('التالي: اختيار النموذج', 'Next: choose a model')} onPress={load} />}>
    {id ? null : <Chips value={preset?.name ?? other} onChange={v => { const p = presets.find(x => x.name === v); setModels([]); setError(''); set({ name: p?.name ?? '', baseUrl: p?.url ?? 'https://', apiKey: '', model: '' }) }} items={[...presets.map(p => ({ v: p.name, label: p.name })), { v: other, label: t('غيره', 'Other') }]} />}
    {preset && !id ? <><T dim>{!local ? t('اعمل مفتاح مجاني من موقع المزود، انسخه وحطه هنا.', 'Create a free key on the provider\u2019s site and paste it here.')
      : Platform.OS === 'web' ? t('شغّل FreeLLMAPI على الكمبيوتر ده، وحط المفتاح اللي بيديهولك.', 'Run FreeLLMAPI on this computer and paste the key it gives you.')
        : t('لازم FreeLLMAPI يكون شغال على الموبايل نفسه (مثلاً بتطبيق Termux).', 'FreeLLMAPI must run on this same phone, for example in Termux.')}</T>
      <Button kind="soft" icon="open-outline" title={local ? t('افتح صفحة FreeLLMAPI', 'Open the FreeLLMAPI page') : t('هات مفتاح', 'Get a key')} onPress={() => { Linking.openURL(preset.keys) }} /></> : null}
    {!preset || id ? <Field label={t('الاسم', 'Name')} value={f.name} onChangeText={on('name')} /> : null}
    {!preset || local ? <Field ltr label={t('العنوان', 'Address')} hint={t('أي مزود متوافق مع OpenAI. لازم https، إلا لو شغال على نفس الجهاز.', 'Any OpenAI-compatible provider. It must be https unless it runs on this device.')} autoCapitalize="none" value={f.baseUrl} onChangeText={on('baseUrl')} /> : null}
    <Field ltr label={t('المفتاح', 'API key')} secureTextEntry autoCapitalize="none" placeholder={id ? '••••••••' : ''} value={f.apiKey} onChangeText={on('apiKey')} />
    {f.model ? <><T w={500} size={14}>{t('اختيار النموذج', 'Model choice')}</T><Chips value={auto} onChange={setAuto} items={[{ v: 1, label: t('الأنسب لكل مهمة', 'Best for each task') }, { v: 0, label: t('نموذج ثابت', 'Always one model') }]} /></> : null}
    {(f.model || models.length) && !auto ? <Field ltr label={t('النموذج', 'Model')} autoCapitalize="none" value={f.model} onChangeText={on('model')} /> : null}
    {models.length > 1 && !auto ? <Chips value={f.model} onChange={on('model')} items={models.slice(0, 24).map(m => ({ v: m, label: m }))} /> : null}
    {id && !models.length && !auto ? <Button kind="soft" busy={busy === 'models'} title={t('اعرض النماذج المتاحة', 'Show available models')} onPress={load} /> : null}
    {error ? <Note bad text={error} /> : null}
    {key?.refused || key?.resting ? <Button kind="soft" icon="refresh" busy={busy === 'reset'} title={t('جرّب المفتاح ده تاني دلوقتي', 'Try this key again now')} onPress={() => act('reset', async () => { await api('POST', `/keys/${id}/reset`); await leave() })} /> : null}
    {id ? <Button kind="bad" busy={busy === 'del'} title={t('حذف المزود', 'Delete provider')} onPress={() => act('del', async () => { await api('DELETE', `/providers/${id}`); await leave() })} /> : null}
  </Screen>
}
