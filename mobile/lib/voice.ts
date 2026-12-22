import Native from '../modules/wakeel-native'
import { getLang } from './i18n'

/** What the person said, or null. */
export const listen = () => Native.listen(getLang() === 'ar' ? 'ar-EG' : 'en-US')
export const stopListening = () => {} // the system's screen ends by itself
export const speak = (text: string) => Native.speak(text)
export const stopSpeaking = () => Native.stopSpeaking()
export const manualStop = false
