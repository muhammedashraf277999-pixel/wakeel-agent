import { router } from 'expo-router'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Button, Card, Chips, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, serverName, signOut, useApi } from '../../lib/api'
import { t, setLang, setTheme, useLang, useTheme } from '../../lib/i18n'

export default function Settings() {
  const c = useColors(), lang = useLang(), theme = useTheme()
  const me = useApi<{ name: string; email: string; telegram: { available: boolean; linked: boolean } }>('/me', 10_000)
  const providers = useApi<{ id: string; name: string; default_model: string }[]>('/providers')
  const agents = useApi<{ id: string; name: string; instructions: string }[]>('/agents')
  const memories = useApi<{ id: string; text: string }[]>('/memories')
  const [error, setError] = useState(''), [busy, setBusy] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const tg = me.data?.telegram
  const line = (title: string, sub: string, onPress: () => void, key?: string) => <Card key={key ?? title} label={title} onPress={onPress} style={{ gap: 0, paddingVertical: 12 }}><Row><T w={500} lines={1} style={{ flex: 1 }}>{title}</T><Icon name={lang === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row><T size={13} dim lines={1}>{sub}</T></Card>
  return <Screen title={t('الإعدادات', 'Settings')} onRefresh={() => { me.refetch(); providers.refetch(); agents.refetch(); memories.refetch() }}>
    {error ? <Note bad text={error} /> : null}
    {me.data ? <T dim>{me.data.name} · {serverName()}</T> : <Skeleton rows={1} />}
    <T w={700}>{t('تيليجرام', 'Telegram')}</T>
    <Card>{!tg ? null : !tg.available ? <T dim>{t('أضف توكن البوت في إعدادات السيرفر علشان تقدر تربطه.', 'Add the bot token on the server to link it.')}</T> : tg.linked
      ? <><T>{t('مربوط. اكتب مهامك للبوت والنتائج هتوصلك هناك.', 'Linked. Send tasks to the bot and get results there.')}</T><Button kind="bad" busy={busy === 'tg'} title={t('فك الربط', 'Unlink')} onPress={() => act('tg', async () => { await api('DELETE', '/telegram'); await me.refetch() })} /></>
      : <><T>{t('هيفتح البوت، اضغط Start وارجع هنا.', 'This opens the bot. Press Start, then come back.')}</T><Button icon="paper-plane-outline" busy={busy === 'tg'} title={t('اربط تيليجرام', 'Link Telegram')} onPress={() => act('tg', async () => Linking.openURL((await api('POST', '/telegram')).url))} /></>}</Card>
    <T w={700}>{t('النموذج', 'Model')}</T>
    {providers.data?.map(p => line(p.name, p.default_model, () => router.push({ pathname: '/provider', params: { id: p.id } }), p.id))}
    <Button kind="soft" icon="add" title={t('إضافة مزود', 'Add provider')} onPress={() => router.push('/provider')} />
    <T w={700}>{t('الوكلاء', 'Agents')}</T>
    {agents.data?.map(a => line(a.name, a.instructions, () => router.push({ pathname: '/agent', params: { id: a.id } }), a.id))}
    {providers.data?.length ? <Button kind="soft" icon="add" title={t('وكيل جديد', 'New agent')} onPress={() => router.push('/agent')} /> : null}
    {memories.data?.length ? <><T w={700}>{t('ما يتذكره عنك', 'What it remembers')}</T>{memories.data.map(m => <Card key={m.id}><Row><T style={{ flex: 1 }}>{m.text}</T><Button kind="bad" title={t('انسى', 'Forget')} onPress={() => act(m.id, async () => { await api('DELETE', `/memories/${m.id}`); await memories.refetch() })} /></Row></Card>)}</> : null}
    <T w={700}>{t('الأمان', 'Security')}</T>
    {line(t('القفل والأجهزة وسجل النشاط', 'App lock, devices and activity'), t('بصمة، جلسات مفتوحة، وكل عملية حصلت', 'Fingerprint, open sessions and every action'), () => router.push('/security'))}
    <T w={700}>{t('المظهر', 'Appearance')}</T>
    <Chips value={theme} onChange={setTheme} items={[{ v: 'auto', label: t('حسب الموبايل', 'System') }, { v: 'light', label: t('نهاري', 'Light') }, { v: 'dark', label: t('ليلي', 'Dark') }]} />
    <T w={700}>{t('اللغة', 'Language')}</T>
    <Chips value={lang} onChange={setLang} items={[{ v: 'ar', label: 'العربية' }, { v: 'en', label: 'English' }]} />
    <Button kind="bad" icon="log-out-outline" busy={busy === 'out'} title={t('تسجيل الخروج ومسح بيانات الموبايل', 'Sign out and clear this phone')} onPress={() => act('out', signOut)} />
  </Screen>
}
