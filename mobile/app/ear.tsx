import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Note, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { pickBytes } from '../lib/transfer'
import { manualStop, record, stopListening } from '../lib/voice'

type State = { can: boolean; ready: boolean; size: number; going: { done: number; total: number } | null; error: string; first: boolean }
/** Egyptian speech turned into words on the device, once its files have been downloaded. */
export default function Ear() {
  const c = useColors(), q = useApi<State>('/ear', d => (d?.going ? 1000 : false)), d = q.data, mb = Math.round((d?.size ?? 0) / 1e6), [busy, setBusy] = useState(''), [error, setError] = useState(''), [text, setText] = useState<string | null>(null)
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const state = (method: 'POST' | 'DELETE') => act('state', async () => { await api(method, '/ear', method === 'POST' ? {} : undefined); setText(null); await q.refetch() })
  const hear = async (f: { name: string; data: Uint8Array } | null) => { if (!f) return; setBusy('hear'); setText(null); setText((await api<{ text: string }>('POST', '/ear/hear', { data: f.data })).text) }
  const part = d?.going ? Math.min(1, d.going.done / d.going.total) : 0
  return <Screen back title={t('فهم الصوت من غير نت', 'Speech without internet')}>
    <T dim>{t('موديل صغير متدرب على كلام المصريين، بيحول صوتك لكلام مكتوب على جهازك. الصوت ما بيطلعش بره الجهاز، ومن غير مفتاح ولا حصة.', 'A small model trained on Egyptian speech that writes what you say on your device. The sound never leaves it, and no key or quota is used.')}</T>
    {error || q.error || d?.error ? <Note bad text={error || q.error?.message || d!.error} /> : null}
    {!d ? q.error ? null : <Skeleton rows={2} /> : !d.can ? <Note bad text={t('مش متاح على الجهاز ده', 'Not available on this device')} />
      : d.going ? <Card style={{ gap: 12 }}><T w={700}>{t(`بيتحمل: ${Math.round(d.going.done / 1e6)} من ${Math.round(d.going.total / 1e6)} ميجا`, `Downloading: ${Math.round(d.going.done / 1e6)} of ${Math.round(d.going.total / 1e6)} MB`)}</T>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft }}><View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${part * 100}%` }} /></View>
        <T size={13} dim>{t('تقدر تسيب الشاشة دي. لو النت قطع، دوس تحميل تاني وهيكمل من مكانه.', 'You can leave this screen. If the connection drops, press download again and it goes on from there.')}</T><Button kind="soft" busy={busy === 'state'} title={t('إلغاء التحميل', 'Cancel the download')} onPress={state('DELETE')} /></Card>
        : !d.ready ? <Card style={{ gap: 12 }}><T w={700}>{t('يتحمل مرة واحدة', 'Downloaded once')}</T><T size={14}>{t(`حجمه ${mb} ميجا ومجاني، فالأحسن على واي فاي. كل ملف بيتراجع إنه الأصلي قبل ما يشتغل.`, `${mb} MB and free, best on Wi-Fi. Each file is checked to be the original before it runs.`)}</T>
          <Button icon="cloud-download-outline" busy={busy === 'state'} disabled={!!busy} title={t(`حمّل (${mb} ميجا)`, `Download (${mb} MB)`)} onPress={state('POST')} /></Card>
          : <><Card style={{ gap: 12 }}><T w={700}>{t('جرّبه', 'Try it')}</T>
            {busy === 'rec' && manualStop ? <Button icon="stop" kind="bad" title={t('خلصت كلام', 'Done talking')} onPress={() => stopListening()} />
              : <Button icon="mic" busy={busy === 'rec'} disabled={!!busy} title={t('سجّل صوتك', 'Record your voice')} onPress={act('rec', async () => { const data = await record(); await hear(data && { name: 'voice', data }) })} />}
            <Button kind="soft" icon="document-attach-outline" busy={busy === 'hear'} disabled={!!busy} title={t('افتح تسجيل من الجهاز', 'Open a recording')} onPress={act('file', async () => hear(await pickBytes()))} />
            {text === null ? null : <T selectable>{text || t('ما سمعتش كلام في التسجيل ده', 'No words heard in this recording')}</T>}</Card>
            <T w={700}>{t('يشتغل إمتى؟', 'When is it used?')}</T>
            <Chips value={d.first ? 1 : 0} onChange={v => act('first', async () => { await api('POST', '/ear/first', { first: !!v }); await q.refetch() })()} items={[{ v: 0, label: t('لما النت أو الحصة تقف', 'When the internet or quota is out') }, { v: 1, label: t('دايماً', 'Always') }]} />
            <T size={14} dim>{d.first ? t('كل التسجيلات والاجتماعات بتتفهم على الجهاز.', 'All recordings and meetings are understood on the device.') : t('الموديلات الكبيرة أدق، فبيستخدمها الأول ولو وقفت يكمل على الجهاز.', 'The large models are more exact, so they come first and the device takes over when they stop.')}</T>
            <Button kind="soft" icon="trash-outline" disabled={!!busy} title={t(`امسحه (${mb} ميجا)`, `Remove it (${mb} MB)`)} onPress={state('DELETE')} /></>}
    <T size={13} dim>{t('بيكتب من غير علامات ترقيم، وممكن يغلط في الأسماء والكلام الإنجليزي، فراجع الأرقام المهمة. التسجيل لحد 20 دقيقة.', 'It writes without punctuation and may miss names and English words, so check important numbers. Recordings up to 20 minutes.')}</T>
    <T size={13} dim>{t('الموديل: Midad من Ehab Negm، برخصة CC BY 4.0.', 'Model: Midad by Ehab Negm, CC BY 4.0.')}</T>
  </Screen>
}
