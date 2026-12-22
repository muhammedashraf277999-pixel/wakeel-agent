import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useEffect, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getLang, statusText, t } from '../lib/i18n'

const light = { bg: '#F4F6F2', card: '#FFFFFF', line: '#DFE5DD', text: '#14201B', dim: '#5B6A62', accent: '#0F7A5A', onAccent: '#FFFFFF', soft: '#E2F0E9', warn: '#9A5B00', warnSoft: '#FBEFD9', bad: '#B3261E', badSoft: '#FBE9E7' }
const dark: typeof light = { bg: '#0D1311', card: '#161E1B', line: '#27322D', text: '#E9F0EC', dim: '#9AAAA2', accent: '#4CC79C', onAccent: '#06231A', soft: '#17332A', warn: '#F0B65A', warnSoft: '#33270F', bad: '#FF9A90', badSoft: '#3A1B18' }
export const useColors = () => (useColorScheme() === 'dark' ? dark : light)
export type IconName = keyof typeof Ionicons.glyphMap
const font = { 400: 'Plex_400', 500: 'Plex_500', 700: 'Plex_700' } as const

export function T({ children, size = 15, w = 400, dim, color, style, lines, selectable }: { children: ReactNode; size?: number; w?: 400 | 500 | 700; dim?: boolean; color?: string; style?: StyleProp<TextStyle>; lines?: number; selectable?: boolean }) {
  const c = useColors()
  const ar = getLang() === 'ar'
  return <Text numberOfLines={lines} selectable={selectable} style={[{ fontFamily: font[w], fontSize: size, lineHeight: size * 1.6, color: color ?? (dim ? c.dim : c.text), textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr' }, style]}>{children}</Text>
}
export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color ?? useColors().text} />
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useColors()
  const s = [{ backgroundColor: c.card, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 8 }, style]
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s, pressed && { opacity: 0.7 }]}>{children}</Pressable> : <View style={s}>{children}</View>
}
export function Button({ title, onPress, kind = 'main', busy, disabled, icon, style }: { title: string; onPress: () => void; kind?: 'main' | 'soft' | 'bad'; busy?: boolean; disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const c = useColors()
  const [bg, fg] = { main: [c.accent, c.onAccent], soft: [c.soft, c.accent], bad: [c.badSoft, c.bad] }[kind]
  const off = busy || disabled
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
    style={({ pressed }) => [{ backgroundColor: bg, borderRadius: 14, minHeight: 50, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.5 : pressed ? 0.8 : 1 }, style]}>
    {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} /> : null}
    <T w={500} color={fg}>{title}</T>
  </Pressable>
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
    {items.map(i => <Pressable key={i.v} accessibilityRole="radio" accessibilityState={{ checked: i.v === value }} onPress={() => onChange(i.v)}
      style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: i.v === value ? c.accent : c.line, backgroundColor: i.v === value ? c.soft : c.card }}>
      <T size={14} w={i.v === value ? 500 : 400} color={i.v === value ? c.accent : c.text}>{i.label}</T>
    </Pressable>)}
  </View>
}
export function Badge({ status }: { status: string }) {
  const c = useColors()
  const [bg, fg] = ['failed', 'cancelled'].includes(status) ? [c.badSoft, c.bad] : ['waiting_approval', 'offline'].includes(status) ? [c.warnSoft, c.warn] : [c.soft, c.accent]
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

export function Screen({ title, back, action, children, onRefresh, refreshing, footer }: { title: string; back?: boolean; action?: ReactNode; children: ReactNode; onRefresh?: () => void; refreshing?: boolean; footer?: ReactNode }) {
  const c = useColors(), inset = useSafeAreaInsets()
  return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
    <Row style={{ paddingHorizontal: 16, minHeight: 56 }}>
      {back ? <Pressable accessibilityRole="button" accessibilityLabel={t('رجوع', 'Back')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}><Icon name={getLang() === 'ar' ? 'chevron-forward' : 'chevron-back'} size={26} /></Pressable> : null}
      <T size={back ? 18 : 24} w={700} lines={1} style={{ flex: 1 }}>{title}</T>{action}
    </Row>
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12, paddingBottom: 32, width: '100%', maxWidth: 720, alignSelf: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} /> : undefined}>{children}</ScrollView>
    {footer ? <View style={{ padding: 16, paddingBottom: 16 + (back ? inset.bottom : 0), width: '100%', maxWidth: 720, alignSelf: 'center' }}>{footer}</View> : null}
  </View>
}
