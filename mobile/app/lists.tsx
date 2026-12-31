import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { Progress } from '../components/progress'
import { Act, Acts, Button, Card, Chips, Empty, Field, Icon, More, Note, Press, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { about, QUALITIES, type listView } from '../engine/lists'
import { COURSES, SITES, type Course } from '../engine/open'
import { api, useApi, uuidv7 } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

type View_ = ReturnType<typeof listView>
type All = { can: boolean; folder: string | null; now: { list: string; item: string; got: number; total: number } | null; lists: View_[] }
type Quality = (typeof QUALITIES)[number]
const quality = (q: string) => ({ best: t('أعلى جودة', 'Best'), small: t('أصغر حجم', 'Smallest') })[q] ?? `${q}p`
/** Whole lists of videos: saved one after the other where the site allows it, or followed and summarized where it does not. */
export default function Lists() {
  const c = useColors(), client = useQueryClient(), d = useApi<All>('/lists', x => (x?.lists.some(l => l.kind === 'files' && l.state === 'on') ? 1500 : 10_000)).data
  const [link, setLink] = useState(''), [id, setId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState(''), [open, setOpen] = useState(''), [field, setField] = useState(COURSES[0].field), [find, setFind] = useState(''), [found, setFound] = useState<Course[] | null>(null)
  const act = async (k: string, fn: () => Promise<unknown>) => { if (busy) return; setBusy(k); setError(''); try { await fn(); await client.invalidateQueries({ queryKey: ['/lists'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  const add = (source: string, k = 'add', name?: string) => act(k, async () => { const l = await api<View_>('POST', '/lists', { id, source, name }); setId(uuidv7()); setLink(''); setOpen(l.id) })
  const pick = () => act('pick', () => api('POST', '/folder/pick'))
  const course = (x: Course) => <Row key={x.url} style={{ minHeight: 48 }}><View style={{ flex: 1 }}><T w={500}>{x.name}</T><T size={12} dim>{x.by}</T></View><Act icon="add-circle" title={t('جهّزه', 'Get it')} busy={busy === x.url} disabled={!!busy} onPress={() => add(x.url, x.url, x.name)} /></Row>
  return <Screen back title={t('تحميل قوايم فيديوهات', 'Save video lists')}>
    {error ? <Note bad text={error} /> : null}
    {!d ? <Skeleton rows={3} /> : <>
      {!d.can ? <Note text={t('الحفظ محتاج تطبيق الموبايل أو الكمبيوتر.', 'Saving needs the phone or the computer app.')} /> : <Card style={{ gap: 8 }}><Row><Icon name="folder-open" color={c.accent} /><T w={700} style={{ flex: 1 }}>{d.folder ? t(`بيتحفظ في: ${d.folder}`, `Saved in: ${d.folder}`) : t('هيتحفظ فين؟', 'Where should it be saved?')}</T>{d.folder ? <Act icon="create" title={t('غيّره', 'Change')} busy={busy === 'pick'} disabled={!!busy} onPress={pick} /> : null}</Row>
        {d.folder ? null : <><T dim>{t('اختار فولدر مرة واحدة، زي فولدر الفيديوهات. وكيلي هيعمل جواه "وكيلي فيديوهات".', 'Choose a folder once, such as your videos. Wakeel makes its own folder inside it.')}</T><Button icon="folder-open" busy={busy === 'pick'} title={t('اختار فولدر', 'Choose a folder')} onPress={pick} /></>}</Card>}
      <Card style={{ gap: 12 }}><Field label={t('لينك القايمة أو الكورس', 'Link of the list or course')} placeholder="https://" ltr multiline style={{ minHeight: 64 }} autoCapitalize="none" autoCorrect={false} value={link} onChangeText={setLink} maxLength={20_000} />
        <T size={13} dim>{t('كذا لينك؟ كل واحد في سطر. لينكات يوتيوب بتتفتح للمتابعة والتلخيص من غير تحميل.', 'Several links? One on each line. YouTube links are followed and summarized, not saved.')}</T>
        <Button icon="list" busy={busy === 'add'} disabled={!!busy && busy !== 'add'} need={[!/https?:\/\/\S{4}/.test(link) && t('لينك', 'a link')]} title={t('هات القايمة', 'Get the list')} onPress={() => add(link)} /></Card>
      {d.lists.map(l => <One key={l.id} l={l} now={d.now?.list === l.id ? d.now : null} open={open === l.id} onOpen={() => setOpen(open === l.id ? '' : l.id)} busy={busy} act={act} ready={!!d.folder} />)}
      <T w={700} size={18}>{t('كورسات مجانية جاهزة للتحميل', 'Free courses ready to save')}</T>
      <T dim>{t('من جامعات عالمية بترخيص يسمح بالحفظ للتعلم. الشرح بالإنجليزي، وأقدر ألخصهولك بالمصري.', 'From universities that allow saving them to learn.')}</T>
      <Chips value={field} onChange={setField} items={COURSES.map(f => ({ v: f.field, label: f.field }))} />
      <Card style={{ gap: 4 }}>{COURSES.find(f => f.field === field)!.list.map(course)}</Card>
      <Card style={{ gap: 12 }}><Field label={t('دوّر في حوالي 500 كورس من MIT', 'Search about 500 MIT courses')} placeholder="marketing" ltr autoCapitalize="none" value={find} onChangeText={setFind} maxLength={80} />
        <Button kind="soft" icon="search" busy={busy === 'find'} disabled={!!busy && busy !== 'find'} need={[!/[a-z]{2}/i.test(find) && t('التخصص بالإنجليزي', 'the subject')]} title={t('دوّر', 'Search')} onPress={() => act('find', async () => setFound(await api<Course[]>('POST', '/lists/find', { words: find })))} />
        {found ? found.length ? found.map(course) : <T dim>{t('مفيش كورس بالاسم ده. جرّب كلمة أعم.', 'No course by that name. Try a wider word.')}</T> : null}</Card>
      <More title={t('مواقع كورسات تانية بتسمح بالتحميل', 'More sites that allow saving')}>{SITES.map(s => <Card key={s.url} label={s.name} onPress={() => void Linking.openURL(s.url)} style={{ gap: 4 }}><Row><T w={700} style={{ flex: 1 }}>{s.name}</T><Icon name="open" size={18} color={c.dim} /></Row><T dim>{s.what}</T><T size={12} style={{ color: s.auto ? c.accent : c.dim }}>{s.auto ? t('وكيلي بيحمّل منه', 'Wakeel saves from it') : t('التحميل من زرار الموقع نفسه', 'Use the site\'s own download button')}</T></Card>)}</More>
    </>}
  </Screen>
}
function One({ l, now, open, onOpen, busy, act, ready }: { l: View_; now: All['now']; open: boolean; onOpen: () => void; busy: string; act: (k: string, fn: () => Promise<unknown>) => Promise<void>; ready: boolean }) {
  const c = useColors(), all = l.items.filter(i => i.state !== 'off'), done = all.filter(i => i.state === 'done').length, bad = all.filter(i => i.state === 'bad').length, seen = l.items.filter(i => i.seen).length, watch = l.kind === 'watch', asks = l.state === 'new' || l.state === 'paused' || (l.state === 'done' && bad > 0)
  const [want, setWant] = useState<Quality>((l.quality || (l.sizes.some(s => s.q === '720') ? '720' : 'best')) as Quality), [skip, setSkip] = useState<string[]>(() => l.items.filter(i => i.state === 'off').map(i => i.id)), [sure, setSure] = useState(false), [more, setMore] = useState(30), size = l.sizes.find(s => s.q === want)
  const go = (path: string, body: object = {}) => act(`${l.id}${path}`, () => api('POST', `/lists/${l.id}/${path}`, body)), at = now && now.total ? now.got / now.total : 0
  return <Card style={{ gap: 10 }}>
    <Press accessibilityRole="button" accessibilityLabel={l.title} accessibilityState={{ expanded: open }} onPress={onOpen}><Row><Icon name={watch ? 'logo-youtube' : l.state === 'done' && !bad ? 'checkmark-circle' : 'videocam'} color={c.accent} /><View style={{ flex: 1 }}><T w={700}>{l.title}</T><T size={13} dim>{watch ? t(`شفت ${seen} من ${l.items.length}`, `${seen} of ${l.items.length} watched`) : l.state === 'new' ? t(`${l.items.length} فيديو`, `${l.items.length} videos`) : t(`نزل ${done} من ${all.length}${bad ? `، و${bad} مانزلش` : ''}`, `${done} of ${all.length} saved${bad ? `, ${bad} failed` : ''}`)}</T></View><Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.dim} /></Row></Press>
    {l.state === 'on' && !watch ? <><Progress work={{ label: now?.total ? `${l.items.find(i => i.id === now.item)?.title ?? ''} (${about(now.got)} / ${about(now.total)})` : t('مستني الإنترنت أو بيبدأ', 'Starting, or waiting for the internet'), steps: done, share: all.length ? (done + at) / all.length : null, left: null }} /><Button kind="soft" icon="pause" busy={busy === `${l.id}pause`} title={t('وقّف مؤقتاً', 'Pause')} onPress={() => go('pause')} /></> : null}
    {l.note && open ? <T size={13} dim>{l.note}</T> : null}
    {asks && (open || l.state !== 'done') ? <><T w={500} size={14}>{t('الجودة', 'Quality')}</T><Chips value={want} onChange={setWant} items={l.sizes.map(s => ({ v: s.q, label: `${quality(s.q)}${s.known ? ` · ${s.known < s.n ? '+' : ''}${about(s.bytes)}` : ''}` }))} />
      <Button icon="download" busy={busy === `${l.id}start`} disabled={!!busy && busy !== `${l.id}start`} need={[!ready && t('الفولدر (من فوق)', 'the folder (above)'), l.items.length === skip.length && t('فيديو واحد على الأقل', 'at least one video')]} title={l.state === 'new' ? t(`حمّل ${l.items.length - skip.length} فيديو`, `Save ${l.items.length - skip.length} videos`) : bad ? t('جرّب اللي مانزلش تاني', 'Try the failed ones again') : t('كمّل', 'Go on')} onPress={() => go('start', { quality: want, skip })} />
      {size && size.bytes > 2e9 ? <T size={13} style={{ color: c.warn }}>{t('الحجم كبير. الأحسن على الواي فاي، واتأكد إن فيه مساحة.', 'This is large. Use Wi-Fi and make sure there is room.')}</T> : null}</> : null}
    {open ? <>{l.items.slice(0, more).map((i, n) => { const off = skip.includes(i.id), can = asks && i.state !== 'done'; return <View key={i.id} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 8, gap: 4 }}>
        <Press accessibilityRole={can || watch ? 'checkbox' : 'text'} accessibilityLabel={i.title} accessibilityState={{ checked: watch ? i.seen : can ? !off : i.state === 'done' }} disabled={!can && !watch} onPress={() => (watch ? void go('seen', { video: i.id, seen: !i.seen }) : setSkip(off ? skip.filter(x => x !== i.id) : [...skip, i.id]))}><Row style={{ minHeight: 44 }}><Icon name={watch ? (i.seen ? 'checkbox' : 'square-outline') : i.state === 'done' ? 'checkmark-circle' : i.state === 'bad' ? 'alert-circle' : can ? (off ? 'square-outline' : 'checkbox') : now?.item === i.id ? 'download' : 'time'} color={i.state === 'bad' ? c.bad : off && can ? c.dim : c.accent} /><T style={{ flex: 1 }} dim={off && can}>{`${n + 1}. ${i.title}`}</T>{i.size ? <T size={12} dim>{about(i.size)}</T> : null}</Row></Press>
        {i.error ? <T size={13} style={{ color: c.bad }}>{i.error}</T> : null}
        {i.page ? <Acts><Act icon="play" title={t('افتحه', 'Open')} onPress={() => void Linking.openURL(i.page!)} /><Act icon="document-text" title={t('لخصهولي', 'Summarize')} disabled={!!busy} onPress={() => act(`sum${i.id}`, () => startChat(t(`لخصلي الفيديو ده بأهم نقاطه وتوقيتها: ${i.page}`, `Summarize this video with its key points and times: ${i.page}`), i.title.slice(0, 200)))} /></Acts> : null}
      </View> })}
      {l.items.length > more ? <Button kind="soft" title={t(`وريني الباقي (${l.items.length - more})`, `Show the rest (${l.items.length - more})`)} onPress={() => setMore(400)} /> : null}
      {done && !watch ? <T size={13} dim>{t(`الملفات في: وكيلي فيديوهات / ${l.title}`, `Files are in: وكيلي فيديوهات / ${l.title}`)}</T> : null}
      <Button kind="bad" icon="trash" busy={busy === `${l.id}del`} title={sure ? t('أكيد؟ الفيديوهات اللي نزلت هتفضل', 'Sure? Saved videos stay') : t('شيل القايمة', 'Remove the list')} onPress={() => (sure ? void act(`${l.id}del`, () => api('DELETE', `/lists/${l.id}`)) : setSure(true))} /></> : null}
  </Card>
}
