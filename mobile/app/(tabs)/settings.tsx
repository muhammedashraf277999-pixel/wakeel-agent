import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Linking, Platform, View } from 'react-native'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, signOut, useApi } from '../../lib/api'
import { askForPermissions, backgroundOn, changeBackground, hasBackground, openMakerSettings, unrestricted } from '../../lib/background'
import { t, setLang, setTheme, useLang, useTheme, when } from '../../lib/i18n'

type Key = { id: string; name: string; refused: boolean; resting: number | null; why: number | null; model: string | null; calls: number; tokens: number; limit: number | null; share: number | null }
/** One line on how a key is doing: working, resting until a time, or refused. */
const keyText = (k: Key) => k.refused ? t('المفتاح مرفوض. اضغط علشان تصلحه', 'Key refused. Tap to fix it') : k.resting ? `${k.why === 429 || k.why === 402 ? t('الحصة خلصت، هيرجع', 'Quota used up, back at') : t('الموقع واقف، هيجرب تاني', 'Site is down, trying again at')} ${when(k.resting)}`
  : k.calls ? `${k.model} · ${t(`${k.calls} طلب و${k.tokens.toLocaleString()} توكن النهارده`, `${k.calls} requests, ${k.tokens.toLocaleString()} tokens today`)}${k.share !== null ? t(` · حوالي ${Math.round(k.share * 100)}% من حصة اليوم`, ` · about ${Math.round(k.share * 100)}% of the day`) : ''}` : t('جاهز', 'Ready')
