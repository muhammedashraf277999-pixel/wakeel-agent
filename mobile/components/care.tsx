import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert, Platform } from 'react-native'
import { uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { hasCamera, pickPhotos } from '../lib/transfer'
import { Button, Icon, Press, Row, useColors } from './ui'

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
