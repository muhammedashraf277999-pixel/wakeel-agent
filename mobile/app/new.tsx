import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { Button, Card, Chips, Field, Note, Row, Screen, T } from '../components/ui'
import { asFile, Kinds, type Kind } from '../components/saveas'
import { TimeField } from '../components/time'
import { Mic } from '../components/voice'
import { api, useApi, uuidv7 } from '../lib/api'
import { dayName, t } from '../lib/i18n'
import { pickAndUpload, pickPhoto } from '../lib/transfer'

export default function New() {
  const client = useQueryClient()
  const agents = useApi<{ id: string; name: string }[]>('/agents')
  const [id] = useState(uuidv7) // one id for this form, so pressing send twice creates one task
  const from = useLocalSearchParams<{ prompt?: string; mode?: 'now' | 'daily'; after?: string; afterTitle?: string; talk?: string; photo?: string }>()
  const [prompt, setPrompt] = useState(from.prompt ?? ''), [mode, setMode] = useState<'now' | 'once' | 'daily' | 'weekly' | 'watch'>(from.mode ?? 'now'), [every, setEvery] = useState(3)
  const [time, setTime] = useState('08:00'), [offset, setOffset] = useState(1), [day, setDay] = useState(new Date().getDay())
  const [agent, setAgent] = useState(''), [telegram, setTelegram] = useState(1), [each, setEach] = useState(0), [kind, setKind] = useState<Kind>('')
  const [busy, setBusy] = useState<'send' | 'file' | null>(null), [error, setError] = useState(''), [images, setImages] = useState<{ id: string; name: string }[]>(() => { try { return from.photo ? [JSON.parse(from.photo)] : [] } catch { return [] } })
  const hm = time.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
  const at = () => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(+hm![1], +hm![2], 0, 0); return d }
  // Written one under the other, they can run as separate tasks at the same time.
  const lines = prompt.split('\n').map(s => s.replace(/^\s*(?:[-*•]|[\d٠-٩]+[.)-])\s*/, '').trim()).filter(s => s.length > 3).slice(0, 10), several = mode === 'now' && !from.after && !images.length && lines.length > 1
  const [ids] = useState(() => Array.from({ length: 10 }, uuidv7))
  const send = async () => {
    setError('')
    if (several && each) { setBusy('send'); try { for (const [i, s] of lines.entries()) await api('POST', '/tasks', { id: ids[i], prompt: s + asFile(kind), telegram: !!telegram, ...(agent ? { agentId: agent } : {}) }); client.invalidateQueries(); router.back() } catch (e) { setError((e as Error).message); setBusy(null) } return }
    if (mode !== 'now' && mode !== 'watch' && !hm) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
    if (mode === 'once' && at() < new Date()) return setError(t('الموعد ده فات', 'That time has passed'))
    setBusy('send')
    try {
      await api('POST', '/tasks', { id, prompt: (prompt.trim() || t('اشرح اللي في الصورة، ولو فاتورة أو مستند طلّع بياناته المهمة.', 'Explain the picture. If it is an invoice or document, list its key data.')) + asFile(kind), ...(images.length ? { images: images.map(i => i.id) } : {}), telegram: !!telegram,
        ...(from.after ? { after: from.after } : {}), ...(mode === 'watch' ? { watch: true, cron: every === 24 ? `${new Date().getMinutes()} ${new Date().getHours()} * * *` : `${new Date().getMinutes()} */${every} * * *` } : {}),
        ...(agent ? { agentId: agent } : {}), ...(mode === 'once' ? { runAt: +at() } : {}),
        ...(mode === 'daily' ? { cron: `${+hm![2]} ${+hm![1]} * * *` } : mode === 'weekly' ? { cron: `${+hm![2]} ${+hm![1]} * * ${day}` } : {}) })
      client.invalidateQueries()
      router.back()
    } catch (e) { setError((e as Error).message); setBusy(null) }
  }
  const attach = async () => {
    setBusy('file'); setError('')
    try { const name = await pickAndUpload(); if (name) { setPrompt(p => `${p}${p ? '\n' : ''}${t('الملف', 'File')}: ${name}`); client.invalidateQueries({ queryKey: ['/files'] }) } } catch (e) { setError((e as Error).message) }
    setBusy(null)
  }
  const photo = async (camera: boolean) => {
    setBusy('file'); setError('')
    try { const p = await pickPhoto(camera); if (p) setImages(a => [...a, p].slice(-5)) } catch (e) { setError((e as Error).message) }
    setBusy(null)
  }
  return <Screen back title={t('مهمة جديدة', 'New task')} footer={<Button icon="send" busy={busy === 'send'} disabled={(!prompt.trim() && !images.length) || !!busy} title={mode === 'now' ? t('نفّذ دلوقتي', 'Run now') : t('احفظ الموعد', 'Schedule')} onPress={send} />}>
    <Field multiline label={t('عايز الوكيل يعمل إيه؟', 'What should the agent do?')} placeholder={t('ابحث عن أرخص 3 تذاكر طيران للرياض الأسبوع الجاي ورتبهم في جدول', 'Find the 3 cheapest flights to Riyadh next week and put them in a table')} value={prompt} onChangeText={setPrompt} maxLength={20000} />
    <Row><Mic start={from.talk === '1'} onText={s => setPrompt(p => `${p}${p ? ' ' : ''}${s}`)} onError={setError} />
      {Platform.OS === 'web' ? null : <Button style={{ flex: 1 }} kind="soft" icon="camera" disabled={!!busy} title={t('صوّر', 'Camera')} onPress={() => photo(true)} />}
      <Button style={{ flex: 1 }} kind="soft" icon="image" disabled={!!busy} title={t('صورة', 'Picture')} onPress={() => photo(false)} />
      <Button style={{ flex: 1 }} kind="soft" icon="attach" busy={busy === 'file'} disabled={!!busy} title={t('ملف', 'File')} onPress={attach} /></Row>
    {images.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{images.map((i, n) => <Button key={i.id} kind="soft" icon="close" title={t(`صورة ${n + 1}`, `Picture ${n + 1}`)} onPress={() => setImages(a => a.filter(x => x.id !== i.id))} />)}</View> : null}
    {from.after ? <Note text={t(`هتشتغل لوحدها كل ما "${from.afterTitle}" تخلص، وهتاخد نتيجتها.`, `Runs by itself whenever "${from.afterTitle}" finishes, using its result.`)} /> : <><T w={500} size={14}>{t('إمتى؟', 'When?')}</T>
    <Chips value={mode} onChange={setMode} items={[{ v: 'now', label: t('دلوقتي', 'Now') }, { v: 'once', label: t('مرة واحدة', 'Once') }, { v: 'daily', label: t('كل يوم', 'Daily') }, { v: 'weekly', label: t('كل أسبوع', 'Weekly') }, { v: 'watch', label: t('تابع ونبّهني', 'Watch') }]} /></>}
    {mode === 'watch' ? <><T size={13} dim>{t('بيراجع كل فترة، ويكلمك بس لو السعر أو الخبر أو الصفحة اتغيرت.', 'Checks regularly and tells you only when the price, news or page changed.')}</T><Chips value={every} onChange={setEvery} items={[{ v: 1, label: t('كل ساعة', 'Hourly') }, { v: 3, label: t('كل 3 ساعات', 'Every 3 h') }, { v: 6, label: t('كل 6 ساعات', 'Every 6 h') }, { v: 24, label: t('مرة في اليوم', 'Once a day') }]} /></> : null}
    {mode === 'once' ? <Chips value={offset} onChange={setOffset} items={Array.from({ length: 7 }, (_, i) => ({ v: i, label: i === 0 ? t('النهارده', 'Today') : i === 1 ? t('بكرة', 'Tomorrow') : dayName((new Date().getDay() + i) % 7) }))} /> : null}
    {mode === 'weekly' ? <Chips value={day} onChange={setDay} items={[6, 0, 1, 2, 3, 4, 5].map(v => ({ v, label: dayName(v) }))} /> : null}
    {mode !== 'now' && mode !== 'watch' ? <TimeField label={t('الساعة', 'Time')} value={time} onChange={setTime} /> : null}
    {several ? <><T w={500} size={14}>{t(`مكتوب ${lines.length} سطور`, `${lines.length} lines written`)}</T><Chips value={each} onChange={setEach} items={[{ v: 0, label: t('مهمة واحدة', 'One task') }, { v: 1, label: t(`${lines.length} مهام مع بعض`, `${lines.length} tasks at once`) }]} />{each ? <T size={13} dim>{t('كل سطر مهمة لوحدها، وإشعار لما كل واحدة تخلص.', 'Each line is a task of its own, with a notice when each ends.')}</T> : null}</> : null}
    <Kinds value={kind} onChange={setKind} />
    {(agents.data?.length ?? 0) > 1 ? <><T w={500} size={14}>{t('الوكيل', 'Agent')}</T><Chips value={agent || agents.data![0].id} onChange={setAgent} items={agents.data!.map(a => ({ v: a.id, label: a.name }))} /></> : null}
    <T w={500} size={14}>{t('النتيجة توصل فين؟', 'Where should the result go?')}</T>
    <Chips value={telegram} onChange={setTelegram} items={[{ v: 1, label: t('التطبيق وتيليجرام', 'App and Telegram') }, { v: 0, label: t('التطبيق بس', 'App only') }]} />
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
