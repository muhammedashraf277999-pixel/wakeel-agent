import { AppRegistry, AppState, PermissionsAndroid, Platform } from 'react-native'
import Native from '../modules/wakeel-native'
import { engine } from './engine'
import { getSecret, setSecret } from './secure'

let end = () => {}
// Runs for as long as the service lives, also when it started after a reboot and no screen was ever opened.
AppRegistry.registerHeadlessTask('WakeelEngine', () => async () => {
  const me = await engine.call('POST', '/restore').catch(() => null)
  if (!me && AppState.currentState !== 'active') return Native.setBackground(false) // nobody is signed in
  await new Promise<void>(r => { end = r })
})
export const hasBackground = true
export const backgroundOn = async () => (await getSecret('background')) !== '0'
export const hasControl = Native.hasControl()
/** Keeps the app out of the recent-apps preview while the lock is on. */
export const hideRecents = (on: boolean) => Native.hideRecents(on)
let secrets = 0
/** Blocks screenshots and recording until the returned function is called. Only for the time a key or a password is on the screen. */
export function holdSecret() {
  if (++secrets === 1) Native.hideScreen(true).catch(() => {})
  return () => { if (--secrets === 0) Native.hideScreen(false).catch(() => {}) }
}
export const pickTime = (h: number, m: number) => Native.pickTime(h, m)
export const pickDate = (y: number, m: number, d: number) => Native.pickDate(y, m, d)
export const unrestricted = () => Native.unrestricted()
export const canBeExact = () => Native.canBeExact()
/** Opens Android's own switch for alerts at their minute. */
export const askExact = () => { Native.askExact() }
/** What stops an alert from being seen at its time, the worst first. */
export type Hold = 'blocked' | 'off' | 'late' | null
export const alertHold = async (): Promise<Hold> => (!Native.canNotify() ? 'blocked' : !await backgroundOn() ? 'off' : !Native.canBeExact() ? 'late' : null)
/** Lets Android show alerts: its own question first, and its page when it no longer asks. */
export async function allowAlerts() {
  if (Number(Platform.Version) >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS')
  if (!Native.canNotify()) Native.openAppInfo()
}
/** With every reminder that is saved: may it be shown at all? The rest is offered by a card on the screen. */
export async function askAlerts() { if (Number(Platform.Version) >= 33 && !Native.canNotify()) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS') }
export const openControlSettings = () => { Native.openControlSettings() }
/** Closes every part of the app, the service too, and opens it again. */
export const restart = () => { Native.restart() }
export const openAppInfo = () => { Native.openAppInfo() }
export const openMakerSettings = () => { Native.openMakerSettings() }
/** Called at sign in: on unless the person turned it off. */
export async function startBackground() { try { if (await backgroundOn()) Native.setBackground(true) } catch {} } // the app opens without it too
export function stopBackground() { Native.setBackground(false); end(); end = () => {} }
export async function changeBackground(on: boolean) {
  await setSecret('background', on ? '1' : '0')
  if (on) Native.setBackground(true); else stopBackground()
}
/** The two system questions that decide whether Android lets the agent keep working while the phone sleeps. */
export async function askForPermissions() {
  if (Number(Platform.Version) >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS')
  if (!Native.unrestricted()) Native.askUnrestricted()
}
export async function askCalendar() {
  const r = await PermissionsAndroid.requestMultiple(['android.permission.READ_CALENDAR', 'android.permission.WRITE_CALENDAR'])
  if (Object.values(r).includes('never_ask_again')) Native.openAppInfo()
}
export const askTile = () => Native.askTile()
export const openAssistant = () => Native.openAssistant()