export default function Settings() {
  const c = useColors(), lang = useLang(), theme = useTheme()
  const me = useApi<{ name: string; search: boolean; telegram: { token: boolean; linked: boolean } }>('/me', 5_000)
  const providers = useApi<Key[]>('/keys', 10_000)
  const agents = useApi<{ id: string; name: string; instructions: string }[]>('/agents')
  const memories = useApi<{ id: string; text: string }[]>('/memories')
  const [error, setError] = useState(''), [busy, setBusy] = useState(''), [token, setToken] = useState(''), [key, setKey] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const tg = me.data?.telegram
  const line = (title: string, sub: string, onPress: () => void, key?: string) => <Card key={key ?? title} label={title} onPress={onPress} style={{ gap: 0, paddingVertical: 12 }}><Row><T w={500} lines={1} style={{ flex: 1 }}>{title}</T><Icon name={lang === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row><T size={13} dim lines={1}>{sub}</T></Card>
  return <Screen title={t('الإعدادات', 'Settings')} onRefresh={() => { me.refetch(); providers.refetch(); agents.refetch(); memories.refetch() }}>
    {error ? <Note bad text={error} /> : null}
    {me.data ? <T dim>{me.data.name} · {t('كل بياناتك على الجهاز ده', 'All your data is on this device')}</T> : <Skeleton rows={1} />}
    <T w={700}>{t('تيليجرام', 'Telegram')}</T>
    <Card style={{ gap: 12 }}>{!tg ? null : tg.linked
      ? <><T>{t('مربوط. اكتب مهامك للبوت والنتائج هتوصلك هناك.', 'Linked. Send tasks to the bot and get results there.')}</T><Button kind="bad" busy={busy === 'tg'} title={t('فك الربط', 'Unlink')} onPress={() => act('tg', async () => { await api('DELETE', '/telegram'); await me.refetch() })} /></>
      : <><T dim>{t('1. افتح BotFather في تيليجرام واكتب ‎/newbot علشان تعمل بوت خاص بيك.\n2. انسخ التوكن اللي هيبعتهولك وحطه هنا.\n3. اضغط اربط، وبعدها Start في البوت.', '1. Open BotFather in Telegram and send /newbot to make your own bot.\n2. Paste the token it sends you here.\n3. Press Link, then Start in the bot.')}</T>
        <Button kind="soft" icon="open-outline" title={t('افتح BotFather', 'Open BotFather')} onPress={() => { Linking.openURL('https://t.me/BotFather') }} />
        <Field ltr secureTextEntry autoCapitalize="none" label={t('توكن البوت', 'Bot token')} placeholder={tg.token ? '••••••••' : '123456:ABC...'} value={token} onChangeText={setToken} />
        <Button icon="paper-plane-outline" busy={busy === 'tg'} disabled={!tg.token && !token.trim()} title={t('اربط تيليجرام', 'Link Telegram')} onPress={() => act('tg', async () => { const { url } = await api('POST', '/telegram', token.trim() ? { token: token.trim() } : {}); setToken(''); await Linking.openURL(url) })} /></>}</Card>
    <T w={700}>{t('مفاتيح النماذج', 'Model keys')}</T>
    <T size={13} dim>{t('أضف أكتر من مفتاح: الوكيل بيختار النموذج الأنسب لكل مهمة، ولما حصة تخلص بيكمل بالباقي.', 'Add several keys: the agent picks the best model for each task and moves on when a quota ends.')}</T>
    {providers.data?.map(p => line(`${p.refused ? '🔴' : p.resting ? '🟠' : '🟢'} ${p.name}`, keyText(p), () => router.push({ pathname: '/provider', params: { id: p.id } }), p.id))}
    {providers.data?.some(k => k.share !== null) ? <Card style={{ gap: 12 }}><T w={500}>{t('المجاني النهارده (تقريباً)', 'Free use today (about)')}</T>{providers.data.filter(k => k.share !== null).map(k => { const n = Math.round(k.share! * 100); return <View key={k.id} accessible accessibilityLabel={`${k.name} ${n}%`} style={{ gap: 6 }}><Row><T size={14} style={{ flex: 1 }}>{k.name}</T><T size={13} dim>{t(`${n}% من حوالي ${k.limit!.toLocaleString()} طلب`, `${n}% of about ${k.limit!.toLocaleString()} requests`)}</T></Row>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${n}%`, height: 8, backgroundColor: n >= 80 ? c.warn : c.accent }} /></View></View> })}</Card> : null}
    {providers.data?.some(k => k.calls && k.share === null) ? <T size={13} dim>{t('المواقع اللي مش بتقول حدها، هعرفه أول مرة حصتها تخلص وأوريهولك هنا.', 'Some sites do not state their limit. I learn it the first time it runs out and show it here.')}</T> : null}
    <Button kind="soft" icon="add" title={t('إضافة مفتاح', 'Add key')} onPress={() => router.push('/provider')} />
    {Platform.OS === 'web' ? <Button kind="soft" icon="hardware-chip" title={t('موديل من غير نت على الكمبيوتر', 'A model on this computer, no internet')} onPress={() => router.push('/local')} /> : null}
    <T w={700}>{t('بحث الويب', 'Web search')}</T>
    <Card style={{ gap: 12 }}><T dim>{me.data?.search ? t('شغال بمفتاح Tavily.', 'Using your Tavily key.') : t('شغال من غير مفتاح من كذا مصدر. لو بتبحث كتير، مفتاح Tavily المجاني أدق وأثبت.', 'Works without a key, from several sources. If you search a lot, a free Tavily key is steadier.')}</T>
      {me.data?.search ? <Button kind="bad" busy={busy === 'key'} title={t('امسح المفتاح', 'Remove key')} onPress={() => act('key', async () => { await api('POST', '/search-key', { key: '' }); await me.refetch() })} />
        : <><Field ltr secureTextEntry autoCapitalize="none" label={t('مفتاح Tavily (اختياري)', 'Tavily key (optional)')} value={key} onChangeText={setKey} />
          <Row><Button style={{ flex: 1 }} kind="soft" title={t('هات مفتاح', 'Get a key')} onPress={() => { Linking.openURL('https://app.tavily.com') }} /><Button style={{ flex: 1 }} busy={busy === 'key'} disabled={!key.trim()} title={t('حفظ', 'Save')} onPress={() => act('key', async () => { await api('POST', '/search-key', { key: key.trim() }); setKey(''); await me.refetch() })} /></Row></>}</Card>
    <T w={700}>{t('حساب جوجل', 'Google')}</T>
    {line(t('Gmail وتقويم جوجل', 'Gmail and Google Calendar'), t('يقرأ ويرد ويضيف مواعيد، والإرسال بموافقتك', 'Reads, replies and adds events. Sending needs your OK'), () => router.push('/google'))}
    <T w={700}>{t('الوكلاء', 'Agents')}</T>
    {line(t('إنشاء الصور', 'Making pictures'), t('مجاني: Cloudflare بحسابك، أو من غير مفتاح', 'Free: your Cloudflare account, or without a key'), () => router.push('/images'))}
    {line(t('فريق الوكلاء', 'Agent team'), agents.data?.map(a => a.name).join('، ') || t('وكيل لكل نوع شغل', 'An agent for each kind of work'), () => router.push('/agents'))}
    {line(t('طريقة الشغل والاستهلاك', 'Way of working and usage'), t('الأسئلة والخطة قبل البداية، رأي موديلين، وعداد التوكنز', 'Questions and plan first, two models, token counter'), () => router.push('/manner'))}
    {line(t('ذاكرتك', 'What it remembers'), memories.data?.length ? t(`فاكر عنك ${memories.data.length}. شوفها وعدلها وامسحها`, `${memories.data.length} things. See, edit or erase them`) : t('لسه مش فاكر عنك حاجة', 'Nothing yet'), () => router.push('/memory'))}
    <T w={700}>{t('بياناتك على كل أجهزتك', 'Your data on every device')}</T>
    {line(t('مزامنة الموبايل والكمبيوتر', 'Phone and computer sync'), t('متشفرة ومن غير سيرفر، على الواي فاي بتاعك', 'Encrypted, no server, over your own Wi-Fi'), () => router.push('/sync'))}
    {line(t('نسخة احتياطية متشفرة', 'Encrypted backup'), t('انقل دروسك ومهامك لموبايل أو كمبيوتر جديد', 'Move your lessons and tasks to a new phone or computer'), () => router.push('/backup'), 'backup')}
    <T w={700}>{t('الأمان', 'Security')}</T>
    {line(t('القفل وكلمة المرور وسجل النشاط', 'App lock, password and activity'), t('بصمة، تغيير كلمة المرور، وحذف الحساب', 'Fingerprint, password change, account deletion'), () => router.push('/security'))}
    {hasBackground ? <Background /> : null}
    <T w={700}>{t('المظهر', 'Appearance')}</T>
    <Chips value={theme} onChange={setTheme} items={[{ v: 'auto', label: t('حسب الجهاز', 'System') }, { v: 'light', label: t('نهاري', 'Light') }, { v: 'dark', label: t('ليلي', 'Dark') }]} />
    <T w={700}>{t('اللغة', 'Language')}</T>
    <Chips value={lang} onChange={setLang} items={[{ v: 'ar', label: 'العربية' }, { v: 'en', label: 'English' }]} />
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
