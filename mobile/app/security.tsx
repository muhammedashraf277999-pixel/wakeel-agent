import { useState } from 'react'
import { Button, Card, Chips, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'
import { changeLock, useLockSetting } from '../lib/lock'

const names = (): Record<string, string> => ({
  login: t('تسجيل دخول', 'Signed in'), login_failed: t('محاولة دخول فاشلة', 'Failed sign-in'), logout: t('تسجيل خروج', 'Signed out'), refresh_reuse: t('جلسة مشبوهة اتقفلت', 'Suspicious session closed'), session_revoked: t('قفل جلسة جهاز', 'Device signed out'),
  task_created: t('مهمة جديدة', 'Task created'), task_updated: t('تعديل مهمة', 'Task edited'), task_deleted: t('حذف مهمة', 'Task deleted'), task_run: t('تشغيل مهمة', 'Task run'), task_cancel: t('إيقاف مهمة', 'Task stopped'),
  tool_installed: t('تثبيت أداة', 'Tool installed'), tool_removed: t('إزالة أداة', 'Tool removed'), tool_mode: t('تغيير صلاحية أداة', 'Tool permission changed'), tool_approved: t('موافقة على أداة', 'Tool allowed'), tool_rejected: t('رفض أداة', 'Tool refused'),
  file_uploaded: t('رفع ملف', 'File uploaded'), file_downloaded: t('تنزيل ملف', 'File downloaded'), file_deleted: t('حذف ملف', 'File deleted'), provider_saved: t('حفظ مزود النموذج', 'Provider saved'), provider_deleted: t('حذف مزود النموذج', 'Provider deleted'),
  agent_created: t('وكيل جديد', 'Agent created'), agent_updated: t('تعديل وكيل', 'Agent edited'), agent_deleted: t('حذف وكيل', 'Agent deleted'), telegram_linked: t('ربط تيليجرام', 'Telegram linked'), telegram_unlinked: t('فك ربط تيليجرام', 'Telegram unlinked'),
})
const risky = ['login_failed', 'refresh_reuse']
export default function Security() {
  const c = useColors(), lock = useLockSetting()
  const sessions = useApi<{ id: string; current: boolean; last_seen: string; device: string; ip: string }[]>('/sessions')
  const log = useApi<{ id: string; action: string; ip: string | null; created_at: string }[]>('/activity')
  const [error, setError] = useState(''), [busy, setBusy] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  return <Screen back title={t('الأمان', 'Security')} onRefresh={() => { sessions.refetch(); log.refetch() }}>
    {error ? <Note bad text={error} /> : null}
    <T w={700}>{t('قفل التطبيق', 'App lock')}</T>
    <Card><T dim>{t('يفتح ببصمتك أو رقم الموبايل السري، ويمنع تصوير الشاشة وظهور محتواه في التطبيقات الأخيرة.', 'Opens with your fingerprint or phone PIN, and blocks screenshots and the recent-apps preview.')}</T>
      <Chips value={lock ? 1 : 0} onChange={v => act('lock', () => changeLock(!!v))} items={[{ v: 1, label: t('شغال', 'On') }, { v: 0, label: t('مقفول', 'Off') }]} /></Card>
    <T w={700}>{t('الأجهزة المفتوح عليها حسابك', 'Signed-in devices')}</T>
    {sessions.isLoading ? <Skeleton rows={1} /> : sessions.data?.map(s => <Card key={s.id}><Row><Icon name="phone-portrait-outline" color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{s.device?.match(/\((.+)\)/)?.[1] ?? t('جهاز غير معروف', 'Unknown device')}</T>{s.current ? <T size={13} color={c.accent}>{t('الجهاز ده', 'This device')}</T> : null}</Row>
      <T size={13} dim>{when(s.last_seen)} · {s.ip}</T>
      {s.current ? null : <Button kind="bad" busy={busy === s.id} title={t('اقفل الجلسة دي', 'Sign this device out')} onPress={() => act(s.id, async () => { await api('DELETE', `/sessions/${s.id}`); await sessions.refetch(); await log.refetch() })} />}</Card>)}
    <T w={700}>{t('سجل النشاط', 'Activity')}</T>
    <Card style={{ gap: 14 }}>{log.data?.slice(0, 40).map(a => <Row key={a.id}><Icon size={16} name={risky.includes(a.action) ? 'warning' : 'checkmark-circle-outline'} color={risky.includes(a.action) ? c.bad : c.dim} />
      <T size={14} color={risky.includes(a.action) ? c.bad : undefined} style={{ flex: 1 }}>{names()[a.action] ?? a.action}</T><T size={12} dim>{when(a.created_at)}</T></Row>)}</Card>
  </Screen>
}
