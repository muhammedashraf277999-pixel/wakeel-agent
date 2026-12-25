import * as Local from 'expo-local-authentication'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { hideRecents } from './background'
import { getSecret, setSecret } from './secure'
import { t } from './i18n'

let on: boolean | null = null
const subs = new Set<() => void>()
const set = (v: boolean) => { on = v; subs.forEach(f => f()) }
export const useLockSetting = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => on)

export async function loadLock() {
  const v = (await getSecret('lock')) === '1'
  await hideRecents(v)
  set(v)
}
export async function unlock() {
  if (Platform.OS === 'web') return true
  return (await Local.authenticateAsync({ promptMessage: t('افتح وكيلي', 'Unlock Wakeel'), disableDeviceFallback: false })).success
}
export async function changeLock(v: boolean) {
  if (v && Platform.OS !== 'web' && (await Local.getEnrolledLevelAsync()) === Local.SecurityLevel.NONE)
    throw new Error(t('فعّل بصمة أو رقم سري في إعدادات الموبايل الأول', 'Set a fingerprint or PIN on your phone first'))
  if (!(await unlock())) return
  await setSecret('lock', v ? '1' : '0')
  await hideRecents(v)
  set(v)
}
