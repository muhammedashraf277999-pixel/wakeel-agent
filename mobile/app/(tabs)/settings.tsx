import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Linking, Platform, View } from 'react-native'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, signOut, useApi } from '../../lib/api'
import { copyText } from '../../lib/transfer'
import { askForPermissions, backgroundOn, changeBackground, hasBackground, openMakerSettings, unrestricted } from '../../lib/background'
import { t, setLang, setTheme, useLang, useTheme, when } from '../../lib/i18n'

type Key = { id: string; name: string; refused: boolean; resting: number | null; calls: number; limit: number | null; share: number | null }
/** One line on how a key is doing: working, resting until a time, or refused. */
const keyText = (k: Key) => k.refused ? t('محتاج يتصلّح. اضغط هنا', 'It needs fixing. Tap here') : k.resting ? t(`واقف شوية، وهيرجع لوحده ${when(k.resting)}`, `Paused, back by itself ${when(k.resting)}`) : k.calls ? t(`${k.calls} طلب النهارده`, `${k.calls} requests today`) : t('جاهز', 'Ready')
type Speed = 'auto' | 'quick' | 'deep'
function ReplySpeed() {
  const q = useApi<{ speed: Speed }>('/manner'), [now, setNow] = useState<Speed>(), [error, setError] = useState('')
  const set = async (speed: Speed) => { setNow(speed); setError(''); try { await api('POST', '/speed', { speed }); await q.refetch() } catch (e) { setNow(undefined); setError((e as Error).message) } }
  return <><T w={700}>{t('سرعة الرد', 'Reply speed')}</T><Chips value={now ?? q.data?.speed ?? 'auto'} onChange={set} items={[{ v: 'auto', label: t('تلقائي', 'Auto') }, { v: 'quick', label: t('سريع', 'Quick') }, { v: 'deep', label: t('شرح أعمق', 'Deeper') }]} />{error ? <Note bad text={error} /> : null}</>
}
export default function Settings() {
  const c = useColors(), lang = useLang(), theme = useTheme()
  const me = useApi<{ name: string; ready: boolean; search: boolean; telegram: { token: boolean; linked: boolean } }>('/me', 5_000)
  const providers = useApi<Key[]>('/keys', 10_000)
  const agents = useApi<{ id: string; name: string; instructions: string }[]>('/agents')
  const memories = useApi<{ id: string; text: string }[]>('/memories')
  const [copied, setCopied] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(''), [token, setToken] = useState(''), [key, setKey] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const tg = me.data?.telegram
  const line = (title: string, sub: string, onPress: () => void, key?: string) => <Card key={key ?? title} label={title} onPress={onPress} onLongPress={() => { copyText(`${title}\n${sub}`).then(() => setCopied(title), () => {}) }} style={{ gap: 0, paddingVertical: 12 }}><Row><T w={500} lines={1} style={{ flex: 1 }}>{title}</T><Icon name={lang === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row><T size={13} dim lines={1}>{copied === title ? t('اتنسخ', 'Copied') : sub}</T></Card>
  return <Screen copy title={t('الإعدادات', 'Settings')} onRefresh={() => { me.refetch(); providers.refetch(); agents.refetch(); memories.refetch() }}>
    {error ? <Note bad text={error} /> : null}
    {me.data ? <T dim>{me.data.name} · {t('كل بياناتك على الجهاز ده', 'All your data is on this device')}</T> : <Skeleton rows={1} />}
    <ReplySpeed />
    {me.data?.ready === false ? line(t('وصّل المساعد', 'Connect the assistant'), t('مجاني، بالخطوات، وفي دقيقتين', 'Free, step by step, in two minutes'), () => router.push('/provider')) : null}
    <T w={700}>{t('حساب جوجل', 'Google')}</T>
    {line(t('Gmail وتقويم جوجل', 'Gmail and Google Calendar'), t('يقرأ ويرد ويضيف مواعيد، والإرسال بموافقتك', 'Reads, replies and adds events. Sending needs your OK'), () => router.push('/google'))}
    <T w={700}>{t('المساعد', 'The assistant')}</T>
    {line(t('فريق الوكلاء', 'Agent team'), agents.data?.map(a => a.name).join('، ') || t('وكيل لكل نوع شغل', 'An agent for each kind of work'), () => router.push('/agents'))}
    {line(t('ذاكرتك', 'What it remembers'), memories.data?.length ? t(`فاكر عنك ${memories.data.length}. شوفها وعدلها وامسحها`, `${memories.data.length} things. See, edit or erase them`) : t('لسه مش فاكر عنك حاجة', 'Nothing yet'), () => router.push('/memory'))}
    {line(t('طريقة الشغل', 'Way of working'), t('الأسئلة والخطة قبل البداية، والتأكد من الحاجات المهمة', 'Questions and a plan first, and checking what matters'), () => router.push('/manner'))}
    <T w={700}>{t('الأمان', 'Security')}</T>
    {line(t('القفل وكلمة المرور وسجل النشاط', 'App lock, password and activity'), t('بصمة، تغيير كلمة المرور، وحذف الحساب', 'Fingerprint, password change, account deletion'), () => router.push('/security'))}
    {hasBackground ? <Background /> : null}
    <T w={700}>{t('المظهر', 'Appearance')}</T>
    <Chips value={theme} onChange={setTheme} items={[{ v: 'auto', label: t('حسب الجهاز', 'System') }, { v: 'light', label: t('نهاري', 'Light') }, { v: 'dark', label: t('ليلي', 'Dark') }]} />
    <T w={700}>{t('اللغة', 'Language')}</T>
    <Chips value={lang} onChange={setLang} items={[{ v: 'ar', label: 'العربية' }, { v: 'en', label: 'English' }]} />
    <More title={t('تيليجرام', 'Telegram')}>
    <Card style={{ gap: 12 }}>{!tg ? null : tg.linked
      ? <><T>{t('مربوط. اكتب مهامك للبوت والنتائج هتوصلك هناك.', 'Linked. Send tasks to the bot and get results there.')}</T><Button kind="bad" busy={busy === 'tg'} title={t('فك الربط', 'Unlink')} onPress={() => act('tg', async () => { await api('DELETE', '/telegram'); await me.refetch() })} /></>
      : <><T dim>{t('1. افتح BotFather في تيليجرام واكتب ‎/newbot علشان تعمل بوت خاص بيك.\n2. انسخ الكود الطويل اللي هيبعتهولك وحطه هنا.\n3. اضغط اربط، وبعدها Start في البوت.', '1. Open BotFather in Telegram and send /newbot to make your own bot.\n2. Copy the long code it sends you and paste it here.\n3. Press Link, then Start in the bot.')}</T>
        <Button kind="soft" icon="open-outline" title={t('افتح BotFather', 'Open BotFather')} onPress={() => { Linking.openURL('https://t.me/BotFather') }} />
        <Field ltr secureTextEntry autoCapitalize="none" label={t('كود البوت', 'Bot code')} placeholder={tg.token ? '••••••••' : '123456:ABC...'} value={token} onChangeText={setToken} />
        <Button icon="paper-plane-outline" busy={busy === 'tg'} disabled={!tg.token && !token.trim()} title={t('اربط تيليجرام', 'Link Telegram')} onPress={() => act('tg', async () => { const { url } = await api('POST', '/telegram', token.trim() ? { token: token.trim() } : {}); setToken(''); await Linking.openURL(url) })} /></>}</Card>
    </More>
    <More title={t('إعدادات متقدمة', 'Advanced settings')}>
    <T w={700}>{t('المفاتيح', 'Keys')}</T>
    <T size={13} dim>{t('كل ما ضفت مفاتيح أكتر، المساعد بيفضل شغال من غير ما يقف.', 'The more keys you add, the less the assistant ever stops.')}</T>
    {providers.data?.map(p => line(`${p.refused ? '🔴' : p.resting ? '🟠' : '🟢'} ${p.name}`, keyText(p), () => router.push({ pathname: '/provider', params: { id: p.id } }), p.id))}
    {providers.data?.some(k => k.share !== null) ? <Card style={{ gap: 12 }}><T w={500}>{t('المجاني النهارده (تقريباً)', 'Free use today (about)')}</T>{providers.data.filter(k => k.share !== null).map(k => { const n = Math.round(k.share! * 100); return <View key={k.id} accessible accessibilityLabel={`${k.name} ${n}%`} style={{ gap: 6 }}><Row><T size={14} style={{ flex: 1 }}>{k.name}</T><T size={13} dim>{t(`${n}% من حوالي ${k.limit!.toLocaleString()} طلب`, `${n}% of about ${k.limit!.toLocaleString()} requests`)}</T></Row>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${n}%`, height: 8, backgroundColor: n >= 80 ? c.warn : c.accent }} /></View></View> })}</Card> : null}
    {providers.data?.some(k => k.calls && k.share === null) ? <T size={13} dim>{t('في مواقع مش بتقول حدها اليومي، هيظهر هنا أول ما أعرفه.', 'Some sites do not state their daily limit. It shows here once I learn it.')}</T> : null}
    <Button kind="soft" icon="add" title={t('إضافة مفتاح', 'Add key')} onPress={() => router.push('/provider')} />
    {Platform.OS === 'web' ? <Button kind="soft" icon="hardware-chip" title={t('مساعد من غير نت على الكمبيوتر', 'An assistant on this computer, no internet')} onPress={() => router.push('/local')} /> : null}
    {providers.data?.length ? line(t('الاستهلاك والحد اليومي', 'Use and daily limits'), t('استخدمت قد إيه، وأقصى حد لكل مفتاح', 'How much you used, and the most for each key'), () => router.push({ pathname: '/manner', params: { usage: '1' } }), 'usage') : null}
    {providers.data?.length ? line(t('اختبار الجودة', 'Quality test'), t('مين أحسن على مفاتيحك في كل نوع شغل', 'Which of your choices is best at each kind of work'), () => router.push('/quality')) : null}
    {line(t('إنشاء الصور', 'Making pictures'), t('مجاني، بحساب Cloudflare بتاعك أو من غيره', 'Free, with your Cloudflare account or without'), () => router.push('/images'))}
    <T w={700}>{t('بحث الويب', 'Web search')}</T>
    <Card style={{ gap: 12 }}><T dim>{me.data?.search ? t('شغال بمفتاح Tavily.', 'Using your Tavily key.') : t('شغال من غير مفتاح من كذا مصدر. لو بتبحث كتير، مفتاح Tavily المجاني أدق وأثبت.', 'Works without a key, from several sources. If you search a lot, a free Tavily key is steadier.')}</T>
      {me.data?.search ? <Button kind="bad" busy={busy === 'key'} title={t('امسح المفتاح', 'Remove key')} onPress={() => act('key', async () => { await api('POST', '/search-key', { key: '' }); await me.refetch() })} />
        : <><Field ltr secureTextEntry autoCapitalize="none" label={t('مفتاح Tavily (اختياري)', 'Tavily key (optional)')} value={key} onChangeText={setKey} />
          <Row><Button style={{ flex: 1 }} kind="soft" title={t('هات مفتاح', 'Get a key')} onPress={() => { Linking.openURL('https://app.tavily.com') }} /><Button style={{ flex: 1 }} busy={busy === 'key'} disabled={!key.trim()} title={t('حفظ', 'Save')} onPress={() => act('key', async () => { await api('POST', '/search-key', { key: key.trim() }); setKey(''); await me.refetch() })} /></Row></>}</Card>
    <T w={700}>{t('بياناتك على كل أجهزتك', 'Your data on every device')}</T>
    {line(t('مزامنة الموبايل والكمبيوتر', 'Phone and computer sync'), t('متشفرة، وعلى الواي فاي بتاعك بس', 'Encrypted, over your own Wi-Fi only'), () => router.push('/sync'))}
    {line(t('نسخة احتياطية متشفرة', 'Encrypted backup'), t('انقل دروسك ومهامك لموبايل أو كمبيوتر جديد', 'Move your lessons and tasks to a new phone or computer'), () => router.push('/backup'), 'backup')}
    {line(t('سجل تعديلات الذاكرة', 'Memory changes'), t('كل حاجة اتحفظت أو اتنست، وتقدر تتراجع', 'Everything remembered or forgotten, with a way back'), () => router.push({ pathname: '/memory', params: { log: '1' } }), 'log')}
    </More>
    <Button kind="bad" icon="log-out-outline" busy={busy === 'out'} title={t('تسجيل الخروج', 'Sign out')} onPress={() => act('out', signOut)} />
  </Screen>
}

function Background() {
  const [on, setOn] = useState(true), [free, setFree] = useState(unrestricted)
  useEffect(() => {
    backgroundOn().then(setOn)
    const s = AppState.addEventListener('change', a => { if (a === 'active') setFree(unrestricted()) })
    return () => s.remove()
  }, [])
  return <><T w={700}>{t('الشغل في الخلفية', 'Working in the background')}</T>
    <Card style={{ gap: 12 }}><T dim>{t('بيكمل والشاشة مقفولة والموبايل نايم، وبيرجع لوحده بعد إعادة التشغيل. بيستهلك بطارية أكتر شوية.', 'Keeps going with the screen off and the phone asleep, and comes back after a restart. It uses a little more battery.')}</T>
      <Chips value={on ? 1 : 0} onChange={v => { setOn(!!v); changeBackground(!!v) }} items={[{ v: 1, label: t('شغال دايماً', 'Always on') }, { v: 0, label: t('والتطبيق مفتوح بس', 'Only while open') }]} />
      {on && !free ? <Button icon="moon" title={t('شيل قيود البطارية', 'Remove battery limits')} onPress={() => { askForPermissions() }} /> : null}
      {on ? <Button kind="soft" title={t('إعدادات التشغيل التلقائي في موبايلك', 'Your phone\u2019s auto-start settings')} onPress={openMakerSettings} /> : null}
    </Card></>
}
