import Native from '../modules/wakeel-native'
import { api } from './api'
import { getLang } from './i18n'
import { natural } from './natural'
import { pickBytes } from './transfer'

/** What the person said, or null. */
export async function listen(voice?: string, _handsFree?: boolean): Promise<string | null> {
  // With no internet, Egyptian speech is recorded and understood on the phone, if that was downloaded.
  if ((voice ?? 'ar-EG') === 'ar-EG' && (await Native.health()).includes('الاتصال: مفيش') && (await api<{ ready: boolean }>('GET', '/ear')).ready) {
    const data = await Native.record(false).catch(() => undefined)
    if (data === null) return null // closed by the person
    if (data) return (await api<{ text: string }>('POST', '/transcribe', { name: 'voice.m4a', data })).text || null
  }
  return Native.listen(voice ?? (getLang() === 'ar' ? 'ar-EG' : 'en-US'))
}
export const stopListening = (_drop?: boolean) => {} // the system's screen ends by itself
/** The screen stays on during a voice conversation: a sleeping phone cannot listen. */
export const stayAwake = (on: boolean) => { try { void Native.stayAwake?.(on)?.catch(() => {}) } catch { /* an older phone part without it: the screen follows the phone's own setting */ } }
export const handsFreeWork = false
/** `other` is the language of the lines that are not Arabic. */
export const speak = async (text: string, other = 'en-US') => { const s = await natural(text, other); return s && await Native.play(s).catch(() => false) ? true : Native.speak(text, other) }
/** The voice of the device, which starts at once and costs nothing. */
export const speakPlain = (text: string) => { Native.speak(text, 'en-US').catch(() => {}) }
export const speaking = () => Native.speaking()
export const stopSpeaking = () => Native.stopSpeaking()
export const manualStop = false
/** The phone's own listening screen may close at a short pause, so what was heard waits a moment before it is used. */
export const cutsShort = true
/** A recording from the phone's recorder or camera. Many phones have no recorder that answers, and then a file is chosen. */
export const record = async (video = false) => { try { return await Native.record(video) } catch (e) { if (video) throw e; return (await pickBytes())?.data ?? null } }
export const playBytes = (d: Uint8Array) => Native.play(d)
export const canFilm = true
