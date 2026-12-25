import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { Button, Card, Icon, Note, Row, T, useColors } from './ui'

/** What to do about a stop, in one line, told from what went wrong. */
const advice = (e: string) => /وصّل المساعد|متوقف مؤقتاً/.test(e) ? { text: '', keys: true }
  : /مش متاح من بلدك/.test(e) ? { text: t('اقفل الـ VPN وجرّب تاني.', 'Turn off the VPN and try again.'), keys: true }
  : { text: t('كمّل من مكان ما وقفت. لو اتكررت، اكتب الطلب بشكل أبسط.', 'Go on from where it stopped. If it happens again, ask in simpler words.'), keys: false }

/** A stop, its reason, what to do, and a button that keeps the work already done. */
export function Trouble({ task, error, stopped }: { task: string; error: string | null; stopped?: boolean }) {
  const client = useQueryClient(), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), a = advice(error ?? '')
  return <>
    {stopped ? <T dim>{t('وقّفت دي بنفسك.', 'You stopped this.')}</T> : <Note bad text={`${error ?? t('معلش، الرد ما اكتملش.', 'Sorry, the answer did not finish.')}${a.text ? `\n${a.text}` : ''}`} />}
    {bad ? <Note bad text={bad} /> : null}
    <Row><Button style={{ flex: 1 }} icon="play" busy={busy} disabled={busy} title={t('كمّل من مكان ما وقفت', 'Go on from there')} onPress={async () => { setBusy(true); setBad(''); try { await api('PATCH', `/tasks/${task}`, { action: 'resume' }); await client.invalidateQueries() } catch (e) { setBad((e as Error).message) } setBusy(false) }} />
      {a.keys && !stopped ? <Button style={{ flex: 1 }} kind="soft" icon="settings-outline" title={t('الإعدادات', 'Settings')} onPress={() => router.push('/settings')} /> : null}</Row>
  </>
}
/** Why a task is waiting and when it goes on by itself. */
export function Waiting({ status }: { status: string }) {
  const c = useColors(), rest = status === 'waiting_quota'
  if (!rest && status !== 'waiting_network') return null
  return <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><Row><Icon name={rest ? 'time-outline' : 'cloud-offline-outline'} color={c.warn} /><T w={500} color={c.warn} style={{ flex: 1 }}>{rest ? t('الاتصال بالمساعد متوقف مؤقتاً، جرّب بعد شوية.', 'The assistant cannot be reached for now. Try again in a while.') : t('مفيش إنترنت', 'No internet')}</T></Row>
    <T size={14}>{rest ? t('طلبك محفوظ، وهيكمل لوحده.', 'Your request is saved and goes on by itself.') : t('هكمل لوحدي من نفس المكان أول ما النت يرجع.', 'I will go on by myself from the same place when it returns.')}</T>
    <Button kind="soft" icon="cloud-offline-outline" title={t('اللي شغال من غير إنترنت', 'What works without internet')} onPress={() => router.push('/offline')} /></Card>
}
