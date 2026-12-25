import type { Film, Scene } from '../engine/film'
import type { FX } from '../engine/sound'
import { t } from './i18n'

export type { Film, Scene }
type List<K extends string> = { v: K; label: string }[]
const list = <K extends string>(o: Record<K, string>) => (Object.entries(o) as [K, string][]).map(([v, label]) => ({ v, label }))
/** The studio's choices in the person's words. The keys are those of the engine, so a missing one does not compile. */
export const kinds = (): List<Scene['kind']> => list({ real: t('لقطة حقيقية', 'Real clip'), drawn: t('مرسوم', 'Drawn'), photo: t('صورة متحركة', 'Moving picture'), mine: t('من عندي', 'My own'), graphic: t('جرافيك متحرك', 'Motion graphics') })
export const shapes = (): List<Film['shape']> => list({ tall: t('طولي 9:16 (ريلز وتيك توك)', 'Tall 9:16 (Reels, TikTok)'), wide: t('عرضي 16:9 (يوتيوب)', 'Wide 16:9 (YouTube)'), square: t('مربع 1:1', 'Square 1:1') })
export const places = (): List<Scene['place']> => list({ studio: t('استوديو', 'Studio'), home: t('بيت', 'Home'), office: t('مكتب', 'Office'), class: t('فصل', 'Classroom'), street: t('شارع', 'Street'), night: t('مدينة بالليل', 'City at night'), cafe: t('قهوة', 'Café'), shop: t('محل', 'Shop'), nature: t('طبيعة', 'Nature'), beach: t('بحر', 'Beach'), desert: t('صحرا', 'Desert'), clinic: t('عيادة', 'Clinic') })
export const lights = (): List<Scene['light']> => list({ day: t('نهار', 'Day'), sunset: t('غروب', 'Sunset'), night: t('ليل', 'Night'), soft: t('ناعمة', 'Soft') })
export const colors = (): List<Scene['color']> => list({ natural: t('طبيعي', 'Natural'), warm: t('دافي', 'Warm'), cool: t('بارد', 'Cool'), cinema: t('سينما', 'Cinema'), mono: t('أبيض وأسود', 'Black and white') })
export const angles = (): List<Scene['angle']> => list({ wide: t('بعيدة', 'Wide'), medium: t('متوسطة', 'Medium'), close: t('قريبة', 'Close') })
export const moves = (): List<Scene['move']> => list({ still: t('ثابتة', 'Still'), in: t('بتقرب', 'Move in'), out: t('بتبعد', 'Move out'), right: t('يمين', 'Right'), left: t('شمال', 'Left') })
export const cuts = (): List<Scene['cut']> => list({ cut: t('مباشر', 'Cut'), fade: t('ناعم', 'Fade'), slide: t('سحب', 'Slide'), zoom: t('زووم', 'Zoom'), wipe: t('شريط ملون', 'Coloured band'), whip: t('سحبة سريعة', 'Whip'), iris: t('دايرة', 'Circle'), flash: t('فلاش', 'Flash') })
export const faces = (): List<Film['font']> => list({ cairo: t('مودرن', 'Modern'), changa: t('تقني', 'Tech'), lalezar: t('مرح', 'Playful'), messiri: t('شيك', 'Elegant') })
/** A scene of moving words, and how its lines are written. */
export const forms = (): List<Scene['form']> => list({ words: t('جملة قوية', 'Strong line'), number: t('رقم', 'Number'), list: t('خطوات', 'Steps'), versus: t('مقارنة', 'Comparison'), bars: t('أعمدة', 'Bars'), quote: t('اقتباس', 'Quote'), end: t('نهاية', 'Ending') })
export const formHint = (f: Scene['form']) => ({ words: t('الجملة. حط *نجمتين* حوالين الكلمة المهمة', 'The line. Put *stars* around the word that matters'), number: '10%|من مرتبك كل شهر', list: 'اكتب مصاريفك|كل يوم\nحدد ميزانية\nابدأ التوفير', versus: 'الغلط|نتيجته\nالصح|نتيجته', bars: 'الأكل|3500\nالمواصلات|1200', quote: 'الجملة|اللي قالها', end: 'ابدأ *النهارده*|تابعنا للمزيد' })[f]
type Look = { v: string; label: string; film: Pick<Film, 'font' | 'subs' | 'accent'>; music: Film['music']['mood']; color: Scene['color']; cuts: Scene['cut'][] }
/** Ready looks: one press sets the letters, the colours, the music and how the scenes follow each other. */
export const looks = (): Look[] => [
  { v: 'fast', label: t('ريلز سريع', 'Fast reel'), film: { font: 'cairo', subs: 'words', accent: '#6B4FC8' }, music: 'tech', color: 'natural', cuts: ['whip', 'cut', 'zoom', 'cut', 'slide'] },
  { v: 'cinema', label: t('سينمائي', 'Cinematic'), film: { font: 'messiri', subs: 'karaoke', accent: '#23262B' }, music: 'epic', color: 'cinema', cuts: ['fade', 'cut', 'flash', 'cut'] },
  { v: 'news', label: t('إخباري', 'News'), film: { font: 'changa', subs: 'lines', accent: '#C2491D' }, music: 'tech', color: 'cool', cuts: ['slide', 'cut', 'wipe', 'cut'] },
  { v: 'fun', label: t('مرح', 'Playful'), film: { font: 'lalezar', subs: 'pill', accent: '#C23B6B' }, music: 'happy', color: 'natural', cuts: ['iris', 'whip', 'cut', 'wipe'] },
  { v: 'calm', label: t('شيك وهادي', 'Calm and elegant'), film: { font: 'messiri', subs: 'karaoke', accent: '#0E7A5F' }, music: 'calm', color: 'warm', cuts: ['fade', 'cut', 'slide', 'cut'] },
  { v: 'egypt', label: t('مصري شعبي', 'Egyptian'), film: { font: 'lalezar', subs: 'words', accent: '#C2491D' }, music: 'orient', color: 'warm', cuts: ['whip', 'cut', 'zoom', 'wipe'] },
]
export const dress = (f: Film, l: Look): Film => ({ ...f, ...l.film, polish: true, music: { ...f.music, mood: f.music.mood === 'mine' ? 'mine' : l.music }, scenes: f.scenes.map((s, i) => ({ ...s, color: l.color, cut: i ? l.cuts[(i - 1) % l.cuts.length] : 'cut' })) })
export const poses = (): List<Scene['people'][number]['pose']> => list({ talk: t('بيتكلم', 'Talking'), stand: t('واقف', 'Standing'), walk: t('ماشي', 'Walking'), wave: t('بيسلم', 'Waving'), point: t('بيشاور', 'Pointing'), think: t('بيفكر', 'Thinking'), cheer: t('فرحان', 'Cheering') })
export const moods = (): List<Scene['people'][number]['mood']> => list({ calm: t('هادي', 'Calm'), happy: t('مبسوط', 'Happy'), sad: t('زعلان', 'Sad'), surprised: t('مستغرب', 'Surprised'), serious: t('جاد', 'Serious') })
export const musics = (): List<Film['music']['mood']> => list({ calm: t('هادية', 'Calm'), happy: t('مرحة', 'Happy'), epic: t('حماسية', 'Epic'), tech: t('تقنية', 'Tech'), sad: t('حزينة', 'Sad'), lofi: t('لو فاي', 'Lo-fi'), orient: t('شرقي بالطبلة', 'Egyptian drums'), mine: t('من عندي', 'My own'), none: t('من غير', 'None') })
export type Track = Film['tracks'][number]
export const effects = (): List<(typeof FX)[number]> => list({ whoosh: t('هوا سريع', 'Whoosh'), swish: t('سحبة', 'Swish'), tick: t('نقرة', 'Tick'), shutter: t('كاميرا', 'Camera shutter'), pop: t('بوب', 'Pop'), ding: t('جرس', 'Ding'), boom: t('ضربة قوية', 'Boom'), riser: t('تصاعد تشويق', 'Rising tension'), rain: t('مطر', 'Rain'), wind: t('ريح', 'Wind'), sea: t('موج بحر', 'Sea waves'), heart: t('دقات قلب', 'Heartbeat'), clock: t('ساعة', 'Clock') })
export const feels = (first: string): List<Scene['feel']> => list({ auto: first, warm: t('دافي', 'Warm'), excited: t('حماس', 'Excited'), happy: t('فرح', 'Happy'), calm: t('هدوء', 'Calm'), sad: t('حزن', 'Sad'), suspense: t('تشويق', 'Suspense'), serious: t('جدية', 'Serious'), surprised: t('دهشة', 'Surprise'), whisper: t('همس', 'Whisper') })
export const hairs = (): List<Film['cast'][number]['hair']> => list({ short: t('قصير', 'Short'), curly: t('كيرلي', 'Curly'), long: t('طويل', 'Long'), bun: t('مرفوع', 'Bun'), bald: t('أصلع', 'Bald'), hijab: t('حجاب', 'Hijab') })
export const paces = (): List<Scene['pace']> => list({ normal: t('عادي', 'Normal'), slow: t('على مهله', 'Slow'), fast: t('سريع', 'Fast') })
export const subtitles = (): List<Film['subs']> => list({ words: t('كلمة كلمة', 'Word by word'), pill: t('شريط ملون', 'Coloured strip'), karaoke: t('كاريوكي', 'Karaoke'), lines: t('سطور', 'Lines'), off: t('من غير', 'Off') })
export const spots = (): List<Film['spot']> => list({ low: t('تحت', 'Bottom'), middle: t('في النص', 'Middle'), high: t('فوق', 'Top') })
/** What the person chose by hand for a scene, and nothing else may change. */
export const chosen = (s: Scene) => (s.kind === 'mine' && !!s.file) || (s.kind === 'real' && !!s.clip)
/** In the middle of the words, where a sentence ends if one does. */
export const half = (s: Scene): [string, string] | null => { const w = s.say.trim().split(/\s+/); if (w.length < 4) return null; const mid = w.length / 2, ends = w.flatMap((x, i) => (/[.!?؟،]$/.test(x) && i < w.length - 1 ? [i + 1] : [])).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)), k = ends.length && Math.abs(ends[0] - mid) < w.length / 3 ? ends[0] : Math.round(mid); return [w.slice(0, k).join(' '), w.slice(k).join(' ')] }
/** The person's files over the scenes, in order. Scenes chosen before stay as they are. With more files than scenes the longest words are shared between two files, and what is left gets a scene without words. `spoken` are the scenes read in the person's own voice, which are not cut. */
export function spread(f: Film, files: string[], spoken: string[], uid: () => string): Scene[] {
  let l = f.scenes; const free = (s: Scene) => s.kind !== 'graphic' && !(s.kind === 'mine' && s.file) && (f.only || !chosen(s)), open = () => l.filter(free).length
  while (open() < files.length && l.length < 24) {
    const cut = l.filter(s => free(s) && !spoken.includes(s.id) && half(s)).sort((a, b) => b.say.length - a.say.length)[0]
    if (cut) { const [a, b] = half(cut)!; l = l.flatMap(s => (s === cut ? [{ ...s, say: a }, { ...s, id: uid(), say: b, title: '', cut: 'cut' as const }] : [s])) }
    else l = [...l, { ...l[l.length - 1], id: uid(), say: '', title: '', long: 0, clip: null, file: null, kind: 'mine' }]
  }
  let n = 0; return l.map(s => { if (!free(s) || (n >= files.length && !f.only)) return s; const file = files[n++ % files.length]; return { ...s, kind: 'mine' as const, clip: null, file, from: 0 } })
}
export const lengthOf = (s: Scene) => Math.max(Math.max(s.long ? 0.5 : 2.6, s.say.split(/\s+/).filter(Boolean).length * 0.42) + 0.7, s.long)
export const seconds = (f: Film) => Math.round(f.scenes.reduce((n, s) => n + lengthOf(s), 0))
export const picture = (d: Uint8Array) => { let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return `data:image/jpeg;base64,${btoa(s)}` }
