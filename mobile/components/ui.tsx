import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { LinearGradient } from 'expo-linear-gradient'
import { router, useFocusEffect } from 'expo-router'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useColorScheme, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { holdSecret } from '../lib/background'
import { getLang, statusText, t, useTheme } from '../lib/i18n'
import { setMenu } from '../lib/menu'

const light = { bg: '#F6F8F6', card: '#FFFFFF', line: '#E4E9E5', text: '#0B1612', dim: '#586660', accent: '#0A6A4D', accent2: '#12946C', onAccent: '#FFFFFF', soft: '#E6F3EC', glow: '#DDEFE6', heroA: '#062A20', heroB: '#0E7557', warn: '#9A5B00', warnSoft: '#FBEFD9', bad: '#B3261E', badSoft: '#FBE9E7' }
const dark: typeof light = { bg: '#070A09', card: '#0F1513', line: '#1E2824', text: '#F0F5F2', dim: '#94A39C', accent: '#5BDCAE', accent2: '#34BC90', onAccent: '#03201A', soft: '#11271E', glow: '#0B2018', heroA: '#07211A', heroB: '#0D5741', warn: '#F0B65A', warnSoft: '#33270F', bad: '#FF9A90', badSoft: '#3A1B18' }
export const useDark = () => { const sys = useColorScheme(), t = useTheme(); return t === 'auto' ? sys === 'dark' : t === 'dark' }
export const useColors = () => (useDark() ? dark : light)
export type IconName = keyof typeof Ionicons.glyphMap
const font = { 400: 'Plex_400', 500: 'Plex_500', 700: 'Plex_700' } as const

/** Text that can be marked and copied: on in the settings, off inside anything that is pressed. */
const Marked = createContext(false)
/** No screenshots while `on` and this screen is the one in front. */
export const useSecret = (on: boolean) => useFocusEffect(useCallback(() => (on ? holdSecret() : undefined), [on]))
export function T({ children, size = 15, w = 400, dim, color, style, lines, selectable }: { children: ReactNode; size?: number; w?: 400 | 500 | 700; dim?: boolean; color?: string; style?: StyleProp<TextStyle>; lines?: number; selectable?: boolean }) {
  const c = useColors()
  const ar = getLang() === 'ar', marked = useContext(Marked)
  // On phones 'left' means the start of the line, so Arabic is already on the right.
  return <Text numberOfLines={lines} selectable={selectable ?? marked} style={[{ fontFamily: font[w], fontSize: size, lineHeight: size * 1.6, color: color ?? (dim ? c.dim : c.text), textAlign: ar && Platform.OS === 'web' ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr' }, style]}>{children}</Text>
}
export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color ?? useColors().text} />
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>

/** People who ask their device for less motion get none. */
/** The person asked the device for less motion. */
export let still = false
AccessibilityInfo.isReduceMotionEnabled().then(v => { still = v }, () => {})
AccessibilityInfo.addEventListener('reduceMotionChanged', v => { still = v })
const tick = () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}) }
/** Press feedback used by every touchable: a small spring and a light tick. */
export function Press({ onPress, style, children, ...p }: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const s = useRef(new Animated.Value(1)).current
  const to = (v: number) => { if (!still) Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 3 }).start() }
  const flat = StyleSheet.flatten(style) ?? {}
  return <Animated.View style={{ transform: [{ scale: s }], flex: flat.flex }}><Pressable {...p} onPressIn={() => to(0.97)} onPressOut={() => to(1)} onPress={e => { tick(); onPress?.(e) }} style={[style, flat.flex ? { flex: undefined } : null]}><Marked.Provider value={false}>{children}</Marked.Provider></Pressable></Animated.View>
}
/** Content rises in once, in order. */
export function Rise({ i = 0, children }: { i?: number; children: ReactNode }) {
  const a = useRef(new Animated.Value(still ? 1 : 0)).current
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 280, delay: Math.min(i, 6) * 35, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start() }, [a, i])
  return <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>
}

