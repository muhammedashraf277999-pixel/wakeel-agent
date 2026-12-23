import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useColorScheme, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getLang, statusText, t, useTheme } from '../lib/i18n'
import { setMenu } from '../lib/menu'

const light = { bg: '#F3F6F3', card: '#FFFFFF', line: '#DCE4DE', text: '#0E1B16', dim: '#586860', accent: '#0B6E50', accent2: '#12936B', onAccent: '#FFFFFF', soft: '#DFF1E8', glow: '#CDEBDD', heroA: '#0A3B2D', heroB: '#0F7A5A', warn: '#9A5B00', warnSoft: '#FBEFD9', bad: '#B3261E', badSoft: '#FBE9E7' }
const dark: typeof light = { bg: '#080C0B', card: '#111816', line: '#1F2A26', text: '#EDF4F0', dim: '#93A49C', accent: '#55D6A8', accent2: '#2FB388', onAccent: '#04201A', soft: '#12291F', glow: '#0E2A20', heroA: '#0B2A21', heroB: '#0E5A43', warn: '#F0B65A', warnSoft: '#33270F', bad: '#FF9A90', badSoft: '#3A1B18' }
export const useDark = () => { const sys = useColorScheme(), t = useTheme(); return t === 'auto' ? sys === 'dark' : t === 'dark' }
export const useColors = () => (useDark() ? dark : light)
export type IconName = keyof typeof Ionicons.glyphMap
const font = { 400: 'Plex_400', 500: 'Plex_500', 700: 'Plex_700' } as const

