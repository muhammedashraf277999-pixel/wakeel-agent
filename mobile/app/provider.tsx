import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Platform } from 'react-native'
import { Button, Card, Chips, Field, Note, Screen, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

const t2 = (ar: string, en: string) => () => t(ar, en)
const priced = t2('حط المفتاح بس والباقي جاهز. ممكن يحتاج رصيد، فراجع الأسعار في موقعه الأول.', 'Only the key is needed. It may need credit, so check the prices on its site first.')
// `looks` tells the provider from the key itself, so a key pasted under the wrong name still works.
const presets = [
  { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey', looks: /^(AIza|AQ\.)/, note: t2('مجاني، وبيشوف الصور والفيديو. ادخل بحساب جوجل واضغط Create API key.', 'Free, and it sees pictures and video. Sign in with Google and press Create API key.') },
  { name: 'Groq', url: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys', looks: /^gsk_/, note: t2('مجاني وسريع، وبيفهم الصوت. حده صغير في المهام الكبيرة.', 'Free and fast, and it understands speech. Its limit is small for big tasks.') },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys', looks: /^sk-or-/, note: t2('50 طلب مجاني في اليوم، و1000 لو سبق وشحنت 10 رصيد. لو رفض، افتح openrouter.ai/settings/privacy واسمح بالاستخدام المجاني.', '50 free requests a day, 1,000 once you have bought 10 credits. If it refuses, allow free use at openrouter.ai/settings/privacy.') },
  { name: 'Cohere', url: 'https://api.cohere.com/compatibility/v1', keys: 'https://dashboard.cohere.com/api-keys', looks: null, note: t2('مفتاح التجربة (Trial) مجاني: 1000 طلب في الشهر و20 في الدقيقة، وبيفهم عربي كويس.', 'The trial key is free: 1,000 requests a month and 20 a minute.') },
  { name: 'Cerebras', url: 'https://api.cerebras.ai/v1', keys: 'https://cloud.cerebras.ai', looks: /^csk-/, note: t2('خطة مجانية وسريع جداً.', 'Has a free plan and is very fast.') },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys', looks: null, note: t2('خطة تجربة مجانية، بتأكيد رقم الموبايل.', 'Has a free trial plan after phone verification.') },
  { name: 'NVIDIA', url: 'https://integrate.api.nvidia.com/v1', keys: 'https://build.nvidia.com/settings/api-keys', looks: /^nvapi-/, note: t2('رصيد تجربة مجاني.', 'Free trial use.') },
  { name: 'OpenAI', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys', looks: /^sk-(proj|svcacct|None)-/, note: t2('مدفوع: محتاج رصيد في حساب المطورين، واشتراك ChatGPT مش بيكفي. علشان كده الوكيل بيبدأ بالمفاتيح المجانية وبيكمل بيه لما تخلص.', 'Paid: needs developer credit. A ChatGPT subscription is not enough. So the agent starts with free keys and goes on with this one when they run out.') },
  { name: 'Claude', url: 'https://api.anthropic.com/v1', keys: 'https://console.anthropic.com/settings/keys', looks: /^sk-ant-/, note: t2('مدفوع: محتاج رصيد في حساب المطورين.', 'Paid: needs developer credit.') },
  { name: 'DeepSeek', url: 'https://api.deepseek.com/v1', keys: 'https://platform.deepseek.com/api_keys', looks: null, note: t2('مدفوع وسعره قليل.', 'Paid, at a low price.') },
  { name: 'xAI Grok', url: 'https://api.x.ai/v1', keys: 'https://console.x.ai', looks: /^xai-/, note: priced },
  { name: 'Together', url: 'https://api.together.xyz/v1', keys: 'https://api.together.ai/settings/api-keys', looks: /^tgp_/, note: priced },
  { name: 'Hugging Face', url: 'https://router.huggingface.co/v1', keys: 'https://huggingface.co/settings/tokens', looks: /^hf_/, note: priced },
  { name: 'SambaNova', url: 'https://api.sambanova.ai/v1', keys: 'https://cloud.sambanova.ai/apis', looks: null, note: priced },
  { name: 'Fireworks', url: 'https://api.fireworks.ai/inference/v1', keys: 'https://app.fireworks.ai', looks: /^fw_/, note: priced },
  { name: 'DeepInfra', url: 'https://api.deepinfra.com/v1/openai', keys: 'https://deepinfra.com/dash/api_keys', looks: null, note: priced },
  { name: 'Kimi', url: 'https://api.moonshot.ai/v1', keys: 'https://platform.moonshot.ai/console/api-keys', looks: null, note: priced },
  { name: 'Qwen', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', keys: 'https://modelstudio.console.alibabacloud.com', looks: null, note: priced },
  { name: 'FreeLLMAPI', url: Platform.OS === 'web' ? 'http://127.0.0.1:31415/v1' : 'http://127.0.0.1:3001/v1', keys: 'https://github.com/tashfeenahmed/freellmapi', looks: null, note: Platform.OS === 'web' ? t2('شغّل FreeLLMAPI على الكمبيوتر ده، وحط المفتاح اللي بيديهولك.', 'Run FreeLLMAPI on this computer and paste the key it gives you.') : t2('لازم FreeLLMAPI يكون شغال على الموبايل نفسه (مثلاً بتطبيق Termux).', 'FreeLLMAPI must run on this same phone, for example in Termux.') },
]
const other = 'other'
/** The way to a first key, for someone who has never made one. */
const steps = (name: string) => ({
  Gemini: t('1. اضغط "هات مفتاح" وادخل بحساب جوجل بتاعك.\n2. وافق على الشروط، واضغط Create API key.\n3. انسخ المفتاح (بيبدأ بـ AIza أو AQ).\n4. ارجع هنا، حطه في خانة المفتاح، واضغط "جرّب الاتصال واحفظ".', '1. Press "Get a key" and sign in with Google.\n2. Accept the terms and press Create API key.\n3. Copy the key (it starts with AIza or AQ).\n4. Come back, paste it below and press "Test and save".'),
  Groq: t('1. اضغط "هات مفتاح" واعمل حساب بإيميلك.\n2. اضغط Create API Key واكتب أي اسم.\n3. انسخ المفتاح (بيبدأ بـ gsk) لأنه بيظهر مرة واحدة.\n4. حطه هنا واضغط "جرّب الاتصال واحفظ".', '1. Press "Get a key" and sign up.\n2. Press Create API Key and give it any name.\n3. Copy the key (it starts with gsk): it is shown once.\n4. Paste it here and press "Test and save".'),
  OpenRouter: t('1. اضغط "هات مفتاح" واعمل حساب.\n2. اضغط Create Key واكتب أي اسم.\n3. انسخ المفتاح (بيبدأ بـ sk-or) لأنه بيظهر مرة واحدة.\n4. حطه هنا واضغط "جرّب الاتصال واحفظ".', '1. Press "Get a key" and sign up.\n2. Press Create Key and give it any name.\n3. Copy the key (it starts with sk-or): it is shown once.\n4. Paste it here and press "Test and save".'),
  Cohere: t('1. اضغط "هات مفتاح" واعمل حساب.\n2. من API Keys خد مفتاح Trial (المجاني).\n3. انسخ المفتاح وحطه هنا.\n4. اضغط "جرّب الاتصال واحفظ". مش محتاج تكتب عنوان ولا اسم نموذج.', '1. Press "Get a key" and sign up.\n2. Under API Keys, take the free Trial key.\n3. Copy it and paste it here.\n4. Press "Test and save". No address or model name is needed.'),
} as Record<string, string>)[name]

export default function Provider() {
  const { id } = useLocalSearchParams<{ id?: string }>(), client = useQueryClient()
  const all = useApi<{ id: string; name: string; base_url: string; model: string; auto: number }[]>('/providers').data, old = all?.find(p => p.id === id)
  const [newId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const [f, set] = useState({ name: old?.name ?? 'Gemini', baseUrl: old?.base_url ?? presets[0].url, apiKey: '', model: old?.model ?? '' }), [auto, setAuto] = useState(old?.auto ?? 1)
  const [models, setModels] = useState<string[]>([]), [failed, setFailed] = useState(false), [whole, setWhole] = useState(false), [loading, setLoading] = useState(false)
  const key = useApi<{ id: string; refused: boolean; resting: number | null }[]>('/keys').data?.find(k => k.id === id)
  const preset = presets.find(p => p.url === f.baseUrl)
  const on = (k: keyof typeof f) => (v: string) => set(p => ({ ...p, [k]: v }))
  const custom = !preset, host = f.baseUrl.replace(/^.*:\/\/|[/:?].*$/g, '').replace(/^(www|api)\./, ''), name = f.name.trim() || host
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const leave = async () => { await client.invalidateQueries(); router.back() }
  const address = () => ({ baseUrl: f.baseUrl.trim(), ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}) })
  // Beside the rest: a press on Save also leaves the field, and must not be lost.
  const load = async () => { setLoading(true); setError(''); try {
    const got = await api<{ baseUrl: string; models: string[] }>('POST', '/providers/models', { ...(id ? { id } : {}), ...address() })
    setModels(got.models); set(p => ({ ...p, baseUrl: got.baseUrl, model: got.models.includes(p.model) || auto ? p.model : got.models[0] ?? p.model }))
  } catch (e) { setError(o => o || (e as Error).message) } setLoading(false) }
  // Asked for when a field is left, never while typing: half an address may be somebody else's.
  const ready = () => { if (custom && !busy && !loading && !models.length && f.apiKey.trim() && /[a-z0-9]\.[a-z]|localhost|127\.0/i.test(f.baseUrl)) load() }
  const pickModel = (v: string) => { set(p => ({ ...p, model: v })); if ((custom || failed) && v) setAuto(0) }
  const near = models.includes(f.model) ? models : models.filter(m => m.toLowerCase().includes(f.model.trim().toLowerCase()))
  const typed = (v: string) => { const p = id || (custom && f.baseUrl) ? undefined : presets.find(x => x.looks?.test(v.trim())); setModels([]); set(f => ({ ...f, apiKey: v, ...(p && p.url !== f.baseUrl ? { name: p.name, baseUrl: p.url, model: '' } : {}) })) }
  // A second key for the same provider gets a number, so the two can be told apart.
  const label = (n: string) => { const taken = new Set(all?.map(p => p.name)); let name = n; for (let i = 2; taken.has(name); i++) name = `${n} ${i}`; return name }
  const save = (untested: boolean) => act('save', async () => {
    try { await api('POST', '/providers', { id: id ?? newId, name: id ? name : label(name), model: auto && !id && !custom && !failed ? '' : f.model.trim(), auto: !!auto, untested, ...address() }) } catch (e) { setFailed(true); throw e }
    await leave()
  })
  const local = preset?.name === 'FreeLLMAPI'
  return <Screen copy back title={t('توصيل المساعد', 'Connect the assistant')} footer={<>{error ? <Note bad text={error} /> : null}<Button icon="link" busy={busy === 'save'} disabled={!!busy || !name || !f.baseUrl.trim() || (!id && !f.apiKey.trim()) || (!auto && !f.model.trim())} title={busy === 'save' ? t('بجرب الاتصال...', 'Testing the connection...') : t('جرّب الاتصال واحفظ', 'Test and save')}
      onPress={() => save(false)} /></>}>
    {id ? null : <Chips value={preset?.name ?? other} onChange={v => { if (v === 'more') return setWhole(true); const p = presets.find(x => x.name === v); setModels([]); setError(''); setFailed(false); setAuto(1); set({ name: p?.name ?? '', baseUrl: p?.url ?? '', apiKey: '', model: '' }) }} items={[...presets.filter((p, i) => whole || i < 5 || p.name === 'FreeLLMAPI' || p.name === preset?.name).map(p => ({ v: p.name, label: p.name })), { v: other, label: t('غيره', 'Other') }, ...(whole ? [] : [{ v: 'more', label: t('اختيارات أكتر…', 'More choices…') }])]} />}
    {all && !all.length && !id ? <Note text={t('أول مرة؟ ابدأ بـ Gemini: مجاني وبيشوف الصور والفيديو. مش محتاج تدفع حاجة ولا تكتب بيانات بنك.', 'First time? Start with Gemini: free, and it sees pictures and video. No payment or bank details are needed.')} /> : null}
    {preset && !id ? <><T dim>{preset.note()}</T>{steps(preset.name) ? <Card><T style={{ lineHeight: 28 }}>{steps(preset.name)}</T></Card> : null}
      <Button kind="soft" icon="open-outline" title={local ? t('افتح صفحة FreeLLMAPI', 'Open the FreeLLMAPI page') : t('هات مفتاح', 'Get a key')} onPress={() => { Linking.openURL(preset.keys) }} /></> : null}
    {custom || id ? <Field label={t('الاسم', 'Name')} placeholder={host} value={f.name} onChangeText={on('name')} /> : null}
    {!preset || local ? <Field ltr label={t('العنوان', 'Address')} hint={t('عنوان أي خدمة متوافقة مع OpenAI. لازم https، إلا لو شغالة على نفس الجهاز.', 'The address of any OpenAI-compatible service. It must be https unless it runs on this device.')} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://api.example.com/v1" value={f.baseUrl} onChangeText={v => { on('baseUrl')(v); setModels([]) }} onBlur={ready} /> : null}
    <Field ltr label={t('المفتاح', 'API key')} secureTextEntry autoCapitalize="none" placeholder={id ? '••••••••' : ''} value={f.apiKey} onChangeText={typed} onBlur={ready} />
    {<><T w={500} size={14}>{t('مين يرد؟', 'Who answers?')}</T><Chips value={auto} onChange={setAuto} items={[{ v: 1, label: t('الأنسب لكل مهمة', 'Best for each task') }, { v: 0, label: t('اختيار ثابت', 'Always the same') }]} /></>}
    {!auto || custom || failed ? <Field ltr label={t('الاسم في الموقع', 'Name on the site')} hint={!custom ? undefined : loading ? t('بجيب القايمة...', 'Getting the list...') : models.length ? t(`لقيت ${models.length} اختيار. سيبها فاضية والوكيل يختار الأنسب، أو اختار واحد من تحت.`, `Found ${models.length}. Leave this empty for the best one each time, or choose one below.`) : t('القايمة بتيجي لوحدها بعد العنوان والمفتاح. لو ما جاتش، اكتب الاسم زي ما هو في موقع الخدمة.', 'The list comes by itself after the address and key. If it does not, type the name as the service writes it.')} autoCapitalize="none" autoCorrect={false} value={f.model} onChangeText={pickModel} /> : null}
    {models.length > 1 && (!auto || custom || failed) ? <Chips value={f.model} onChange={pickModel} items={near.slice(0, 24).map(m => ({ v: m, label: m }))} /> : null}
    {!models.length && (!auto || custom || failed) && (id || f.apiKey) ? <Button kind="soft" disabled={!!busy} busy={loading} title={t('اعرض المتاح', 'Show what is available')} onPress={load} /> : null}
    {failed && f.model.trim() ? <Button kind="soft" icon="save-outline" disabled={!!busy} title={t('احفظه من غير تجربة', 'Save it without a test')} onPress={() => save(true)} /> : null}
    {key?.refused || key?.resting ? <Button kind="soft" icon="refresh" busy={busy === 'reset'} title={t('جرّب المفتاح ده تاني دلوقتي', 'Try this key again now')} onPress={() => act('reset', async () => { await api('POST', `/keys/${id}/reset`); await leave() })} /> : null}
    {id ? <Button kind="bad" busy={busy === 'del'} title={t('حذف المفتاح', 'Delete this key')} onPress={() => act('del', async () => { await api('DELETE', `/providers/${id}`); await leave() })} /> : null}
  </Screen>
}
