import { useState } from 'react'
import { Image, Linking, View } from 'react-native'
import { CLIPS, LESSONS, PHOTOS, type Photo } from '../lib/photos'
import { t } from '../lib/i18n'
import { Act, Acts, still, T, useColors } from './ui'

const Credit = ({ of }: { of: Photo }) => <T size={11} dim lines={1}>{t(`الصورة: ${of.by} · ${of.licence}`, `Photo: ${of.by} · ${of.licence}`)}</T>
/** The real photograph of a dish or an exercise, with its owner's name as the licence asks. Nothing when there is none.
 * An exercise with photographs of its stages shows them all in order: id, then id-2 and id-3. One with a clip can also be seen moving; `play` starts it. */
export function Pic({ id = '', name, tall = 190, play = false }: { id?: string; name: string; tall?: number; play?: boolean }) {
  const c = useColors(), clip = CLIPS[id], lesson = LESSONS[id], [asked, setAsked] = useState<boolean>(), on = !!clip && (asked ?? (play && !still)), all = on ? [clip] : [PHOTOS[id], PHOTOS[`${id}-2`], PHOTOS[`${id}-3`]].filter(Boolean)
  const at = on ? [t('الحركة كاملة', 'The whole move')] : all.length === 2 ? [t('البداية', 'Start'), t('نهاية الحركة', 'End of the move')] : [t('البداية', 'Start'), t('الحركة', 'The move'), t('النهاية', 'End')], many = all.length > 1
  if (!all.length && !clip && !lesson) return null
  const whole = many || !!clip || !!lesson, stack = whole && tall > 200 && (all[0]?.r ?? 0) > 1.2 // in a workout a wide picture takes the whole width, so the stages go one under the other
  return <View style={{ gap: 4, alignSelf: 'stretch' }}>{all.length ? <View style={{ flexDirection: stack ? 'column' : 'row', gap: 8 }}>{all.map((p, i) => <View key={`${on}${i}`} style={{ flex: stack ? undefined : 1, gap: 4, alignItems: 'center' }}>
    {/* An exercise is kept whole, because a cut picture can hide the hands or the feet. */}
    <View style={{ width: '100%', overflow: 'hidden', borderRadius: 14, backgroundColor: c.soft, ...(whole ? { aspectRatio: p.r, maxHeight: tall * 1.7 } : { height: tall }) }}><Image source={p.src} accessibilityLabel={whole ? `${name}${many ? `، ${i + 1}: ${at[i]}` : on ? `، ${at[0]}` : ''}` : name} resizeMode={whole ? 'contain' : 'cover'} style={{ width: '100%', height: '100%' }} /></View>{many ? <T size={12} w={500}>{`${i + 1}. ${at[i]}`}</T> : null}</View>)}</View> : null}
    {[...new Map(all.map(p => [p.by, p])).values()].map(p => <Credit key={p.by} of={p} />)}
    {clip ? <Acts><Act icon={on ? 'images' : 'play'} title={on ? t('شوف الصور', 'See the pictures') : t('شوف الحركة', 'See it moving')} onPress={() => setAsked(!on)} /></Acts> : lesson ? <Acts><Act icon="logo-youtube" title={t('شرح بالفيديو على يوتيوب', 'Video lesson on YouTube')} onPress={() => void Linking.openURL(`https://www.youtube.com/watch?v=${lesson.video}`)} /><T size={11} dim lines={1} style={{ flexShrink: 1 }}>{lesson.channel}</T></Acts> : null}</View>
}
