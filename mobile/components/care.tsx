import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Alert, Platform, View } from 'react-native'
import { api, useApi, uuidv7 } from '../lib/api'
import { dayz } from '../engine/side'
import { t } from '../lib/i18n'
import { hasCamera, pickPhotos } from '../lib/transfer'
import { Button, Glyph, Icon, Press, Row, T, useColors, type IconName } from './ui'

export const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').replace(/[,٬\s]/g, '')
/** One thing at a time, what it said, and a fresh id for the next. */
export function useAct() {
  const client = useQueryClient(), [id, setId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState(''), [ok, setOk] = useState('')
  const act = async (k: string, fn: () => Promise<{ text?: string } | void>) => { if (busy) return; setBusy(k); setError(''); setOk(''); try { setOk((await fn())?.text ?? ''); setId(uuidv7()); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  return { id, busy, error, ok, act, setError }
}
export function Bin({ label, what, onPress, disabled }: { label: string; what: string; onPress: () => void; disabled?: boolean }) {
  const c = useColors(), sure = () => (Platform.OS === 'web' ? onPress() : Alert.alert(what, '', [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('امسح', 'Delete'), style: 'destructive', onPress }]))
  return <Press accessibilityRole="button" accessibilityLabel={label} hitSlop={8} disabled={disabled} onPress={sure} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={18} color={c.dim} /></Press>
}
/** One picture from the camera or the pictures of the device. */
export function Snap({ title, busy, disabled, onPhoto }: { title: string; busy: boolean; disabled?: boolean; onPhoto: (take: () => Promise<string | null>) => void }) {
  const take = (camera: boolean) => async () => (await pickPhotos(camera, false))[0]?.id ?? null
  return hasCamera ? <Row><Button style={{ flex: 1 }} icon="camera" busy={busy} disabled={disabled || busy} title={title} onPress={() => onPhoto(take(true))} /><Button kind="soft" icon="image" disabled={disabled || busy} title={t('من الصور', 'From photos')} onPress={() => onPhoto(take(false))} /></Row>
    : <Button icon="image" busy={busy} disabled={disabled || busy} title={t('اختار صورة', 'Choose a picture')} onPress={() => onPhoto(take(false))} />
}
export const cash = (n: number, coin = 'EGP') => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${coin === 'EGP' ? t('جنيه', 'EGP') : coin}`
/** Days from today, the way people say it. */
export const away = (d: string) => { const n = new Date(); return Math.round((+new Date(`${d}T12:00:00`) - +new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12)) / 86_400_000) }
export const inDays = (d: string) => { const n = away(d); return n < 0 ? t(`فات من ${dayz(-n)}`, `${-n} days ago`) : n === 0 ? t('النهارده', 'Today') : n === 1 ? t('بكرة', 'Tomorrow') : t(`بعد ${dayz(n)}`, `In ${n} days`) }
export const dateText = (s: string) => digits(s).replace(/\//g, '-'), isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(dateText(s))
/** What is kept for the home, and one way to change any part of it. */
export function useKeep<D>() {
  const q = useApi<D>('/keep', 30_000), a = useAct(), send = (part: string, key: string, args: object, after?: () => void) => a.act(key, async () => { const r = await api<{ text: string }>('POST', `/keep/${part}`, { id: a.id, ...args }); after?.(); return r })
  return { ...a, q, d: q.data, send, wrong: a.error || q.error?.message }
}
export const Head = ({ icon, title, sub, tone, children }: { icon: IconName; title: string; sub?: string; tone?: 'soft' | 'bad' | 'warn' | 'main'; children?: ReactNode }) => <Row><Glyph icon={icon} size={36} tone={tone} /><View style={{ flex: 1 }}><T w={700}>{title}</T>{sub ? <T size={13} dim>{sub}</T> : null}</View>{children}</Row>
export function Fill({ part, label }: { part: number; label: string }) { const c = useColors(), p = Math.max(0, Math.min(1, part)); return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }} style={{ height: 10, borderRadius: 5, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${p * 100}%`, height: 10, borderRadius: 5, backgroundColor: c.accent }} /></View> }
/** Values in order, oldest first. The last one is the one that stands out. */
export function Bars({ values, label }: { values: number[]; label: string }) { const c = useColors(), l = values.slice(-30), top = Math.max(...l), low = Math.min(...l); return l.length < 2 ? null : <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 44 }}>{l.map((v, i) => <View key={i} style={{ flex: 1, maxWidth: 14, borderRadius: 3, height: `${top === low ? 50 : 25 + (v - low) / (top - low) * 75}%`, backgroundColor: i === l.length - 1 ? c.accent : c.line }} />)}</View> }
export { dayz }
