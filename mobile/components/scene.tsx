import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import { api, uuidv7 } from '../lib/api'
import { angles, chosen, colors, cuts, feels, formHint, forms, kinds, lights, moods, moves, paces, picture, places, poses, type Film, type Scene } from '../lib/film'
import { t } from '../lib/i18n'
import { pickMedia } from '../lib/transfer'
import { canFilm, manualStop, playBytes, record, stopListening } from '../lib/voice'
import { Narrator } from './narrator'
import { Seconds } from './seconds'
import { Button, Card, Chips, Field, Icon, More, Note, Row, T, useColors } from './ui'

const useAct = () => { const [busy, setBusy] = useState(''), [error, setError] = useState(''); return { busy, error, act: (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') } } }
/** Records with the phone's recorder, or here until the second press. */
export function Recorder({ title, busy, onDone }: { title: string; busy: boolean; onDone: (d: Uint8Array) => Promise<void> }) {
  const [on, setOn] = useState(false), { error, act } = useAct()
  return <><Button kind={on ? 'bad' : 'soft'} icon={on ? 'stop' : 'mic'} busy={busy} disabled={busy} title={on ? t('خلصت', 'Done') : title} onPress={on ? () => stopListening() : act('rec', async () => { setOn(manualStop); let d: Uint8Array | null = null; try { d = await record() } finally { setOn(false) } if (d) await onDone(d) })} />{error ? <Note bad text={error} /> : null}</>
}
/** One word said wrong: the person says it or writes it, hears the new way, and it is kept for every film. */
function Say({ film, text }: { film: Film; text: string }) {
  const c = useColors(), client = useQueryClient(), [word, setWord] = useState(''), [ways, setWays] = useState<string[]>([]), [own, setOwn] = useState(''), { busy, error, act } = useAct(), [kept, setKept] = useState('')
  const words = [...new Set(text.split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, '')).filter(Boolean))], by = film.voice.by === 'device' ? 'device' : 'egypt'
  const hear = (s: string) => act(`hear${s}`, async () => playBytes((await api<{ data: Uint8Array }>('POST', '/films/hear', { text: s, by, man: film.voice.man })).data))
  const use = (as: string) => act(`use${as}`, async () => { await api('POST', '/films/say', { word, as }); await client.invalidateQueries({ queryKey: ['/films'] }); setKept(word); setWord('') })
  return <>
    <T size={14} dim>{t('اضغط على الكلمة اللي اتنطقت غلط', 'Press the word that was said wrong')}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{words.map(w => <Pressable key={w} accessibilityRole="button" onPress={() => { setWord(w); setWays([]); setOwn(''); setKept('') }} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: w === word ? c.accent : c.soft }}><T size={14} color={w === word ? c.card : c.accent}>{w}</T></Pressable>)}</View>
    {kept ? <Note text={t(`نطق "${kept}" اتحفظ لكل الفيديوهات. اعمل الفيديو تاني: الجزء ده بس هو اللي هيتعاد.`, `"${kept}" is kept for all videos. Make the video again: only this part is redone.`)} /> : null}
    {word ? <>
      <Recorder title={t(`انطق "${word}" بصوتك`, `Say "${word}" yourself`)} busy={busy === 'spell'} onDone={async sound => act('spell', async () => setWays((await api<{ ways: string[] }>('POST', '/films/spell', { word, sound })).ways))()} />
      <Button kind="soft" icon="sparkles" busy={busy === 'guess'} disabled={!!busy} title={t('اقترح نطق', 'Suggest a way')} onPress={act('guess', async () => setWays((await api<{ ways: string[] }>('POST', '/films/spell', { word })).ways))} />
      {ways.map(w => <Row key={w}><T w={700} size={17} style={{ flex: 1 }}>{w}</T><Button kind="soft" icon="volume-medium" busy={busy === `hear${w}`} disabled={!!busy} title={t('اسمع', 'Hear')} onPress={hear(w)} /><Button icon="checkmark" busy={busy === `use${w}`} disabled={!!busy} title={t('استخدمه', 'Use')} onPress={use(w)} /></Row>)}
      <Field label={t('أو اكتبها زي ما بتتنطق', 'Or write it as it sounds')} value={own} onChangeText={setOwn} maxLength={80} />
      {own.trim() ? <Row><Button kind="soft" icon="volume-medium" disabled={!!busy} title={t('اسمع', 'Hear')} onPress={hear(own.trim())} style={{ flex: 1 }} /><Button icon="checkmark" disabled={!!busy} title={t('استخدمه', 'Use')} onPress={use(own.trim())} style={{ flex: 1 }} /></Row> : null}
      <T size={12} dim>{t('السماع بالصوت المصري بياخد طلب من حصتك المجانية.', 'Hearing the Egyptian voice uses one request of your free share.')}</T></> : null}
    {error ? <Note bad text={error} /> : null}
  </>
}
type Clip = { id: number; seconds: number; page: string; by: string; url: string; image: Uint8Array | null }
export function SceneCard({ film, id, s, n, own, image, looking, start, onLook, set, onOwn, flush }: { film: Film; id: string; s: Scene; n: number; own: boolean; image?: string; looking: boolean; onLook: () => void; /** Opened at once, when it was chosen on the timeline. */ start: boolean; set: (p: Partial<Scene>) => void; onOwn: () => void; flush: () => Promise<unknown> }) {
  const c = useColors(), [open, setOpen] = useState(start), { busy, error, act } = useAct(), [clips, setClips] = useState<Clip[] | null>(null), who = s.people[0]
  const person = (p: Partial<Scene['people'][number]>) => set({ people: [{ ...(who ?? { who: 0, pose: 'talk', mood: 'calm', speaks: true }), ...p }, ...s.people.slice(1)] })
  const mine = async (f: { name: string; data: Uint8Array } | null) => { if (f) set({ kind: 'mine', file: (await api<{ id: string }>('POST', '/files', f)).id }) }
  const pick = <V extends string>(label: string, value: V, items: { v: V; label: string }[], onChange: (v: V) => void) => <><T w={500} size={14}>{label}</T><Chips value={value} onChange={onChange} items={items} /></>
  return <Card style={{ gap: 12 }}>
    <Row style={{ alignItems: 'flex-start' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t(`شوف المشهد ${n}`, `See scene ${n}`)} disabled={looking} onPress={onLook} style={{ width: film.shape === 'wide' ? 128 : 84, aspectRatio: film.shape === 'tall' ? 9 / 16 : film.shape === 'wide' ? 16 / 9 : 1, borderRadius: 12, overflow: 'hidden', backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {image ? <Image source={{ uri: image }} style={{ width: '100%', height: '100%', opacity: looking ? 0.4 : 1 }} /> : <><Icon name={looking ? 'hourglass-outline' : 'eye-outline'} color={c.accent} /><T size={12} color={c.accent}>{looking ? t('لحظة', 'Wait') : t('شوفه', 'Look')}</T></>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t(`عدّل المشهد ${n}`, `Edit scene ${n}`)} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flex: 1, gap: 4, minHeight: 84 }}>
        <Row><T size={13} w={700} color={c.accent} style={{ flex: 1 }}>{n}. {kinds().find(k => k.v === s.kind)!.label}{chosen(s) ? ` · ${t('📌 اختيارك', '📌 your choice')}` : ''}{own ? ` · ${t('بصوتك', 'your voice')}` : ''}</T><Icon name={open ? 'chevron-up' : 'create-outline'} size={18} color={c.accent} /></Row>
        <T lines={open ? undefined : 5}>{s.say || t('من غير كلام', 'No words')}</T>
      </Pressable>
    </Row>
    {open ? <>
      <Field multiline label={t('الكلام', 'Words')} value={s.say} onChangeText={say => set({ say })} maxLength={700} />
      {pick(t('نوع المشهد', 'Kind of scene'), s.kind, kinds(), kind => set({ kind }))}
      {s.kind === 'real' || s.kind === 'photo' ? <Field label={t('المشهد فيه إيه (بالإنجليزي أدق)', 'What the scene shows (English works best)')} value={s.want} onChangeText={want => set({ want, clip: null })} maxLength={300} /> : null}
      {s.kind === 'real' ? <>
        <Button kind="soft" icon="search" busy={busy === 'clips'} disabled={!!busy || s.want.trim().length < 2} title={t('اختار اللقطة بنفسي', 'Choose the clip myself')} onPress={act('clips', async () => setClips(await api<Clip[]>('POST', '/films/stock', { query: s.want.trim(), shape: film.shape, size: film.size })))} />
        {clips ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{clips.map(k => <Pressable key={k.id} accessibilityRole="button" accessibilityLabel={t(`لقطة ${k.seconds} ثانية من ${k.by}`, `Clip of ${k.seconds} seconds by ${k.by}`)} onPress={() => set({ clip: { url: k.url, page: k.page, by: k.by.slice(0, 120), from: 0 } })} style={{ width: 92, height: 120, borderRadius: 12, overflow: 'hidden', borderWidth: 3, borderColor: s.clip?.url === k.url ? c.accent : c.line, backgroundColor: c.soft }}>{k.image ? <Image source={{ uri: picture(k.image) }} style={{ width: '100%', height: '100%' }} /> : null}</Pressable>)}</View> : null}
        {s.clip ? <Button kind="soft" icon="close" title={t('شيل اختياري وسيب الوكيل يختار', 'Drop my choice and let the agent choose')} onPress={() => set({ clip: null })} /> : null}
        {clips && !clips.length ? <Note text={t('مفيش لقطات بالوصف ده. غيّره', 'No clips for this. Change the words')} /> : null}
        <T size={12} dim>{t('اللقطات من Pixabay أو Pexels أو Wikimedia Commons، واسم صاحبها بيتكتب مع النتيجة. ما تستخدمهاش كأن الشخص بيأيد منتجك.', 'Clips are from Pixabay, Pexels or Wikimedia Commons, and their makers are named with the result. Do not use them as if the person endorses your product.')}</T></> : null}
      {s.kind === 'mine' ? <>
        <Button kind="soft" icon="images" busy={busy === 'file'} disabled={!!busy} title={s.file ? t('غيّر الملف', 'Change the file') : t('اختار صورة أو فيديو', 'Choose a picture or a video')} onPress={act('file', async () => { const bad = await pickMedia(false, mine); if (bad.length) throw new Error(bad[0]) })} />
        {canFilm ? <Button kind="soft" icon="videocam" busy={busy === 'film'} disabled={!!busy} title={t('صوّر دلوقتي', 'Film it now')} onPress={act('film', async () => { const d = await record(true); await mine(d && { name: `clip-${uuidv7().slice(0, 8)}.mp4`, data: d }) })} /> : null}</> : null}
      {s.kind === 'graphic' ? <>
        {pick(t('شكل الجرافيك', 'Form'), s.form, forms(), form => set({ form }))}
        <Field multiline label={t('اللي يظهر على الشاشة، كل عنصر في سطر', 'What is shown, one item on each line')} placeholder={formHint(s.form)} value={s.lines.join('\n')} onChangeText={v => set({ lines: v.split('\n').slice(0, 6).map(l => l.slice(0, 90)) })} maxLength={560} />
        <T size={12} dim>{t(`الشكل: ${formHint(s.form).replace(/\n/g, '  /  ')}. العلامة | بتفصل العنوان عن التفاصيل. العنصر بيظهر لما الراوي يقوله.`, `Form: ${formHint(s.form).replace(/\n/g, '  /  ')}. The | sign splits a heading from its detail. An item appears as it is said.`)}</T></> : null}
      {s.kind === 'drawn' ? <>
        {pick(t('المكان', 'Place'), s.place, places(), place => set({ place }))}
        {pick(t('الشخص بيعمل إيه', 'What the person does'), who?.pose ?? 'talk', poses(), pose => person({ pose }))}
        {pick(t('الإحساس', 'Feeling'), who?.mood ?? 'calm', moods(), mood => person({ mood }))}
        {film.cast.length > 1 ? <><T w={500} size={14}>{t('مين', 'Who')}</T><Chips value={who?.who ?? 0} onChange={v => person({ who: v })} items={film.cast.map((p, i) => ({ v: i, label: p.name || `${i + 1}` }))} /></> : null}</> : null}
      <More title={t('المدة والسرعة', 'Length and speed')}>
        <T w={500} size={14}>{t('أقل مدة للمشهد', 'Least length')}</T><Chips value={s.long} onChange={long => set({ long })} items={[{ v: 0, label: t('على قد الكلام', 'As its words') }, ...[3, 5, 8, 12, 20].map(v => ({ v, label: t(`${v} ثواني`, `${v} s`) }))]} />
        {!own && film.voice.by === 'egypt' && s.say ? pick(t('سرعة الكلام', 'Speed of the words'), s.pace, paces(), pace => set({ pace })) : null}
        {(s.kind === 'real' && s.clip) || s.kind === 'mine' ? <Seconds key={s.clip?.url ?? s.file} label={t('ابدأ اللقطة من الثانية', 'Start the clip at second')} value={s.clip?.from ?? s.from} onChange={from => set(s.clip ? { clip: { ...s.clip, from } } : { from })} /> : null}
      </More>
      <More title={t('الإضاءة والكاميرا والانتقال', 'Light, camera and transition')}>
        {s.kind === 'drawn' ? pick(t('الإضاءة', 'Light'), s.light, lights(), light => set({ light })) : null}
        {s.kind === 'graphic' ? null : pick(t('الألوان', 'Colors'), s.color, colors(), color => set({ color }))}
        {s.kind === 'drawn' ? pick(t('الكادر', 'Framing'), s.angle, angles(), angle => set({ angle })) : null}
        {s.kind === 'graphic' ? null : pick(t('حركة الكاميرا', 'Camera move'), s.move, moves(), move => set({ move }))}
        {pick(t('الدخول على المشهد', 'How the scene comes in'), s.cut, cuts(), cut => set({ cut }))}
        <Field label={t('عنوان على الشاشة (اختياري)', 'Title on the screen (optional)')} value={s.title} onChangeText={title => set({ title })} maxLength={60} />
      </More>
      <More title={t('الصوت والنطق', 'Voice and pronunciation')}>
        {!own && film.voice.by === 'egypt' ? pick(t('المشاعر في الكلام', 'Feeling in the voice'), s.feel, feels(t('زي الفيديو', 'As the video')), feel => set({ feel })) : null}
        {!own && film.voice.by === 'egypt' ? <Narrator title={s.voice ? t('غيّر صوت المشهد ده', 'Change the voice of this scene') : t('صوت تاني للمشهد ده', 'Another voice for this scene')} value={s.voice} man={film.voice.man} none={t('رجّع صوت الفيديو', 'Back to the voice of the video')} onChange={voice => set({ voice })} /> : null}
        {s.say && (own || film.voice.by !== 'none') ? <><Button kind="soft" icon="volume-medium" busy={busy === 'listen'} disabled={!!busy} title={t('اسمع المشهد', 'Hear the scene')} onPress={act('listen', async () => { await flush(); await playBytes((await api<{ data: Uint8Array }>('POST', `/films/${id}/listen`, { scene: s.id })).data) })} />
          <T size={12} dim>{t('اللي بتسمعه هو نفسه اللي هيتحط في الفيديو، فمش بيستهلك حصتك مرتين.', 'What you hear is what goes into the video, so it does not use your free share twice.')}</T></> : null}
        <Recorder title={own ? t('سجّل المشهد تاني بصوتك', 'Record the scene again') : t('سجّل المشهد بصوتك', 'Record the scene yourself')} busy={busy === 'own'} onDone={async data => act('own', async () => { await flush(); await api('POST', `/films/${id}/voice`, { scene: s.id, data }); onOwn() })()} />
        {own ? <Button kind="soft" icon="refresh" disabled={!!busy} title={t('رجّع صوت الراوي', 'Back to the narrator')} onPress={act('own', async () => { await api('POST', `/films/${id}/voice`, { scene: s.id, data: null }); onOwn() })} /> : film.voice.by !== 'none' && s.say ? <Say film={film} text={s.say} /> : null}
      </More>
      {error ? <Note bad text={error} /> : null}
    </> : null}
  </Card>
}