export function T({ children, size = 15, w = 400, dim, color, style, lines, selectable }: { children: ReactNode; size?: number; w?: 400 | 500 | 700; dim?: boolean; color?: string; style?: StyleProp<TextStyle>; lines?: number; selectable?: boolean }) {
  const c = useColors()
  const ar = getLang() === 'ar'
  // On phones 'left' means the start of the line, so Arabic is already on the right.
  return <Text numberOfLines={lines} selectable={selectable} style={[{ fontFamily: font[w], fontSize: size, lineHeight: size * 1.6, color: color ?? (dim ? c.dim : c.text), textAlign: ar && Platform.OS === 'web' ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr' }, style]}>{children}</Text>
}
export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color ?? useColors().text} />
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>

const tick = () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}) }
/** Press feedback used by every touchable: a small spring and a light tick. */
export function Press({ onPress, style, children, ...p }: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const s = useRef(new Animated.Value(1)).current
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 4 }).start()
  const flat = StyleSheet.flatten(style) ?? {}
  return <Animated.View style={{ transform: [{ scale: s }], flex: flat.flex }}><Pressable {...p} onPressIn={() => to(0.97)} onPressOut={() => to(1)} onPress={e => { tick(); onPress?.(e) }} style={[style, flat.flex ? { flex: undefined } : null]}>{children}</Pressable></Animated.View>
}
/** Content rises in once, in order. */
export function Rise({ i = 0, children }: { i?: number; children: ReactNode }) {
  const a = useRef(new Animated.Value(0)).current
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 320, delay: Math.min(i, 8) * 45, useNativeDriver: true }).start() }, [a, i])
  return <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>
}

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useColors()
  const s = [{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 20, padding: 16, gap: 8, boxShadow: '0 6px 20px rgba(6, 40, 28, 0.05)' }, style]
  return onPress ? <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s}>{children}</Press> : <View style={s}>{children}</View>
}
/** A short way into a screen. Tiles sit two in a row on a phone and four on a wide screen, all the same width. */
export function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors(), { width } = useWindowDimensions(), four = (width >= 900 ? width - 264 : width) >= 720 // the side menu takes 264
  return <View style={{ flexGrow: 1, flexBasis: four ? '22%' : '45%', maxWidth: four ? '24%' : '49%' }}><Card label={label} onPress={onPress} style={{ paddingVertical: 14, paddingHorizontal: 12 }}><Row style={{ gap: 8 }}><Icon name={icon} color={c.accent} /><T w={500} size={14} lines={2} style={{ flex: 1 }}>{label}</T></Row></Card></View>
}
export const Tiles = ({ title, children }: { title?: string; children: ReactNode }) => <View style={{ gap: 8 }}>{title ? <T w={700}>{title}</T> : null}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View></View>
export function Button({ title, onPress, kind = 'main', busy, disabled, icon, style }: { title: string; onPress: () => void; kind?: 'main' | 'soft' | 'bad'; busy?: boolean; disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const c = useColors()
  const [bg, fg] = { main: [c.accent, c.onAccent], soft: [c.soft, c.accent], bad: [c.badSoft, c.bad] }[kind]
  const off = busy || disabled
  return <Press accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
    style={[{ backgroundColor: bg, borderRadius: 16, minHeight: 52, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: off ? 0.5 : 1 }, style]}>
    {kind === 'main' ? <LinearGradient colors={[c.accent2, c.accent]} style={StyleSheet.absoluteFill} /> : null}
    {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} /> : null}
    <T w={500} color={fg}>{title}</T>
  </Press>
}
export function Field({ label, hint, ltr, style, ...p }: TextInputProps & { label: string; hint?: string; ltr?: boolean }) {
  const c = useColors()
  const right = getLang() === 'ar' && !ltr
  return <View style={{ gap: 6 }}>
    <T w={500} size={14}>{label}</T>
    <TextInput accessibilityLabel={label} placeholderTextColor={c.dim} {...p}
      style={[{ fontFamily: font[400], fontSize: 16, color: c.text, backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 50, textAlign: right ? 'right' : 'left', writingDirection: right ? 'rtl' : 'ltr' }, p.multiline && { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }, style]} />
    {hint ? <T size={13} dim>{hint}</T> : null}
  </View>
}
export function Chips<V extends string | number>({ items, value, onChange }: { items: { v: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors()
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {items.map(i => <Pressable key={i.v} accessibilityRole="radio" accessibilityState={{ checked: i.v === value }} onPress={() => { tick(); onChange(i.v) }}
      style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: i.v === value ? c.accent : c.line, backgroundColor: i.v === value ? c.soft : c.card }}>
      <T size={14} w={i.v === value ? 500 : 400} color={i.v === value ? c.accent : c.text}>{i.label}</T>
    </Pressable>)}
  </View>
}
/** What most people leave as it is, one press away. */
export function More({ title = t('خيارات أكتر', 'More options'), children }: { title?: string; children: ReactNode }) {
  const c = useColors(), [open, setOpen] = useState(false)
  return <><Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => { tick(); setOpen(!open) }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="options-outline" color={c.accent} /><T w={500} color={c.accent} style={{ flex: 1 }}>{title}</T><Icon name={open ? 'chevron-up' : 'chevron-down'} color={c.accent} /></Pressable>{open ? children : null}</>
}
export function Badge({ status }: { status: string }) {
  const c = useColors()
  const [bg, fg] = ['failed', 'cancelled'].includes(status) ? [c.badSoft, c.bad] : ['waiting_approval', 'waiting_network', 'waiting_quota', 'waiting_phone'].includes(status) ? [c.warnSoft, c.warn] : [c.soft, c.accent]
  return <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1 }}><T size={12} w={500} color={fg}>{statusText(status)}</T></View>
}
export function Note({ text, bad }: { text: string; bad?: boolean }) {
  const c = useColors()
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: bad ? c.badSoft : c.warnSoft, borderRadius: 14, padding: 12 }}><T size={14} color={bad ? c.bad : c.warn}>{text}</T></View>
}
export function Skeleton({ rows = 4 }: { rows?: number }) {
  const c = useColors(), a = useRef(new Animated.Value(0.45)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(a, { toValue: 0.45, duration: 700, useNativeDriver: true })]))
    loop.start(); return () => loop.stop()
  }, [a])
  return <View accessibilityLabel={t('جاري التحميل', 'Loading')} style={{ gap: 12 }}>{Array.from({ length: rows }, (_, i) => <Animated.View key={i} style={{ height: 84, borderRadius: 16, backgroundColor: c.line, opacity: a }} />)}</View>
}
export const Empty = ({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) =>
  <View style={{ alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 16 }}>
    <Icon name={icon} size={40} color={useColors().accent} />
    <T size={18} w={700} style={{ textAlign: 'center' }}>{title}</T>
    <T dim style={{ textAlign: 'center' }}>{text}</T>{children}
  </View>

export function Screen({ title, back, end, wide, action, children, onRefresh, refreshing, footer }: { title: string; back?: boolean; /** Opens at the last line and follows new ones, as a chat does. */ end?: boolean; /** Uses the width of a tablet or a large window. */ wide?: boolean; action?: ReactNode; children: ReactNode; onRefresh?: () => void; refreshing?: boolean; footer?: ReactNode }) {
  const c = useColors(), narrow = useWindowDimensions().width < 900, inset = useSafeAreaInsets(), scroll = useRef<ComponentRef<typeof ScrollView>>(null), low = useRef(true)
  return <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
    <LinearGradient pointerEvents="none" colors={[c.glow, c.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }} />
    <Row style={{ paddingHorizontal: 16, minHeight: 56 }}>
      {back ? <Pressable accessibilityRole="button" accessibilityLabel={t('رجوع', 'Back')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}><Icon name={getLang() === 'ar' ? 'chevron-forward' : 'chevron-back'} size={26} /></Pressable>
        : narrow ? <Pressable accessibilityRole="button" accessibilityLabel={t('القائمة', 'Menu')} hitSlop={12} onPress={() => { tick(); setMenu(true) }}><Icon name="menu" size={28} /></Pressable> : null}
      <T size={back ? 18 : 24} w={700} lines={1} style={{ flex: 1 }}>{title}</T>{action}
    </Row>
    <ScrollView ref={scroll} scrollEventThrottle={100} onScroll={end ? e => { const n = e.nativeEvent; low.current = n.contentOffset.y + n.layoutMeasurement.height > n.contentSize.height - 120 } : undefined} onContentSizeChange={end ? () => { if (low.current) scroll.current?.scrollToEnd({ animated: false }) } : undefined} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12, paddingBottom: 32, width: '100%', maxWidth: wide ? 1040 : 720, alignSelf: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} /> : undefined}>{children}</ScrollView>
    {footer ? <View style={{ gap: 10, padding: 16, paddingBottom: 16 + (back ? inset.bottom : 0), width: '100%', maxWidth: 720, alignSelf: 'center' }}>{footer}</View> : null}
  </KeyboardAvoidingView>
}
