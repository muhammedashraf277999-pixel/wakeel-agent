import type { Film, Scene } from '../engine/film'
import type { FX } from '../engine/sound'
import { t } from './i18n'

export type { Film, Scene }
type List<K extends string> = { v: K; label: string }[]
const list = <K extends string>(o: Record<K, string>) => (Object.entries(o) as [K, string][]).map(([v, label]) => ({ v, label }))
/** The studio's choices in the person's words. The keys are those of the engine, so a missing one does not compile. */
export const kinds = (): List<Scene['kind']> => list({ real: t('لقطة حقيقية', 'Real clip'), drawn: t('مرسوم', 'Drawn'), photo: t('صورة متحركة', 'Moving picture'), mine: t('من عندي', 'My own') })
export const shapes = (): List<Film['shape']> => list({ tall: t('طولي 9:16 (ريلز وتيك توك)', 'Tall 9:16 (Reels, TikTok)'), wide: t('عرضي 16:9 (يوتيوب)', 'Wide 16:9 (YouTube)'), square: t('مربع 1:1', 'Square 1:1') })
export const places = (): List<Scene['place']> => list({ studio: t('استوديو', 'Studio'), home: t('بيت', 'Home'), office: t('مكتب', 'Office'), class: t('فصل', 'Classroom'), street: t('شارع', 'Street'), night: t('مدينة بالليل', 'City at night'), cafe: t('قهوة', 'Café'), shop: t('محل', 'Shop'), nature: t('طبيعة', 'Nature'), beach: t('بحر', 'Beach'), desert: t('صحرا', 'Desert'), clinic: t('عيادة', 'Clinic') })
export const lights = (): List<Scene['light']> => list({ day: t('نهار', 'Day'), sunset: t('غروب', 'Sunset'), night: t('ليل', 'Night'), soft: t('ناعمة', 'Soft') })
export const colors = (): List<Scene['color']> => list({ natural: t('طبيعي', 'Natural'), warm: t('دافي', 'Warm'), cool: t('بارد', 'Cool'), cinema: t('سينما', 'Cinema'), mono: t('أبيض وأسود', 'Black and white') })
export const angles = (): List<Scene['angle']> => list({ wide: t('بعيدة', 'Wide'), medium: t('متوسطة', 'Medium'), close: t('قريبة', 'Close') })
export const moves = (): List<Scene['move']> => list({ still: t('ثابتة', 'Still'), in: t('بتقرب', 'Move in'), out: t('بتبعد', 'Move out'), right: t('يمين', 'Right'), left: t('شمال', 'Left') })
export const cuts = (): List<Scene['cut']> => list({ cut: t('مباشر', 'Cut'), fade: t('ناعم', 'Fade'), slide: t('سحب', 'Slide'), zoom: t('زووم', 'Zoom'), wipe: t('مسح', 'Wipe') })
export const poses = (): List<Scene['people'][number]['pose']> => list({ talk: t('بيتكلم', 'Talking'), stand: t('واقف', 'Standing'), walk: t('ماشي', 'Walking'), wave: t('بيسلم', 'Waving'), point: t('بيشاور', 'Pointing'), think: t('بيفكر', 'Thinking'), cheer: t('فرحان', 'Cheering') })
export const moods = (): List<Scene['people'][number]['mood']> => list({ calm: t('هادي', 'Calm'), happy: t('مبسوط', 'Happy'), sad: t('زعلان', 'Sad'), surprised: t('مستغرب', 'Surprised'), serious: t('جاد', 'Serious') })
export const musics = (): List<Film['music']['mood']> => list({ calm: t('هادية', 'Calm'), happy: t('مرحة', 'Happy'), epic: t('حماسية', 'Epic'), tech: t('تقنية', 'Tech'), sad: t('حزينة', 'Sad'), mine: t('من عندي', 'My own'), none: t('من غير', 'None') })
export type Track = Film['tracks'][number]
export const effects = (): List<(typeof FX)[number]> => list({ whoosh: t('هوا سريع', 'Whoosh'), pop: t('بوب', 'Pop'), ding: t('جرس', 'Ding'), boom: t('ضربة قوية', 'Boom'), riser: t('تصاعد تشويق', 'Rising tension'), rain: t('مطر', 'Rain'), wind: t('ريح', 'Wind'), sea: t('موج بحر', 'Sea waves'), heart: t('دقات قلب', 'Heartbeat'), clock: t('ساعة', 'Clock') })
export const feels = (first: string): List<Scene['feel']> => list({ auto: first, warm: t('دافي', 'Warm'), excited: t('حماس', 'Excited'), happy: t('فرح', 'Happy'), calm: t('هدوء', 'Calm'), sad: t('حزن', 'Sad'), suspense: t('تشويق', 'Suspense'), serious: t('جدية', 'Serious'), surprised: t('دهشة', 'Surprise'), whisper: t('همس', 'Whisper') })
export const hairs = (): List<Film['cast'][number]['hair']> => list({ short: t('قصير', 'Short'), curly: t('كيرلي', 'Curly'), long: t('طويل', 'Long'), bun: t('مرفوع', 'Bun'), bald: t('أصلع', 'Bald'), hijab: t('حجاب', 'Hijab') })
export const paces = (): List<Scene['pace']> => list({ normal: t('عادي', 'Normal'), slow: t('على مهله', 'Slow'), fast: t('سريع', 'Fast') })
export const subtitles = (): List<Film['subs']> => list({ words: t('كلمة كلمة', 'Word by word'), pill: t('شريط ملون', 'Coloured strip'), karaoke: t('كاريوكي', 'Karaoke'), lines: t('سطور', 'Lines'), off: t('من غير', 'Off') })
export const spots = (): List<Film['spot']> => list({ low: t('تحت', 'Bottom'), middle: t('في النص', 'Middle'), high: t('فوق', 'Top') })
export const lengthOf = (s: Scene) => Math.max(Math.max(s.long ? 0.5 : 2.6, s.say.split(/\s+/).filter(Boolean).length * 0.42) + 0.7, s.long)
export const seconds = (f: Film) => Math.round(f.scenes.reduce((n, s) => n + lengthOf(s), 0))
export const picture = (d: Uint8Array) => { let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return `data:image/jpeg;base64,${btoa(s)}` }