export function Card({ children, onPress, onLongPress, style, label }: { children: ReactNode; onPress?: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useColors()
  const s = [{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 20, padding: 16, gap: 8, boxShadow: '0 1px 2px rgba(6, 30, 22, 0.05), 0 10px 28px rgba(6, 30, 22, 0.05)' }, style]
  return onPress ? <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onLongPress={onLongPress} style={s}>{children}</Press> : <View style={s}>{children}</View>
}
/** An icon on its own soft square, the same everywhere. */
export function Glyph({ icon, size = 42, tone = 'soft' }: { icon: IconName; size?: number; tone?: 'soft' | 'bad' | 'warn' | 'main' }) {
  const c = useColors(), [bg, fg] = { soft: [c.soft, c.accent], bad: [c.badSoft, c.bad], warn: [c.warnSoft, c.warn], main: [c.heroA, '#FFFFFF'] }[tone]
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{tone === 'main' ? <LinearGradient colors={[c.heroB, c.heroA]} style={StyleSheet.absoluteFill} /> : null}<Icon name={icon} size={Math.round(size * 0.48)} color={fg} /></View>
}
/** What can be done with a result: small, side by side, so the result itself leads. What opens from one of them takes the whole line. */
export const Acts = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{children}</View>
export function Act({ icon, title, onPress, disabled, busy, open }: { icon: IconName; title: string; onPress: () => void; disabled?: boolean; busy?: boolean; /** For one that opens something below. */ open?: boolean }) {
  const c = useColors()
  return <Press accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled || !!busy, ...(open === undefined ? {} : { expanded: open }) }} disabled={disabled || busy} hitSlop={4} onPress={onPress} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, borderRadius: 20, borderWidth: 1, borderColor: open ? c.accent : c.line, backgroundColor: open ? c.soft : c.card, opacity: disabled ? 0.55 : 1 }}>
    {busy ? <ActivityIndicator size="small" color={c.accent} /> : <Icon name={icon} size={16} color={open ? c.accent : c.dim} />}<T size={13} w={500} color={open ? c.accent : undefined}>{title}</T></Press>
}
/** A short way into a screen. Tiles sit two in a row on a phone and four on a wide screen, all the same width. */
export function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { width } = useWindowDimensions(), four = (width >= 900 ? width - 264 : width) >= 720 // the side menu takes 264
  return <View style={{ flexGrow: 1, flexBasis: four ? '22%' : '45%', maxWidth: four ? '24%' : '49%' }}><Card label={label} onPress={onPress} style={{ paddingVertical: 14, paddingHorizontal: 12 }}><Row style={{ gap: 10 }}><Glyph icon={icon} size={36} /><T w={500} size={14} lines={2} style={{ flex: 1 }}>{label}</T></Row></Card></View>
}
export const Tiles = ({ title, children }: { title?: string; children: ReactNode }) => <View style={{ gap: 8 }}>{title ? <T w={700}>{title}</T> : null}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View></View>
export function Button({ title, onPress, kind = 'main', busy, disabled, need, icon, style }: { /** Names of what is still missing. The button stays alive, and a press says them. */ need?: (string | false | null | undefined)[]; title: string; onPress: () => void; kind?: 'main' | 'soft' | 'bad'; busy?: boolean; disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const c = useColors()
  const [bg, fg] = { main: [c.accent, c.onAccent], soft: [c.card, c.text], bad: [c.badSoft, c.bad] }[kind]
  const off = busy || disabled, [told, setTold] = useState(false), miss = need?.filter(Boolean).join(t('، ', ', ')) ?? '', waits = !busy && (disabled ? kind === 'main' && !need : !!miss)
  // A button that is not ready says so when it is pressed, instead of looking broken.
  useEffect(() => { if (!told) return; const w = setTimeout(() => setTold(false), 5000); return () => clearTimeout(w) }, [told])
  const says = told && waits ? miss ? t(`ناقص: ${miss}`, `Missing: ${miss}`) : t('كمّل الخانات الناقصة الأول', 'Fill in what is missing first') : title
  return <Press accessibilityRole="button" accessibilityLabel={says} accessibilityLiveRegion="polite" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={waits ? undefined : off} onPress={() => (waits ? setTold(true) : onPress())}
    style={[{ backgroundColor: bg, borderRadius: 15, minHeight: 50, paddingHorizontal: 18, borderWidth: 1, borderColor: kind === 'soft' ? c.line : kind === 'main' ? 'rgba(255,255,255,0.14)' : 'transparent', boxShadow: kind === 'main' && !off ? '0 1px 2px rgba(6, 60, 42, 0.25), 0 8px 20px rgba(6, 90, 64, 0.20)' : kind === 'soft' ? '0 1px 2px rgba(6, 30, 22, 0.05)' : undefined, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: off && !told ? 0.5 : 1 }, style]}>
    {kind === 'main' ? <LinearGradient colors={[c.accent2, c.accent]} style={StyleSheet.absoluteFill} /> : null}
    {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={19} color={kind === 'soft' ? c.accent : fg} /> : null}
    <T w={500} color={fg}>{says}</T>
  </Press>
}
export function Field({ label, hint, ltr, style, ...p }: TextInputProps & { label: string; hint?: string; ltr?: boolean }) {
  const c = useColors(), [on, setOn] = useState(false)
  const right = getLang() === 'ar' && !ltr
  useSecret(!!p.secureTextEntry && (on || !!p.value))
  return <View style={{ gap: 6 }}>
    <T w={500} size={14}>{label}</T>
    <TextInput accessibilityLabel={label} placeholderTextColor={c.dim} {...p} onFocus={e => { setOn(true); p.onFocus?.(e) }} onBlur={e => { setOn(false); p.onBlur?.(e) }}
      style={[{ fontFamily: font[400], fontSize: 16, color: c.text, backgroundColor: c.card, borderColor: on ? c.accent : c.line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 50, boxShadow: on ? `0 0 0 3px ${c.soft}` : undefined, ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}), textAlign: right ? 'right' : 'left', writingDirection: right ? 'rtl' : 'ltr' }, p.multiline && { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }, style]} />
    {hint ? <T size={13} dim>{hint}</T> : null}
  </View>
}
export function Chips<V extends string | number>({ items, value, onChange }: { items: { v: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors()
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {items.map(i => <Pressable key={i.v} accessibilityRole="radio" accessibilityState={{ checked: i.v === value }} onPress={() => { tick(); onChange(i.v) }}
      style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: i.v === value ? c.accent : c.line, backgroundColor: i.v === value ? c.soft : c.card }}>
      <T selectable={false} size={14} w={i.v === value ? 500 : 400} color={i.v === value ? c.accent : c.text}>{i.label}</T>
    </Pressable>)}
  </View>
}
/** What most people leave as it is, one press away. */
export function More({ title = t('خيارات أكتر', 'More options'), children }: { title?: string; children: ReactNode }) {
  const c = useColors(), [open, setOpen] = useState(false)
  return <><Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => { tick(); setOpen(!open) }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="options-outline" color={c.accent} /><T selectable={false} w={500} color={c.accent} style={{ flex: 1 }}>{title}</T><Icon name={open ? 'chevron-up' : 'chevron-down'} color={c.accent} /></Pressable>{open ? children : null}</>
}
export function Badge({ status }: { status: string }) {
  const c = useColors()
  const [bg, fg] = ['failed', 'cancelled'].includes(status) ? [c.badSoft, c.bad] : ['waiting_approval', 'waiting_network', 'waiting_quota', 'waiting_phone'].includes(status) ? [c.warnSoft, c.warn] : [c.soft, c.accent]
  return <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1 }}><T size={12} w={500} color={fg}>{statusText(status)}</T></View>
}
export function Note({ text, bad, good }: { text: string; bad?: boolean; /** It was done. */ good?: boolean }) {
  const c = useColors()
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: bad ? c.badSoft : good ? c.soft : c.warnSoft, borderRadius: 14, padding: 12 }}><T size={14} color={bad ? c.bad : good ? c.accent : c.warn}>{text.replace(/\d{4}-\d\d-\d\d/g, '\u2066$&\u2069')}</T></View>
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
    <Glyph icon={icon} size={64} />
    <T size={18} w={700} style={{ textAlign: 'center' }}>{title}</T>
    <T dim style={{ textAlign: 'center' }}>{text}</T>{children}
  </View>

