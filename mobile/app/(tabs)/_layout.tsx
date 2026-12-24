import { useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { router, Tabs } from 'expo-router'
import { useNavigationState } from 'expo-router/react-navigation'
import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Glyph, Icon, Press, Row, T, useColors, type IconName } from '../../components/ui'
import { useApi } from '../../lib/api'
import { t, useLang } from '../../lib/i18n'
import { setMenu, useMenu } from '../../lib/menu'
import { sections } from '../../lib/tools'

type Bar = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0]
const pages: Record<string, [IconName, () => string]> = { chats: ['chatbubbles', () => t('الشات', 'Chat')], index: ['checkmark-done', () => t('المهام', 'Tasks')], events: ['calendar', () => t('المواعيد', 'Calendar')], tools: ['apps', () => t('الأقسام', 'Sections')], settings: ['settings', () => t('الإعدادات', 'Settings')] }

/** On a computer or a wide tablet: everything one press away, with what is running now. */
function Side({ state, onGo, width = 264 }: { state?: Bar['state']; /** Closes the menu of a phone. */ onGo?: () => void; width?: number }) {
  const c = useColors(), inset = useSafeAreaInsets(), client = useQueryClient()
  const me = useApi<{ name: string }>('/me').data, keys = useApi<{ id: string; name: string; refused: boolean; resting: number | null }[]>('/keys', 20_000).data ?? [], tasks = useApi<{ id: string; title: string; status: string }[]>('/tasks', 10_000).data ?? []
  const live = tasks.filter(x => ['running', 'queued', 'waiting_approval', 'waiting_quota', 'waiting_network'].includes(x.status)).slice(0, 2), fine = keys.filter(k => !k.refused && !k.resting).length
  const link = (icon: IconName, title: string, onPress: () => void, on = false, count = 0) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: on }} onPress={() => { onGo?.(); onPress() }} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? c.soft : hovered ? c.bg : 'transparent' })}>
    <Icon name={icon} size={20} color={on ? c.accent : c.dim} /><T size={15} w={on ? 700 : 500} color={on ? c.accent : c.text} style={{ flex: 1 }}>{title}</T>{count ? <View style={{ minWidth: 22, borderRadius: 11, backgroundColor: c.accent, alignItems: 'center' }}><T size={12} w={700} color={c.onAccent}>{count}</T></View> : null}</Pressable>
  return <View accessibilityRole="menu" style={{ width, paddingTop: inset.top + 18, paddingBottom: inset.bottom + 14, paddingHorizontal: 14, gap: 4, backgroundColor: c.card, borderColor: c.line, borderStartWidth: 0, borderEndWidth: 1 }}>
    <Row style={{ paddingHorizontal: 6, marginBottom: 14 }}><Glyph icon="sparkles" size={40} tone="main" />
      <View style={{ flex: 1 }}><T w={700} size={17}>{t('وكيلي', 'Wakeel')}</T><T size={12} dim lines={1}>{me?.name ?? ''}</T></View></Row>
    <Press accessibilityRole="button" accessibilityLabel={t('مهمة بتفاصيل', 'Detailed task')} onPress={() => { onGo?.(); router.push('/new') }} style={{ minHeight: 46, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><LinearGradient colors={[c.accent2, c.accent]} style={StyleSheet.absoluteFill} /><Icon name="add" color={c.onAccent} /><T w={700} color={c.onAccent}>{t('مهمة جديدة', 'New task')}</T></Press>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }} showsVerticalScrollIndicator={false}>
    {state ? <>{state.routes.map((r, i) => pages[r.name] ? link(pages[r.name][0], pages[r.name][1](), () => { router.navigate(r.name === 'index' ? '/' : `/${r.name}` as '/events'); if (i === state.index) client.invalidateQueries() }, i === state.index, r.name === 'index' ? live.length : 0) : null)}
    <View style={{ height: 1, backgroundColor: c.line, marginVertical: 10 }} /></> : null}
    {sections().map(s => link(s.icon, s.title, () => router.push(`/section/${s.id}`)))}
    {link('mic', t('كلّمه بصوتك', 'Talk to it'), () => router.push('/talk'))}
    {state ? null : link('apps', t('كل الأدوات', 'All tools'), () => router.navigate('/tools'))}
    </ScrollView>
    {live.length ? <View style={{ gap: 6, marginBottom: 10 }}><T size={12} dim style={{ paddingHorizontal: 6 }}>{t('شغال دلوقتي', 'Running now')}</T>{live.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${t('افتح', 'Open')} ${x.title}`} onPress={() => { onGo?.(); router.push(`/task/${x.id}`) }} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 6, minHeight: 30 }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x.status === 'waiting_approval' ? c.warn : c.accent2 }} /><T size={13} lines={1} style={{ flex: 1 }}>{x.title}</T></Pressable>)}</View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t('حالة المفاتيح', 'Key status')} onPress={() => { onGo?.(); router.push(keys.length ? '/settings' : '/provider') }} style={{ borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 12, gap: 2 }}><Row style={{ gap: 8 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fine ? c.accent2 : c.warn }} /><T size={13} w={700}>{keys.length ? t(`${fine} من ${keys.length} مفاتيح جاهزة`, `${fine} of ${keys.length} keys ready`) : t('اربط أول مفتاح', 'Connect a key')}</T></Row><T size={12} dim lines={1}>{keys.length ? keys.map(k => k.name).join('، ') : t('مجاني من Gemini', 'Free from Gemini')}</T></Pressable>
  </View>
}
/** The same menu on a phone, sliding in from the start side over a dimmed screen. */
function Drawer() {
  const open = useMenu(), ar = useLang() === 'ar', { width } = useWindowDimensions(), size = Math.min(320, width * 0.84), move = useRef(new Animated.Value(0)).current, close = () => setMenu(false)
  useEffect(() => { move.setValue(0); if (open) Animated.timing(move, { toValue: 1, duration: 200, useNativeDriver: true }).start() }, [open, move])
  return <Modal visible={open} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close}><View style={{ flex: 1, flexDirection: 'row', direction: ar ? 'rtl' : 'ltr' }}>
    <Animated.View style={{ flexDirection: 'row' /* so the menu is as tall as the screen and scrolls */, transform: [{ translateX: move.interpolate({ inputRange: [0, 1], outputRange: [ar ? size : -size, 0] }) }] }}><Side width={size} onGo={close} /></Animated.View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('اقفل القائمة', 'Close the menu')} onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} />
  </View></Modal>
}
/** In a window, tabs that are not open stay behind this one: hidden here, or the keyboard and screen readers reach their buttons. */
function Seen({ id, children }: { id: string; children: ReactNode }) {
  const on = useNavigationState(s => s.routes[s.index].key === id)
  return <View style={{ flex: 1, ...({ visibility: on ? 'visible' : 'hidden' } as object) }}>{children}</View>
}
export default function TabsLayout() {
  const c = useColors(), { bottom } = useSafeAreaInsets(), { width } = useWindowDimensions(), wide = width >= 900
  const tab = (name: string) => <Tabs.Screen key={name} name={name} options={{ title: pages[name][1](), tabBarIcon: ({ color, focused }: { color: unknown; focused: boolean }) => <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? c.soft : 'transparent' }}><Icon name={(focused ? pages[name][0] : `${pages[name][0]}-outline`) as IconName} size={22} color={color as string} /></View> }} />
  return <><Tabs {...(wide ? { tabBar: (b: Bar) => <Side state={b.state} /> } : {})} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom' /* the start side, so the right in Arabic */, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontFamily: 'Plex_500', fontSize: width < 400 ? 11 : 12, lineHeight: 20 }, tabBarStyle: { backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderTopWidth: 1, borderRadius: 26, height: 76, marginHorizontal: Math.max(14, (width - 680) / 2), marginBottom: bottom + 10, marginTop: 4, paddingTop: 7, paddingBottom: 9, boxShadow: '0 2px 6px rgba(3, 30, 20, 0.06), 0 14px 34px rgba(3, 30, 20, 0.13)' }, sceneStyle: { backgroundColor: c.bg } }}
    {...(Platform.OS === 'web' ? { screenLayout: p => <Seen id={p.route.key}>{p.children}</Seen> } : {})}>
    {['chats', 'index', 'events', 'tools', 'settings'].map(tab)}
  </Tabs>{wide ? null : <Drawer />}</>
}
