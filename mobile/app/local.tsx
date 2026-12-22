import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { Button, Card, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

type Local = { here: boolean; running: boolean; memory: number; ready: { name: string; size: number }[]; job: { model: string; share: number; state: 'busy' | 'done' | 'failed'; error: string | null } | null }
const URL = 'http://127.0.0.1:11434/v1'
const models = () => [
  { tag: 'qwen3:4b', gb: 2.5, ram: 8, note: t('للأجهزة العادية: شات وتلخيص وترجمة', 'For ordinary computers: chat, summaries, translation') },
  { tag: 'qwen3:8b', gb: 5.2, ram: 16, note: t('الأنسب: أفهم، وبيستخدم الأدوات', 'Best balance: understands more and uses tools') },
  { tag: 'qwen3:14b', gb: 9.3, ram: 32, note: t('الأقوى: محتاج جهاز قوي', 'The strongest: needs a powerful computer') },
]
/** A model on this computer: no internet, no daily limit, and nothing leaves the machine. */
export default function LocalModel() {
  const c = useColors(), client = useQueryClient(), q = useApi<Local>('/local', d => (d?.job?.state === 'busy' ? 1000 : 5000)), d = q.data, mine = (useApi<{ id: string; base_url: string; model: string }[]>('/providers').data ?? []).filter(p => p.base_url === URL)
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [other, setOther] = useState(''), job = d?.job
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const pull = (tag: string) => act(tag, () => api('POST', '/local', { model: tag }))
  return <Screen back title={t('موديل من غير نت', 'Model without internet')} onRefresh={() => q.refetch()}>
    <Card><Row><Icon name="hardware-chip" color={c.accent} /><T style={{ flex: 1 }}>{t('موديل على الكمبيوتر نفسه: مجاني، من غير حد يومي، وكلامك ما بيخرجش من الجهاز. مستواه أقل وأبطأ من موديلات النت، فالبرنامج بيستخدمه لما حصص المفاتيح تخلص أو النت يقطع.', 'A model on this computer: free, no daily limit, and what you write stays here. It is weaker and slower than online ones, so the app uses it when key quotas run out or the internet drops.')}</T></Row></Card>
    {error ? <Note bad text={error} /> : null}
    {!d ? <Skeleton rows={2} /> : !d.here ? <Note text={t('متاح في نسخة الويندوز بس.', 'Only in the Windows version.')} /> : !d.running ? <Card style={{ gap: 12 }}><T w={700}>{t('أول خطوة: برنامج Ollama', 'First: the Ollama program')}</T><T dim>{t('برنامج مجاني ومفتوح المصدر هو اللي بيشغل الموديل. نزّله من موقعه الرسمي وثبّته وافتحه، وارجع هنا وهيبان لوحده.', 'A free, open-source program that runs the model. Get it from its official site, install and open it, then come back: it shows by itself.')}</T>
      <Button icon="open-outline" title={t('افتح موقع Ollama', 'Open the Ollama site')} onPress={() => { Linking.openURL('https://ollama.com/download/windows') }} /></Card>
      : <>
        {job && job.state !== 'done' ? <Card style={{ gap: 10 }}><Row><T w={700} style={{ flex: 1 }}>{job.model}</T><T>{job.state === 'busy' ? `${Math.round(job.share * 100)}%` : t('ما اكتملش', 'Not finished')}</T></Row>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(job.share * 100) }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${Math.round(job.share * 100)}%`, height: 8, backgroundColor: c.accent }} /></View>
          {job.error ? <><T color={c.bad}>{job.error}</T><Button kind="soft" busy={busy === job.model} disabled={!!busy} title={t('كمّل التنزيل', 'Resume the download')} onPress={() => pull(job.model)} /></> : <T size={13} dim>{t('تقدر تسيب الصفحة، التنزيل مكمل طول ما البرنامج شغال.', 'You can leave this page. It goes on while the app is running.')}</T>}</Card> : null}
        {d.ready.length ? <T w={700}>{t('على جهازك', 'On this computer')}</T> : null}
        {d.ready.map(m => { const p = mine.find(x => x.model === m.name); return <Card key={m.name} style={{ gap: 10 }}><Row><Icon name={p ? 'checkmark-circle' : 'cube'} color={c.accent} /><T w={700} style={{ flex: 1 }}>{m.name.replace('wakeel-', '')}</T><T size={13} dim>{(m.size / 1e9).toFixed(1)} GB</T></Row>
          <Row>{p ? <T dim style={{ flex: 1 }}>{t('شغال مع وكلائك', 'In use by your agents')}</T> : <Button style={{ flex: 1 }} busy={busy === m.name} disabled={!!busy} title={busy === m.name ? t('بجربه، ممكن دقيقة...', 'Trying it, up to a minute...') : t('شغّله', 'Use it')} onPress={() => act(m.name, () => api('POST', '/providers', { id: uuidv7(), name: t('موديل الكمبيوتر', 'This computer'), baseUrl: URL, apiKey: 'local', model: m.name, auto: false }))} />}
            <Button style={{ flex: 1 }} kind="bad" busy={busy === `x${m.name}`} disabled={!!busy} title={t('امسحه', 'Remove')} onPress={() => act(`x${m.name}`, async () => { if (p) await api('DELETE', `/providers/${p.id}`); await api('DELETE', `/local/${m.name}`) })} /></Row></Card> })}
        <T w={700}>{t('نزّل موديل', 'Download a model')}</T><T size={13} dim>{t(`رام جهازك حوالي ${d.memory} جيجا.`, `This computer has about ${d.memory} GB of memory.`)}</T>
        {models().map(m => { const small = d.memory < m.ram * 0.9; return <Card key={m.tag} style={{ gap: 8 }}><Row><T w={700} style={{ flex: 1 }}>{m.tag}</T><T size={13} dim>{m.gb} GB</T></Row><T size={13} dim>{m.note} · {t(`رام ${m.ram} جيجا`, `${m.ram} GB memory`)}</T>{small ? <T size={13} color={c.warn}>{t('جهازك أقل من المطلوب، هيبقى بطيء أو يقف.', 'Your computer has less than it needs: it may be slow or stop.')}</T> : null}
          <Button kind="soft" icon="download-outline" disabled={!!busy || job?.state === 'busy'} busy={busy === m.tag} title={t('نزّله', 'Download')} onPress={() => pull(m.tag)} /></Card> })}
        <Field ltr autoCapitalize="none" label={t('أو اسم موديل تاني من ollama.com', 'Or another model from ollama.com')} placeholder="gemma3:4b" value={other} onChangeText={setOther} maxLength={100} />
        {other.trim() ? <Button kind="soft" disabled={!!busy || job?.state === 'busy'} title={t('نزّله', 'Download')} onPress={() => pull(other.trim())} /> : null}
      </>}
  </Screen>
}
