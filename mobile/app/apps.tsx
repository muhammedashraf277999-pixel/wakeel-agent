import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { openAppInfo, openControlSettings } from '../lib/background'
import { t } from '../lib/i18n'

type Mode = 'ask' | 'auto'
export default function Apps() {
  const c = useColors(), q = useApi<{ ready: boolean; allowed: { id: string; name: string; mode: Mode }[]; installed: { id: string; name: string }[] }>('/apps')
  const [text, setText] = useState(''), [error, setError] = useState('')
  useEffect(() => { const s = AppState.addEventListener('change', a => { if (a === 'active') q.refetch() }); return () => s.remove() }, [q])
  const on = q.data?.allowed ?? []
  const save = async (apps: { id: string; mode: Mode }[]) => { setError(''); try { await api('POST', '/apps', { apps: apps.map(({ id, mode }) => ({ id, mode })) }); await q.refetch() } catch (e) { setError((e as Error).message) } }
  const rest = (q.data?.installed ?? []).filter(a => !on.some(x => x.id === a.id) && a.name.toLowerCase().includes(text.trim().toLowerCase()))
  return <Screen copy back title={t('استخدام تطبيقات موبايلك', 'Use apps on your phone')}>
    {error ? <Note bad text={error} /> : null}
    {!q.data ? <Skeleton rows={3} /> : <>
      <Card><T>{t('الوكيل بيقرأ الشاشة ويضغط ويكتب بدالك في التطبيقات اللي تختارها هنا بس.', 'The agent reads the screen, presses and types for you, only in the apps you choose here.')}</T>
        <T size={14} dim>{t('• الكلام الظاهر في التطبيقات دي بيتبعت لخدمة الذكاء اللي وصّلتها، فبلاش تختار البنك أو أي تطبيق فيه بيانات حساسة.\n• مش بيقرأ ولا بيكتب كلمات المرور.\n• الدفع والشراء والتحويل بيسألك فيهم دايماً.\n• زر إيقاف بيظهر فوق الشاشة طول ما هو شغال، والموبايل لازم يكون مفتوح.', '• Text shown in these apps is sent to the AI model you connected, so do not choose your bank or anything sensitive.\n• It never reads or writes passwords.\n• It always asks before paying, buying or transferring.\n• A stop button stays on screen while it works, and the phone must be unlocked.')}</T></Card>
      {q.data.ready ? <Row><Icon name="checkmark-circle" color={c.accent} /><T w={500}>{t('الإذن شغال', 'Permission is on')}</T></Row> : on.length ? <Card style={{ borderColor: c.warn, gap: 12 }}><T w={700}>{t('فاضل تفعيل الإذن', 'One permission left')}</T>
        <T dim>{t('افتح الإعدادات، اختار "وكيلي: التحكم في التطبيقات" وشغّله. لو أندرويد قالك "إعداد مقيد": افتح معلومات التطبيق، النقط التلاتة فوق، ثم "السماح بالإعدادات المقيدة"، وارجع شغّله.', 'Open settings, choose "وكيلي: التحكم في التطبيقات" and turn it on. If Android says "Restricted setting": open App info, the three dots, then "Allow restricted settings", and try again.')}</T>
        <Button icon="settings-outline" title={t('موافق، افتح الإعدادات', 'I agree, open settings')} onPress={openControlSettings} /><Button kind="soft" title={t('معلومات التطبيق', 'App info')} onPress={openAppInfo} /></Card> : null}
      {on.length ? <T w={700}>{t('المسموحة', 'Allowed')}</T> : null}
      {on.map(a => <Card key={a.id}><T w={700}>{a.name}</T><Chips value={a.mode} onChange={mode => save(on.map(x => (x.id === a.id ? { ...x, mode } : x)))} items={[{ v: 'ask', label: t('اسألني قبل الإرسال والحذف', 'Ask before sending or deleting') }, { v: 'auto', label: t('من غير سؤال', 'Without asking') }]} />
        <Button kind="bad" title={t('امنعه', 'Remove')} onPress={() => save(on.filter(x => x.id !== a.id))} /></Card>)}
      <T w={700}>{t('أضف تطبيق', 'Add an app')}</T>
      <Field label={t('دوّر في تطبيقاتك', 'Search your apps')} value={text} onChangeText={setText} />
      {rest.slice(0, 40).map(a => <Card key={a.id} label={a.name} onPress={() => save([...on, { id: a.id, mode: 'ask' }])} style={{ paddingVertical: 12 }}><Row><T w={500} lines={1} style={{ flex: 1 }}>{a.name}</T><Icon name="add-circle" color={c.accent} /></Row></Card>)}
    </>}
  </Screen>
}
