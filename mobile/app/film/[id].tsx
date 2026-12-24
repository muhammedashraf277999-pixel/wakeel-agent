import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Progress, type Work } from '../../components/progress'
import { Narrator } from '../../components/narrator'
import { SceneCard } from '../../components/scene'
import { AddTrack, Lie, TrackCard } from '../../components/track'
import { Button, Card, Chips, Field, More, Note, Screen, Skeleton, T } from '../../components/ui'
import { Watch } from '../../components/watch'
import { api, uuidv7, useApi } from '../../lib/api'
import { feels, hairs, musics, picture, seconds, shapes, type Film, type Scene } from '../../lib/film'
import { t } from '../../lib/i18n'
import { openFile, pickBytes } from '../../lib/transfer'
import { playBytes } from '../../lib/voice'
import type { Films } from '../studio'

type Got = { film: Film; own: string[]; task: { id: string; status: string } | null; file: { id: string; name: string } | null }
const count = (n: number) => (n === 1 ? 'مشهد واحد' : n === 2 ? 'مشهدين' : n < 11 ? `${n} مشاهد` : `${n} مشهد`)
const BUSY = ['queued', 'running', 'waiting_network', 'waiting_quota', 'waiting_phone', 'waiting_approval'], TOPS = ['#2F6FDE', '#0E7A5F', '#C2491D', '#6B4FC8', '#C23B6B', '#F2F2EE', '#23262B']
/** The storyboard: every scene can be seen and changed before the film is made, and after. */
export default function FilmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), client = useQueryClient(), q = useApi<Got>(`/films/${id}`, d => (d?.task && BUSY.includes(d.task.status) ? 2000 : false)), about = useApi<Films>('/films').data
  const [f, setF] = useState<Film | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(''), [seen, setSeen] = useState<Record<string, { of: string; uri: string }>>({}), [looking, setLooking] = useState('')
  const latest = useRef<Film | null>(null), dirty = useRef(false), tried = useRef(new Set<string>())
  useEffect(() => { if (q.data && !latest.current) { latest.current = q.data.film; setF(q.data.film) } }, [q.data])
  const flush = async () => { if (dirty.current && latest.current) { dirty.current = false; try { await api('POST', '/films', { id, film: latest.current }) } catch (e) { dirty.current = true; throw e } } }
  const change = (fn: (o: Film) => Film) => { latest.current = fn(latest.current!); dirty.current = true; setF(latest.current) }
  useEffect(() => { if (!dirty.current) return; const k = setTimeout(() => { flush().catch(e => setError(e.message)) }, 700); return () => clearTimeout(k) }, [f])
  useEffect(() => () => { flush().catch(() => {}) }, [])
  const running = !!q.data?.task && BUSY.includes(q.data.task.status), task = useApi<{ status: string; work: Work | null; runs: { error: string | null }[] }>(q.data?.task ? `/tasks/${q.data.task.id}` : '/me', () => (running ? 1000 : false)).data
  const set = (n: number, p: Partial<Scene>) => change(o => ({ ...o, scenes: o.scenes.map((s, i) => (i === n ? { ...s, ...p } : s)) }))
  const face = (s: Scene, o: Film) => JSON.stringify([s.kind, s.want, s.clip, s.file, s.place, s.light, s.color, s.angle, s.move, s.title, s.things, s.people, s.say, o.cast, o.shape, o.subs, o.accent])
  const look = async (s: Scene) => {
    const of = face(s, latest.current!); setLooking(s.id)
    try { await flush(); const r = await api<{ data: Uint8Array }>('POST', `/films/${id}/still`, { scene: s.id }); setSeen(o => ({ ...o, [s.id]: { of, uri: picture(r.data) } })) } finally { setLooking('') }
  }
  // Drawn scenes cost nothing, so their pictures come by themselves, one after another.
  useEffect(() => {
    if (!f || looking || running) return
    const s = f.scenes.find(x => x.kind === 'drawn' && seen[x.id]?.of !== face(x, f) && !tried.current.has(x.id + face(x, f))); if (!s) return
    const k = setTimeout(() => { tried.current.add(s.id + face(s, f)); look(s).catch(() => {}) }, 900); return () => clearTimeout(k)
  }, [f, seen, looking, running])
  if (q.error) return <Screen back title={t('الفيديو', 'Video')}><Note bad text={(q.error as Error).message} /></Screen>
  if (!f) return <Screen back title={t('الفيديو', 'Video')}><Skeleton /></Screen>
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const make = act('make', async () => { await flush(); await api('POST', `/films/${id}/make`, { task: uuidv7() }); await q.refetch() })
  const stop = act('stop', async () => { await api('PATCH', `/tasks/${q.data!.task!.id}`, { action: 'cancel' }); await q.refetch() })
  const file = q.data?.file, failed = q.data?.task?.status === 'failed' ? task?.runs?.[0]?.error : null, real = f.scenes.some(s => s.kind === 'real' && !s.clip) && about && !about.stock.length, cast = (n: number, p: Partial<Film['cast'][number]>) => change(o => ({ ...o, cast: o.cast.map((c, i) => (i === n ? { ...c, ...p } : c)) }))
  return <Screen back title={f.title} footer={running ? <Button kind="bad" icon="stop" busy={busy === 'stop'} title={t('وقّف', 'Stop')} onPress={stop} /> : <Button icon="film" busy={busy === 'make'} disabled={!!busy} title={file ? t('اعمله تاني بالتعديلات', 'Make it again with the changes') : t('اعمل الفيديو', 'Make the video')} onPress={make} />}>
    {running ? <Card style={{ gap: 8 }}><Progress work={task?.work ?? { label: t('بيبدأ', 'Starting'), steps: 0, share: null, left: null }} /><T size={13} dim>{t('تقدر تقفل الشاشة، وهيوصلك إشعار لما يخلص.', 'You may close the screen. A notification comes when it is done.')}</T></Card> : null}
    {failed ? <Note bad text={failed} /> : null}{error ? <Note bad text={error} /> : null}
    {file && !running ? <Card style={{ gap: 12 }}><Watch key={file.id} id={file.id} name={file.name} /><Button kind="soft" icon="share-social" title={t('احفظه أو شاركه', 'Save or share it')} onPress={act('share', () => openFile(file.id))} />
      <T size={13} dim>{t('كلمة اتنطقت غلط؟ افتح مشهدها تحت، وبعدها "الصوت والنطق". لو هتنشره، المنصة ممكن تطلب تعلّم إن فيه محتوى متولد بالذكاء الاصطناعي.', 'A word said wrong? Open its scene below, then "Voice and pronunciation". If you publish it, the platform may ask you to say it has AI content.')}</T></Card> : null}
    {real ? <Note text={t('المشاهد الحقيقية هتيجي من Wikimedia Commons. لاختيارات أكتر ضيف مفتاح Pixabay المجاني من شاشة الاستوديو.', 'Real scenes come from Wikimedia Commons. For more choice add a free Pixabay key on the studio screen.')} /> : null}
    {about && !about.egypt && f.voice.by === 'egypt' ? <Note text={t('الصوت المصري بيطلع من مفتاح Gemini المجاني. ضيفه من الإعدادات، أو اختار صوت الجهاز تحت.', 'The Egyptian voice comes from a free Gemini key. Add it in Settings, or choose the device voice below.')} /> : null}
    <T w={700}>{t(`${count(f.scenes.length)}، حوالي ${seconds(f)} ثانية`, `${f.scenes.length} scenes, about ${seconds(f)} seconds`)}</T>
    {f.scenes.map((s, n) => <SceneCard key={s.id} film={f} id={id} s={s} n={n + 1} own={!!q.data?.own.includes(s.id)} image={seen[s.id]?.uri} looking={looking === s.id} onLook={() => { if (!looking) { setError(''); look(s).catch(e => setError(e.message)) } }} set={p => set(n, p)} flush={flush} onOwn={() => { q.refetch() }}
      onMove={by => change(o => { const l = [...o.scenes]; const [x] = l.splice(n, 1); l.splice(n + by, 0, x); return { ...o, scenes: l } })} onRemove={() => change(o => ({ ...o, scenes: o.scenes.filter(x => x.id !== s.id) }))} onAdd={() => change(o => ({ ...o, scenes: [...o.scenes.slice(0, n + 1), { ...s, id: uuidv7(), say: '', title: '', clip: null, file: null }, ...o.scenes.slice(n + 1)] }))} />)}
    <T w={500} size={14}>{t('الصوت', 'Voice')}</T><Chips value={f.voice.by} onChange={by => change(o => ({ ...o, voice: { ...o.voice, by } }))} items={[{ v: 'egypt', label: t('مصري طبيعي', 'Natural Egyptian') }, { v: 'device', label: t('صوت الجهاز', 'Device voice') }, { v: 'none', label: t('من غير راوي', 'No narrator') }]} />
    {f.voice.by !== 'none' ? <Chips value={f.voice.man ? 1 : 0} onChange={v => change(o => ({ ...o, voice: { ...o.voice, man: !!v, name: '' } }))} items={[{ v: 1, label: t('راجل', 'A man') }, { v: 0, label: t('ست', 'A woman') }]} /> : null}
    {f.voice.by === 'egypt' ? <Narrator title={f.voice.name ? t('غيّر صوت الراوي', 'Change the narrator') : t('اختار صوت الراوي من كل الأصوات', 'Choose the narrator from all voices')} value={f.voice.name} man={f.voice.man} none={t('رجّع الصوت التلقائي', 'Back to the usual voice')} onChange={(name, man) => change(o => ({ ...o, voice: { ...o.voice, name, man } }))} /> : null}
    {f.voice.by === 'egypt' ? <><T w={500} size={14}>{t('المشاعر في الصوت', 'Feeling in the voice')}</T><Chips value={f.voice.feel} onChange={feel => change(o => ({ ...o, voice: { ...o.voice, feel } }))} items={feels(t('حسب المشهد', 'As the scene needs'))} /><T size={12} dim>{t('تقدر تغيّرها لكل مشهد من "الصوت والنطق" جواه، وتسمعه هناك.', 'You can change it for each scene under its "Voice and pronunciation", and hear it there.')}</T></> : null}
    <T w={500} size={14}>{t('الموسيقى', 'Music')}</T><Chips value={f.music.mood} onChange={mood => change(o => ({ ...o, music: { ...o.music, mood } }))} items={musics()} />
    {f.music.mood === 'mine' ? <Button kind="soft" icon="musical-notes" busy={busy === 'song'} disabled={!!busy} title={f.music.file ? t('غيّر الملف', 'Change the file') : t('اختار ملف صوت', 'Choose a sound file')} onPress={act('song', async () => { const d = await pickBytes(); if (d) { const r = await api<{ id: string }>('POST', '/files', d); change(o => ({ ...o, music: { ...o.music, file: r.id } })) } })} /> : null}
    {f.music.mood !== 'none' ? <><T w={500} size={14}>{t('علو الموسيقى', 'Music volume')}</T><Chips value={f.music.volume} onChange={volume => change(o => ({ ...o, music: { ...o.music, volume } }))} items={[{ v: 2, label: t('واطي', 'Low') }, { v: 4, label: t('متوسط', 'Medium') }, { v: 7, label: t('عالي', 'High') }]} />
      <More title={t('بداية الموسيقى ونهايتها', 'When the music starts and ends')}><Lie film={f} v={f.music} set={p => change(o => ({ ...o, music: { ...o.music, ...p } }))} /></More></> : null}
    <T w={500} size={14}>{t('تراكات الصوت', 'Sound tracks')}</T>
    {f.tracks.map(k => <TrackCard key={k.id} film={f} k={k} set={p => change(o => ({ ...o, tracks: o.tracks.map(z => (z.id === k.id ? { ...z, ...p } : z)) }))} onRemove={() => change(o => ({ ...o, tracks: o.tracks.filter(z => z.id !== k.id) }))} onHear={async () => { await flush(); await playBytes((await api<{ data: Uint8Array }>('POST', `/films/${id}/listen`, { track: k.id })).data) }} />)}
    {f.tracks.length < 12 ? <AddTrack onAdd={k => change(o => ({ ...o, tracks: [...o.tracks, k] }))} /> : null}
    <Button kind="soft" icon="headset" busy={busy === 'listen'} disabled={!!busy || running} title={t('اسمع الصوت كله قبل ما تعمل الفيديو', 'Hear all the sound before making the video')} onPress={act('listen', async () => { await flush(); await playBytes((await api<{ data: Uint8Array }>('POST', `/films/${id}/listen`, {})).data) })} />
    <More>
      <Field label={t('الاسم', 'Title')} value={f.title} onChangeText={title => { if (title.trim()) change(o => ({ ...o, title })) }} maxLength={100} />
      <T w={500} size={14}>{t('المقاس', 'Shape')}</T><Chips value={f.shape} onChange={shape => change(o => ({ ...o, shape }))} items={shapes()} />
      <T w={500} size={14}>{t('الجودة', 'Quality')}</T><Chips value={f.size} onChange={size => change(o => ({ ...o, size }))} items={[{ v: 720, label: t('720: أسرع', '720: faster') }, { v: 1080, label: t('1080: أوضح', '1080: sharper') }]} />
      <T w={500} size={14}>{t('الكلام على الشاشة', 'Words on the screen')}</T><Chips value={f.subs} onChange={subs => change(o => ({ ...o, subs }))} items={[{ v: 'words', label: t('كلمة كلمة', 'Word by word') }, { v: 'lines', label: t('سطور', 'Lines') }, { v: 'off', label: t('من غير', 'Off') }]} />
      {f.cast.map((p, n) => <Card key={n} style={{ gap: 10 }}><T w={700}>{p.name || t(`شخصية ${n + 1}`, `Character ${n + 1}`)}</T>
        <Chips value={p.man ? 1 : 0} onChange={v => cast(n, { man: !!v, voice: '' })} items={[{ v: 1, label: t('راجل', 'Man') }, { v: 0, label: t('ست', 'Woman') }]} /><Chips value={p.age} onChange={age => cast(n, { age })} items={[{ v: 'adult', label: t('كبير', 'Adult') }, { v: 'kid', label: t('طفل', 'Child') }, { v: 'old', label: t('مسن', 'Old') }]} />
        <Chips value={p.hair} onChange={hair => cast(n, { hair })} items={hairs()} /><Chips value={p.skin} onChange={skin => cast(n, { skin })} items={[0, 1, 2, 3, 4, 5].map(v => ({ v, label: t(`بشرة ${v + 1}`, `Skin ${v + 1}`) }))} />
        <Chips value={TOPS.find(x => x.toLowerCase() === p.top.toLowerCase()) ?? ''} onChange={top => { if (top) cast(n, { top }) }} items={TOPS.map((v, i) => ({ v, label: [t('أزرق', 'Blue'), t('أخضر', 'Green'), t('برتقالي', 'Orange'), t('بنفسجي', 'Purple'), t('وردي', 'Pink'), t('أبيض', 'White'), t('أسود', 'Black')][i] }))} />
        {f.voice.by === 'egypt' ? <Narrator title={t('صوت الشخصية', 'Voice of the character')} value={p.voice} man={p.man} none={t('رجّع الصوت التلقائي', 'Back to the usual voice')} onChange={(voice, man) => cast(n, voice ? { voice, man } : { voice })} /> : null}</Card>)}
      <Button kind="bad" icon="trash-outline" title={t('امسح الفيديو والمشاهد', 'Delete the film and its scenes')} disabled={running || !!busy} onPress={act('delete', async () => { dirty.current = false; await api('DELETE', `/films/${id}`); await client.invalidateQueries({ queryKey: ['/films'] }); router.back() })} />
    </More>
    {f.sources.length ? <More title={t(`مصادر المعلومات (${f.sources.length})`, `Sources (${f.sources.length})`)}>{f.sources.map(u => <T key={u} size={13} dim selectable>{u}</T>)}</More> : null}
  </Screen>
}
