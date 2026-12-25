import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { Button, Card, Field, Icon, Note, Row, Screen, Skeleton, T, useColors, useSecret } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type State = { can: boolean; name: string; addresses: string[]; code: { code: string; until: number } | null; peer: string | null; dials: boolean; last: number; skipped: number; busy: boolean; trouble: string }
/** The phone and the computer kept in step over the home Wi-Fi, with no server in between. */
export default function Sync() {
  const c = useColors(), client = useQueryClient(), q = useApi<State>('/sync', 1500), s = q.data, [code, setCode] = useState(''), [host, setHost] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState(''), [said, setSaid] = useState('')
  useSecret(!!s?.code)
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); setSaid(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const step = (n: number, text: string) => <Row key={n} style={{ alignItems: 'flex-start' }}><View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><T size={13} w={700} color={c.accent}>{n}</T></View><T style={{ flex: 1 }}>{text}</T></Row>
  if (!s) return <Screen copy back title={t('مزامنة الموبايل والكمبيوتر', 'Phone and computer sync')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={3} />}</Screen>
  const left = s.code ? Math.max(1, Math.ceil((s.code.until - Date.now()) / 60_000)) : 0
  return <Screen copy back title={t('مزامنة الموبايل والكمبيوتر', 'Phone and computer sync')} onRefresh={() => q.refetch()}>
    {error ? <Note bad text={error} /> : said ? <Note text={said} /> : null}
    {s.peer ? <>
      <Card style={{ gap: 12, borderColor: c.accent }}><Row><Icon name="sync-circle" size={30} color={c.accent} /><View style={{ flex: 1 }}><T w={700}>{t(`مربوط بـ ${s.peer}`, `Linked to ${s.peer}`)}</T><T size={13} dim>{s.busy ? t('بيزامن دلوقتي...', 'Syncing now...') : s.last ? t(`آخر مزامنة: ${when(s.last)}`, `Last sync: ${when(s.last)}`) : t('أول مزامنة هتبدأ حالاً', 'The first sync starts in a moment')}</T></View></Row>
        {s.dials ? <Button icon="sync" busy={busy === 'now' || s.busy} disabled={!!busy} title={t('زامن دلوقتي', 'Sync now')} onPress={() => act('now', async () => { const r = await api<{ changed: number }>('POST', '/sync'); setSaid(r.changed ? t(`وصل هنا ${r.changed} تغيير، واللي عندك راح للجهاز التاني.`, `${r.changed} changes arrived here, and yours went to the other device.`) : t('الجهازين زي بعض.', 'Both devices match.')) })} /> : <T size={13} dim>{t(`بتبدأ لوحدها من ${s.peer} كل دقيقتين طول ما وكيلي مفتوح على الجهازين.`, `Starts by itself from ${s.peer} every two minutes while Wakeel is open on both.`)}</T>}</Card>
      {s.trouble && !error ? <Note text={s.trouble} /> : null}
      {s.skipped ? <Note text={t(`${s.skipped} عناصر ما اتنقلتش: ملفات أكبر من 25 ميجا، أو أدوات متثبتة على الجهازين أصلاً. لسه موجودة في مكانها.`, `${s.skipped} items stayed where they are: files over 25 MB, or tools already installed on both.`)} /> : null}
      <Card><T w={700}>{t('إزاي بتشتغل', 'How it works')}</T><T dim>{t('المحادثات والكورسات والكروت والمهام والمواعيد والملفات والمفاتيح بتبقى واحدة على الجهازين. لو عدلت نفس الحاجة على الاتنين، الأحدث بيكسب، واللي اتعدل ما بيتمسحش. كل مهمة بموعد بتشتغل على الجهاز اللي اتعملت عليه بس، علشان ما توصلكش مرتين.', 'Chats, courses, cards, tasks, dates, files and keys become the same on both. If you edit one thing on both, the later edit wins, and an edited item is never deleted. A scheduled task runs only on the device it was made on, so nothing reaches you twice.')}</T></Card>
      <Button kind="bad" icon="unlink" busy={busy === 'off'} disabled={!!busy} title={t('فك الربط (البيانات بتفضل على الجهازين)', 'Unlink (both devices keep their data)')} onPress={() => act('off', () => api('DELETE', '/sync'))} />
    </> : !s.can ? <Note text={t('المزامنة مش متاحة على الجهاز ده.', 'Sync is not available on this device.')} /> : <>
      <Card style={{ gap: 12 }}>{step(1, t('خلي الموبايل والكمبيوتر على نفس الواي فاي.', 'Put the phone and the computer on the same Wi-Fi.'))}{step(2, t('على الموبايل دوس "اعرض كود الربط".', 'On the phone, tap "Show the code".'))}{step(3, t('على الكمبيوتر افتح الشاشة دي واكتب الكود.', 'On the computer, open this screen and type the code.'))}</Card>
      {s.code ? <Card style={{ alignItems: 'center', gap: 6, borderColor: c.accent }}><T dim>{t('اكتبه على الجهاز التاني', 'Type it on the other device')}</T><View style={{ direction: 'ltr' }}><T size={32} w={700} color={c.accent} selectable>{`${s.code.code.slice(0, 5)}-${s.code.code.slice(5)}`}</T></View><T size={13} dim>{t(`صالح لمرة واحدة، وفاضل ${left} دقيقة. سيب الشاشة مفتوحة.`, `Works once, ${left} minutes left. Keep this screen open.`)}</T>{s.addresses.length ? <T size={12} dim>{t('عنوان الجهاز: ', 'Address: ')}{s.addresses.join('، ')}</T> : null}</Card>
        : <Button kind={Platform.OS === 'web' ? 'soft' : 'main'} icon="key" busy={busy === 'offer'} disabled={!!busy} title={t('اعرض كود الربط', 'Show the code')} onPress={() => act('offer', () => api('POST', '/sync/offer'))} />}
      <T w={700}>{t('معاك كود من الجهاز التاني؟', 'Have a code from the other device?')}</T>
      <Card style={{ gap: 12 }}><Field ltr autoCapitalize="characters" autoCorrect={false} label={t('كود الربط', 'Code')} placeholder="ABCDE-23456" value={code} onChangeText={setCode} maxLength={20} />
        <Field ltr keyboardType="numbers-and-punctuation" label={t('عنوان الجهاز (لو ما لقاهوش لوحده)', 'Device address (if it is not found)')} placeholder="192.168.1.5" value={host} onChangeText={setHost} maxLength={15} />
        <Button icon="link" busy={busy === 'join'} disabled={!!busy || code.replace(/[^a-z0-9]/gi, '').length !== 10} title={t('اربط', 'Link')} onPress={() => act('join', async () => { await api('POST', '/sync/join', { code, ...(host.trim() ? { host: host.trim() } : {}) }); setCode('') })} /></Card>
    </>}
    <Row style={{ alignItems: 'flex-start' }}><Icon name="lock-closed" size={16} color={c.dim} /><T size={13} dim style={{ flex: 1 }}>{t('من غير إنترنت: الكلام بين جهازينك بس ومتشفر، ومحدش غيرهم يقدر يقراه.', 'No internet: the talk is between your two devices only, encrypted so nobody else can read it.')}</T></Row>
    <Card label={t('نسخة احتياطية متشفرة', 'Encrypted backup')} onPress={() => router.push('/security')}><Row><Icon name="archive" color={c.accent} /><View style={{ flex: 1 }}><T w={500}>{t('نسخة احتياطية متشفرة', 'Encrypted backup')}</T><T size={13} dim>{t('ملف واحد بكلمة مرور فيه دروسك ومهامك، تفتحه على موبايل جديد أو كمبيوتر.', 'One file with a password that holds your lessons and tasks, to open on a new phone or computer.')}</T></View></Row></Card>
  </Screen>
}
