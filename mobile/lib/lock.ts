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
  const v = await getSecret('lock').then(x => x === '1', () => true) // unreadable counts as locked, and the lock screen has its ways in
  set(v)
  await hideRecents(v)
}
let waiting = 0
/** Null when the person is let in, or why not. */
export async function askPhone(): Promise<null | string> {
  if (Platform.OS === 'web') return null
  // Android drops a request made while the app is leaving the screen and never answers it. Left there, it blocks every one after it.
  if (Platform.OS === 'android') { await Local.cancelAuthenticate().catch(() => {}); if (waiting) await new Promise(r => setTimeout(r, 400)) }
  waiting++
  try {
    const r = await Local.authenticateAsync({ promptMessage: t('افتح وكيلي', 'Unlock Wakeel'), disableDeviceFallback: false })
    if (r.success) return null
    return r.error === 'user_cancel' || r.error === 'app_cancel' || r.error === 'system_cancel' ? '' : r.error === 'lockout' ? t('محاولات كتير. اقفل شاشة الموبايل وافتحها بالرقم السري، وجرب تاني.', 'Too many tries. Lock your phone, open it with its PIN, and try again.')
      : r.error === 'not_enrolled' ? t('موبايلك مفيهوش بصمة ولا رقم سري. افتح بكلمة مرور حسابك.', 'Your phone has no fingerprint or PIN. Use your account password.') : t('البصمة ما اشتغلتش. جرب تاني، أو افتح بكلمة مرور حسابك.', 'The fingerprint did not work. Try again, or use your account password.')
  } catch { return t('البصمة ما اشتغلتش. جرب تاني، أو افتح بكلمة مرور حسابك.', 'The fingerprint did not work. Try again, or use your account password.') } finally { waiting-- }
}
/** False when the person closed the question. Says why when it could not be asked. */
export async function unlock() { const no = await askPhone(); if (no) throw new Error(no); return no === null }
export async function changeLock(v: boolean) {
  const none = Platform.OS !== 'web' && (await Local.getEnrolledLevelAsync()) === Local.SecurityLevel.NONE
  if (v && none) throw new Error(t('فعّل بصمة أو رقم سري في إعدادات الموبايل الأول', 'Set a fingerprint or PIN on your phone first'))
  // A phone that lost its own lock has nothing to ask with. Whoever is here came in with the account's password.
  if (!none && !(await unlock())) return
  await setSecret('lock', v ? '1' : '0')
  await hideRecents(v)
  set(v)
}