export function Screen({ copy = false, title, back, end, wide, action, children, onRefresh, refreshing, footer }: { /** Its text can be marked and copied. */ copy?: boolean; title: string; back?: boolean; /** Opens at the last line and follows new ones, as a chat does. */ end?: boolean; /** Uses the width of a tablet or a large window. */ wide?: boolean; action?: ReactNode; children: ReactNode; onRefresh?: () => void; refreshing?: boolean; footer?: ReactNode }) {
  const c = useColors(), narrow = useWindowDimensions().width < 900, inset = useSafeAreaInsets(), scroll = useRef<ComponentRef<typeof ScrollView>>(null), low = useRef(true), [down, setDown] = useState(false)
  return <Marked.Provider value={copy}><KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
    <LinearGradient pointerEvents="none" colors={[c.glow, c.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 200 }} />
    <Row style={{ paddingHorizontal: 16, minHeight: 60, borderBottomWidth: 1, borderColor: down ? c.line : 'transparent' }}>
      {back ? <Pressable accessibilityRole="button" accessibilityLabel={t('رجوع', 'Back')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.soft : c.card })}><Icon name={getLang() === 'ar' ? 'chevron-forward' : 'chevron-back'} size={20} /></Pressable>
        : narrow ? <Pressable accessibilityRole="button" accessibilityLabel={t('القائمة', 'Menu')} hitSlop={12} onPress={() => { tick(); setMenu(true) }}><Icon name="menu" size={28} /></Pressable> : null}
      <T size={back ? 18 : 26} w={700} lines={1} style={{ flex: 1 }}>{title}</T>{action}
    </Row>
    <ScrollView ref={scroll} scrollEventThrottle={100} onScroll={e => { const n = e.nativeEvent; setDown(n.contentOffset.y > 6); if (end) low.current = n.contentOffset.y + n.layoutMeasurement.height > n.contentSize.height - 120 }} onContentSizeChange={end ? () => { if (low.current) scroll.current?.scrollToEnd({ animated: false }) } : undefined} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12, paddingBottom: 32, width: '100%', maxWidth: wide ? 1040 : 720, alignSelf: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} /> : undefined}>{children}</ScrollView>
    {footer ? <View style={{ gap: 10, padding: 16, paddingBottom: 16 + (back ? inset.bottom : 0), width: '100%', maxWidth: 720, alignSelf: 'center' }}>{footer}</View> : null}
  </KeyboardAvoidingView></Marked.Provider>
}
