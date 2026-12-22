import { useState } from 'react'
import { Platform } from 'react-native'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, T, useColors } from '../components/ui'
import { api, removeAccount, useApi } from '../lib/api'
import { pickBytes, saveBytes } from '../lib/transfer'
import { t, when } from '../lib/i18n'
import { changeLock, useLockSetting } from '../lib/lock'

const names = (): Record<string, string> => ({
  account_created: t('إنشاء الحساب', 'Account created'), login: t('تسجيل دخول', 'Signed in'), logout: t('تسجيل خروج', 'Signed out'), password_changed: t('تغيير كلمة المرور', 'Password changed'),
  task_created: t('مهمة جديدة', 'Task created'), task_deleted: t('حذف مهمة', 'Task deleted'), task_resume: t('استكمال مهمة', 'Task resumed'), library_exported: t('تصدير من المكتبة', 'Library export'), task_run: t('تشغيل مهمة', 'Task run'), task_cancel: t('إيقاف مهمة', 'Task stopped'),
  tool_installed: t('تثبيت أداة', 'Tool installed'), tool_removed: t('إزالة أداة', 'Tool removed'), tool_mode: t('تغيير صلاحية أداة', 'Tool permission changed'), tool_approved: t('موافقة على أداة', 'Tool allowed'), tool_rejected: t('رفض أداة', 'Tool refused'),
  file_uploaded: t('إضافة ملف', 'File added'), file_downloaded: t('فتح ملف', 'File opened'), file_deleted: t('حذف ملف', 'File deleted'), provider_saved: t('حفظ مزود النموذج', 'Provider saved'), provider_deleted: t('حذف مزود النموذج', 'Provider deleted'), search_key: t('مفتاح البحث', 'Search key'),
  folder_chosen: t('اختيار فولدر', 'Folder chosen'), folder_removed: t('إلغاء الفولدر', 'Folder removed'), change_undone: t('تراجع عن تعديل', 'Change undone'), mail_linked: t('ربط Gmail', 'Gmail linked'), mail_unlinked: t('فك ربط Gmail', 'Gmail unlinked'), calendar_linked: t('ربط التقويم', 'Calendar linked'), calendar_unlinked: t('فك ربط التقويم', 'Calendar unlinked'),
  sync_linked: t('ربط جهاز للمزامنة', 'Device linked for sync'), sync_unlinked: t('فك ربط جهاز', 'Device unlinked'), backup_made: t('نسخة احتياطية', 'Backup made'), backup_restored: t('استرجاع نسخة احتياطية', 'Backup restored'), apps_allowed: t('تغيير التطبيقات المسموحة', 'Allowed apps changed'), saved_task: t('حفظ في القائمة الثابتة', 'Saved to list'), agent_saved: t('حفظ وكيل', 'Agent saved'), agent_deleted: t('حذف وكيل', 'Agent deleted'), telegram_linked: t('ربط تيليجرام', 'Telegram linked'), telegram_unlinked: t('فك ربط تيليجرام', 'Telegram unlinked'),
})
export default function Security() {
  const c = useColors(), lock = useLockSetting()
  const log = useApi<{ id: string; action: string; at: number }[]>('/activity')
  const [error, setError] = useState(''), [busy, setBusy] = useState(''), [said, setSaid] = useState('')
  const [f, set] = useState({ old: '', next: '', gone: '', backup: '' })
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); setSaid(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  return <Screen back title={t('الأمان', 'Security')} onRefresh={() => log.refetch()}>
    {error ? <Note bad text={error} /> : said ? <Note text={said} /> : null}
    {Platform.OS === 'web' ? null : <><T w={700}>{t('قفل التطبيق', 'App lock')}</T>
      <Card><T dim>{t('يفتح ببصمتك أو رقم الموبايل السري، ويمنع تصوير الشاشة وظهور محتواه في التطبيقات الأخيرة.', 'Opens with your fingerprint or phone PIN, and blocks screenshots and the recent-apps preview.')}</T>
        <Chips value={lock ? 1 : 0} onChange={v => act('lock', () => changeLock(!!v))} items={[{ v: 1, label: t('شغال', 'On') }, { v: 0, label: t('مقفول', 'Off') }]} /></Card></>}
    <T w={700}>{t('كلمة المرور', 'Password')}</T>
    <Card style={{ gap: 12 }}><Field ltr secureTextEntry autoCapitalize="none" label={t('الحالية', 'Current')} value={f.old} onChangeText={old => set({ ...f, old })} />
      <Field ltr secureTextEntry autoCapitalize="none" label={t('الجديدة', 'New')} hint={t('10 خانات على الأقل، فيها حروف وأرقام', 'At least 10 characters, with letters and numbers')} value={f.next} onChangeText={next => set({ ...f, next })} />
      <Button kind="soft" busy={busy === 'pw'} disabled={!!busy || !f.old || !f.next} title={t('غيّر كلمة المرور', 'Change password')} onPress={() => act('pw', async () => { await api('POST', '/password', { old: f.old, next: f.next }); set({ ...f, old: '', next: '' }); setSaid(t('كلمة المرور اتغيرت.', 'Password changed.')); await log.refetch() })} /></Card>
    <T w={700}>{t('نسخة احتياطية', 'Backup')}</T>
    <Card style={{ gap: 12 }}><T dim>{t('ملف واحد متشفر فيه كل حسابك: المهام والمواعيد والملفات والمفاتيح. احفظه بره الجهاز، وافتحه على أي جهاز تاني. مفيش طريقة تفتحه من غير كلمة مروره.', 'One encrypted file with your whole account: tasks, events, files and keys. Keep it off this device and open it on any other. It cannot be opened without its password.')}</T>
      <Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور للنسخة', 'Backup password')} hint={t('10 خانات على الأقل', 'At least 10 characters')} value={f.backup} onChangeText={backup => set({ ...f, backup })} />
      <Button kind="soft" icon="cloud-download-outline" busy={busy === 'save'} disabled={!!busy || f.backup.length < 10} title={t('اعمل نسخة', 'Make a backup')} onPress={() => act('save', async () => { const r = await api('POST', '/backup', { password: f.backup }); await saveBytes(r); set({ ...f, backup: '' }); if (r.skipped) setSaid(t(`النسخة اتعملت من غير ${r.skipped} ملف لأن الحجم كبير.`, `Backed up without ${r.skipped} files, because of size.`)) })} />
      <Button kind="bad" icon="refresh" busy={busy === 'open'} disabled={!!busy || !f.backup} title={t('استرجع نسخة (بتحل محل الموجود)', 'Restore (replaces what is here)')} onPress={() => act('open', async () => { const file = await pickBytes(); if (!file) return; await api('POST', '/backup/open', { password: f.backup, data: file.data }); set({ ...f, backup: '' }); setSaid(t('رجعت كل بياناتك. لو الجهاز القديم لسه شغال، سجّل خروج منه علشان المهام ما تتنفذش مرتين.', 'Your data is back. Sign out on the old device so tasks do not run twice.')) })} /></Card>
    <T w={700}>{t('سجل النشاط', 'Activity')}</T>
    <Card style={{ gap: 14 }}>{log.data?.slice(0, 40).map(a => <Row key={a.id}><Icon size={16} name="checkmark-circle-outline" color={c.dim} /><T size={14} style={{ flex: 1 }}>{names()[a.action] ?? a.action}</T><T size={12} dim>{when(a.at)}</T></Row>)}</Card>
    <T w={700}>{t('حذف الحساب', 'Delete account')}</T>
    <Card style={{ gap: 12 }}><T dim>{t('بيمسح حسابك ومهامك وملفاتك ومفاتيحك من الجهاز ده نهائياً، ومفيش رجوع.', 'Permanently erases your account, tasks, files and keys from this device. This cannot be undone.')}</T>
      <Field ltr secureTextEntry autoCapitalize="none" label={t('اكتب كلمة المرور للتأكيد', 'Enter your password to confirm')} value={f.gone} onChangeText={gone => set({ ...f, gone })} />
      <Button kind="bad" busy={busy === 'gone'} disabled={!!busy || !f.gone} title={t('احذف حسابي وبياناتي', 'Delete my account and data')} onPress={() => act('gone', () => removeAccount(f.gone))} /></Card>
  </Screen>
}
