import { Image, View } from 'react-native'
import { PHOTOS } from '../lib/photos'
import { t } from '../lib/i18n'
import { T } from './ui'

/** The real photograph of a dish or an exercise, with its owner's name as the licence asks. Nothing when there is none. */
export function Pic({ id, name, tall = 190 }: { id?: string; name: string; tall?: number }) {
  const p = id ? PHOTOS[id] : undefined
  return p ? <View style={{ gap: 2, alignSelf: 'stretch' }}><Image source={p.src} accessibilityLabel={name} resizeMode="cover" style={{ width: '100%', height: tall, borderRadius: 14 }} /><T size={11} dim lines={1}>{t(`الصورة: ${p.by} · ${p.licence}`, `Photo: ${p.by} · ${p.licence}`)}</T></View> : null
}
