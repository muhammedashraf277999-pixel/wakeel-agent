import { useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { router, Tabs } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, Press, Row, T, useColors, type IconName } from '../../components/ui'
import { useApi } from '../../lib/api'
import { t } from '../../lib/i18n'

type Bar = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0]
const pages: Record<string, [IconName, () => string]> = { chats: ['chatbubbles', () => t('الشات', 'Chat')], index: ['checkmark-done', () => t('المهام', 'Tasks')], events: ['calendar', () => t('المواعيد', 'Calendar')], tools: ['extension-puzzle', () => t('الأدوات', 'Tools')], files: ['folder', () => t('الملفات', 'Files')], settings: ['settings', () => t('الإعدادات', 'Settings')] }

/** On a computer or a wide tablet: everything one press away, with what is running now. */
function Side({ state }: Bar) {
  const c = useColors(), inset = useSafeAreaInsets(), client = useQueryClient()
  const me = useApi<{ name: string }>('/me').data, keys = useApi<{ id: string; name: string; refused: boolean; resting: number | null }[]>('/keys', 20_000).data ?? [], tasks = useApi<{ id: string; title: string; status: string }[]>('/tasks', 10_000).data ?? []
  const live = tasks.filter(x => ['running', 'queued', 'waiting_approval', 'waiting_quota', 'waiting_network'].includes(x.status)).slice(0, 2), fine = keys.filter(k => !k.refused && !k.resting).length
  const link = (icon: IconName, title: string, onPress: () => void, on = false, count = 0) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: on }} onPress={onPress} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? c.soft : hovered ? c.bg : 'transparent' })}>
    <Icon name={icon} size={20} color={on ? c.accent : c.dim} /><T size={15} w={on ? 700 : 500} color={on ? c.accent : c.text} style={{ flex: 1 }}>{title}</T>{count ? <View style={{ minWidth: 22, borderRadius: 11, backgroundColor: c.accent, alignItems: 'center' }}><T size={12} w={700} color={c.onAccent}>{count}</T></View> : null}</Pressable>
  return <View accessibilityRole="menu" style={{ width: 264, paddingTop: inset.top + 18, paddingBottom: inset.bottom + 14, paddingHorizontal: 14, gap: 4, backgroundColor: c.card, borderColor: c.line, borderStartWidth: 0, borderEndWidth: 1 }}>
    <Row style={{ paddingHorizontal: 6, marginBottom: 14 }}><View style={{ width: 38, height: 38, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}><LinearGradient colors={[c.heroB, c.heroA]} style={StyleSheet.absoluteFill} /><Icon name="sparkles" size={19} color="#FFFFFF" /></View>
      <View style={{ flex: 1 }}><T w={700} size={17}>{t('وكيلي', 'Wakeel')}</T><T size={12} dim lines={1}>{me?.name ?? ''}</T></View></Row>
    <Press accessibilityRole="button" accessibilityLabel={t('مهمة بتفاصيل', 'Detailed task')} onPress={() => router.push('/new')} style={{ minHeight: 46, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><LinearGradient colors={[c.accent2, c.accent]} style={StyleSheet.absoluteFill} /><Icon name="add" color={c.onAccent} /><T w={700} color={c.onAccent}>{t('مهمة جديدة', 'New task')}</T></Press>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }} showsVerticalScrollIndicator={false}>
    {state.routes.map((r, i) => pages[r.name] ? link(pages[r.name][0], pages[r.name][1](), () => { router.navigate(r.name === 'index' ? '/' : `/${r.name}` as '/events'); if (i === state.index) client.invalidateQueries() }, i === state.index, r.name === 'index' ? live.length : 0) : null)}
    <View style={{ height: 1, backgroundColor: c.line, marginVertical: 10 }} />
    {link('school', t('اتعلم حاجة', 'Learn something'), () => router.push('/learn'))}
    {link('newspaper', t('أخبار كل يوم', 'Daily news'), () => router.push('/news'))}
    {link('telescope', t('بحث عميق', 'Deep research'), () => router.push('/research'))}
    {link('git-network', t('مهام متسلسلة', 'Task chain'), () => router.push('/flow'))}
    {link('briefcase', t('وكيل الشغل', 'Job agent'), () => router.push('/job'))}
    {link('megaphone', t('وكيل المحتوى', 'Content agent'), () => router.push('/content'))}
    {link('cloud-offline', t('من غير إنترنت', 'Without internet'), () => router.push('/offline'))}
    {link('document-attach', t('أدوات PDF', 'PDF tools'), () => router.push('/pdf'))}
    {link('library', t('مكتبتي', 'My library'), () => router.push('/library'))}
    {link('people', t('فريق الوكلاء', 'Agent team'), () => router.push('/agents'))}
    {link('bookmark', t('قائمتي الثابتة', 'My list'), () => router.push('/saved'))}
    {link('folder-open', t('فولدر الشغل', 'Work folder'), () => router.push('/folder'))}
    {link('wallet', t('المصاريف', 'Spending'), () => router.push('/expenses'))}
    </ScrollView>
    {live.length ? <View style={{ gap: 6, marginBottom: 10 }}><T size={12} dim style={{ paddingHorizontal: 6 }}>{t('شغال دلوقتي', 'Running now')}</T>{live.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${t('افتح', 'Open')} ${x.title}`} onPress={() => router.push(`/task/${x.id}`)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 6, minHeight: 30 }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x.status === 'waiting_approval' ? c.warn : c.accent2 }} /><T size={13} lines={1} style={{ flex: 1 }}>{x.title}</T></Pressable>)}</View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t('حالة المفاتيح', 'Key status')} onPress={() => router.push(keys.length ? '/settings' : '/provider')} style={{ borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 12, gap: 2 }}><Row style={{ gap: 8 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fine ? c.accent2 : c.warn }} /><T size={13} w={700}>{keys.length ? t(`${fine} من ${keys.length} مفاتيح جاهزة`, `${fine} of ${keys.length} keys ready`) : t('اربط أول مفتاح', 'Connect a key')}</T></Row><T size={12} dim lines={1}>{keys.length ? keys.map(k => k.name).join('، ') : t('مجاني من Gemini', 'Free from Gemini')}</T></Pressable>
  </View>
}
export default function TabsLayout() {
  const c = useColors(), { bottom } = useSafeAreaInsets(), { width } = useWindowDimensions(), wide = width >= 900
  const tab = (name: string) => <Tabs.Screen key={name} name={name} options={{ title: pages[name][1](), tabBarIcon: ({ color }: { color: unknown }) => <Icon name={pages[name][0]} size={23} color={color as string} /> }} />
  return <Tabs {...(wide ? { tabBar: (b: Bar) => <Side {...b} /> } : {})} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom' /* the start side, so the right in Arabic */, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontFamily: 'Plex_500', fontSize: width < 400 ? 11 : 12, lineHeight: 20 }, tabBarStyle: { backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderTopWidth: 1, borderRadius: 26, height: 76, marginHorizontal: Math.max(14, (width - 680) / 2), marginBottom: bottom + 10, marginTop: 4, paddingTop: 7, paddingBottom: 9, boxShadow: '0 10px 30px rgba(3, 30, 20, 0.14)' }, sceneStyle: { backgroundColor: c.bg } }}>
    {['chats', 'index', 'events', 'tools', 'files', 'settings'].map(tab)}
  </Tabs>
}
