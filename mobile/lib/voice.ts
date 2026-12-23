import Native from '../modules/wakeel-native'
import { getLang } from './i18n'
import { natural } from './natural'

/** What the person said, or null. */
export const listen = (voice?: string, _handsFree?: boolean) => Native.listen(voice ?? (getLang() === 'ar' ? 'ar-EG' : 'en-US'))
export const stopListening = () => {} // the system's screen ends by itself
/** `other` is the language of the lines that are not Arabic. */
export const speak = async (text: string, other = 'en-US') => { const s = await natural(text, other); return s && await Native.play(s).catch(() => false) ? true : Native.speak(text, other) }
/** The voice of the device, which starts at once and costs nothing. */
export const speakPlain = (text: string) => { Native.speak(text, 'en-US').catch(() => {}) }
export const speaking = () => Native.speaking()
export const stopSpeaking = () => Native.stopSpeaking()
export const manualStop = false
