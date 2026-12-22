import * as Local from 'expo-local-authentication'
import * as ScreenCapture from 'expo-screen-capture'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { getSecret, setSecret } from './secure'
import { t } from './i18n'

let on: boolean | null = null
const subs = new Set<() => void>()
const set = (v: boolean) => { on = v; subs.forEach(f => f()) }
export const useLockSetting = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => on)

// While the lock is on, Android also hides the app from screenshots, recording and the recent-apps preview.
const guard = (v: boolean) => Platform.OS === 'web' ? undefined : v ? ScreenCapture.preventScreenCaptureAsync() : ScreenCapture.allowScreenCaptureAsync()
export async function loadLock() {
  const v = (await getSecret('lock')) === '1'
  await guard(v)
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
  await guard(v)
  set(v)
}
