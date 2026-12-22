import Native from '../modules/wakeel-native'
import { getLang } from './i18n'

/** What the person said, or null. */
export const listen = (voice?: string, _handsFree?: boolean) => Native.listen(voice ?? (getLang() === 'ar' ? 'ar-EG' : 'en-US'))
export const stopListening = () => {} // the system's screen ends by itself
/** `other` is the language of the lines that are not Arabic. */
export const speak = (text: string, other = 'en-US') => Native.speak(text, other)
export const speaking = () => Native.speaking()
export const stopSpeaking = () => Native.stopSpeaking()
export const manualStop = false
