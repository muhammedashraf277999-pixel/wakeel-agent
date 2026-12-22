import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'
import { Button, Card, Icon, Note, Row, T, useColors } from './ui'

type Key = { id: string; name: string; refused: boolean; resting: number | null }
/** What to do about a stop, in one line, told from what went wrong. */
const advice = (e: string) => /من غير مفتاح|اربط نموذج|كل المفاتيح مرفوضة|المفتاح مرفوض/.test(e) ? { text: t('الحل: افتح المفاتيح، وصلّح المرفوض أو ضيف مفتاح جديد.', 'Fix: open your keys, repair the refused one or add another.'), keys: true }
  : /الحصة|حصص/.test(e) ? { text: t('الحل: استنى الحصة ترجع، أو ضيف مفتاح مجاني تاني علشان ما تقفش.', 'Fix: wait for the quota to return, or add another free key.'), keys: true }
  : /too large|كبيرة على|context|413/i.test(e) ? { text: t('الحل: الطلب كبير على المفتاح ده. قسّمه، أو ضيف مفتاح Gemini لأن حده أكبر.', 'Fix: the request is too big for this key. Split it, or add a Gemini key, which takes more.'), keys: true }
  : /مش متاح من بلدك/.test(e) ? { text: t('الحل: اقفل الـ VPN أو استخدم مفتاح من موقع تاني.', 'Fix: turn off the VPN or use a key from another site.'), keys: true }
  : /بيشوف الصور/.test(e) ? { text: t('الحل: مفتاح Gemini المجاني بيشوف الصور والفيديو.', 'Fix: the free Gemini key sees pictures and video.'), keys: true }
  : { text: t('الحل: كمّل من مكان ما وقفت. لو اتكررت، اكتب الطلب بشكل أبسط.', 'Fix: go on from where it stopped. If it happens again, ask in simpler words.'), keys: false }

/** A stop, its reason, what to do, and a button that keeps the work already done. */
export function Trouble({ task, error, stopped }: { task: string; error: string | null; stopped?: boolean }) {
  const client = useQueryClient(), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), a = advice(error ?? '')
  return <>
    {stopped ? <T dim>{t('وقّفت دي بنفسك.', 'You stopped this.')}</T> : <Note bad text={`${error ?? t('الرد ما اكتملش', 'No answer came')}\n${a.text}`} />}
    {bad ? <Note bad text={bad} /> : null}
    <Row><Button style={{ flex: 1 }} icon="play" busy={busy} disabled={busy} title={t('كمّل من مكان ما وقفت', 'Go on from there')} onPress={async () => { setBusy(true); setBad(''); try { await api('PATCH', `/tasks/${task}`, { action: 'resume' }); await client.invalidateQueries() } catch (e) { setBad((e as Error).message) } setBusy(false) }} />
      {a.keys && !stopped ? <Button style={{ flex: 1 }} kind="soft" icon="key" title={t('المفاتيح', 'Keys')} onPress={() => router.push('/settings')} /> : null}</Row>
  </>
}
/** Why a task is waiting and when it goes on by itself. */
export function Waiting({ status }: { status: string }) {
  const c = useColors(), quota = status === 'waiting_quota', keys = useApi<Key[]>('/keys', quota ? 10_000 : undefined).data ?? [], back = keys.flatMap(k => (k.resting ? [k.resting] : []))
  if (!quota && status !== 'waiting_network') return null
  return <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><Row><Icon name={quota ? 'battery-charging-outline' : 'cloud-offline-outline'} color={c.warn} /><T w={500} color={c.warn} style={{ flex: 1 }}>{quota ? t('المفاتيح المجانية خلصت حصتها دلوقتي', 'The free keys are used up for now') : t('مفيش إنترنت', 'No internet')}</T></Row>
    <T size={14}>{quota ? `${t('هكمل لوحدي من نفس المكان', 'I will go on by myself from the same place')}${back.length ? ` ${t('حوالي', 'around')} ${when(Math.min(...back))}` : ''}. ${t('مفتاح مجاني من موقع تاني يخليني أكمل حالاً.', 'A free key from another site lets me go on right away.')}` : t('هكمل لوحدي من نفس المكان أول ما النت يرجع.', 'I will go on by myself from the same place when it returns.')}</T>
    {quota ? <Button kind="soft" icon="add" title={t('إضافة مفتاح', 'Add key')} onPress={() => router.push('/provider')} /> : null}
    <Button kind="soft" icon="cloud-offline-outline" title={t('اللي شغال من غير إنترنت', 'What works without internet')} onPress={() => router.push('/offline')} /></Card>
}
