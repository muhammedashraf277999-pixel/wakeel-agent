import { useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { AppState, Keyboard, useWindowDimensions, Platform, StyleSheet, TextInput, View } from 'react-native'
import { Badge, Button, Card, Chips, Glyph, Icon, Note, Press, Rise, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { Progress, type Work } from '../../components/progress'
import { ClearTasks } from '../../components/cleartasks'
import { Mic } from '../../components/voice'
import { api, useApi, uuidv7 } from '../../lib/api'
import { askForPermissions, backgroundOn, hasBackground, unrestricted } from '../../lib/background'
import { cronText, getLang, t, when } from '../../lib/i18n'
import { startChat } from '../../lib/ask'
import { pick } from '../../lib/pick'
import { pickPhotos } from '../../lib/transfer'

type Task = { work: Work | null; id: string; title: string; status: string; cron: string | null; watch: number; after: string | null; next_run_at: number | null; last_run_at: number | null; agent: string }
const open = ['queued', 'running', 'waiting_approval', 'waiting_network', 'waiting_quota', 'waiting_phone'], ended = ['done', 'failed', 'cancelled']
let kept: 'all' | 'open' | 'scheduled' | 'done' = 'all' // keeps the filter when the screen is opened again
const icons: Record<string, IconName> = { queued: 'hourglass-outline', running: 'flash', waiting_approval: 'hand-left', waiting_network: 'cloud-offline-outline', waiting_quota: 'battery-charging-outline', waiting_phone: 'lock-closed-outline', scheduled: 'calendar', done: 'checkmark', failed: 'alert', cancelled: 'stop' }
const ideas = (): { icon: IconName; label: string; prompt: string; mode: 'now' | 'daily' }[] => [
  { icon: 'newspaper-outline', label: t('ملخص أخبار كل يوم', 'Daily news brief'), prompt: t('لخصلي أهم 5 أخبار في التكنولوجيا النهارده، ومع كل خبر رابطه', 'Summarize today\u2019s top 5 tech stories, each with its link'), mode: 'daily' },
  { icon: 'logo-youtube', label: t('تلخيص فيديو', 'Summarize a video'), prompt: t('لخصلي الفيديو ده في نقاط بتوقيتها، وقولي أهم اللي اتقال: ', 'Summarize this video in timed points and give me the key takeaways: '), mode: 'now' },
  { icon: 'search-outline', label: t('بحث معمق', 'Deep research'), prompt: t('اعمل بحث كامل بمصادره وجدول مقارنة عن: ', 'Research this fully, with sources and a comparison table: '), mode: 'now' },
  { icon: 'pricetags-outline', label: t('مقارنة أسعار', 'Compare prices'), prompt: t('قارن أسعار ومواصفات: ', 'Compare prices and specs of: '), mode: 'now' },
  { icon: 'document-text-outline', label: t('تلخيص ملف', 'Summarize a file'), prompt: t('لخص الملف ده في نقاط واستخرج أهم الأرقام', 'Summarize this file in points and pull out the key numbers'), mode: 'now' },
  { icon: 'document-attach-outline', label: t('عرض أو تقرير جاهز', 'Ready report or slides'), prompt: t('اعمل لي ملف PowerPoint من 6 شرائح عن: ', 'Make a 6-slide PowerPoint about: '), mode: 'now' },
  { icon: 'pulse-outline', label: t('صحة الجهاز كل يوم', 'Daily device health'), prompt: t('افحص صحة الجهاز وحالة مهامي، وقولي لو فيه حاجة محتاجة تدخل', 'Check this device\u2019s health and my tasks, and tell me if anything needs attention'), mode: 'daily' },
  { icon: 'bug-outline', label: t('افحص آخر خطأ', 'Inspect the latest error'), prompt: t('حلل أحدث ملف log في الفولدر بتاعي، وقولي سبب الخطأ المتكرر وحله', 'Analyze the newest log file in my folder and explain the repeated error and its fix'), mode: 'now' },
  { icon: 'eye-outline', label: t('متابعة موضوع', 'Follow a topic'), prompt: t('تابع الجديد عن الموضوع ده وابعتلي اللي اتغير بس: ', 'Follow this topic and send only what changed: '), mode: 'daily' },
]

/** Shown until Android is allowed to keep the agent working while the phone sleeps. */
function KeepAwake() {
  const c = useColors(), [show, setShow] = useState(false)
  useFocusEffect(useCallback(() => {
    const check = async () => setShow(await backgroundOn() && !unrestricted())
    check()
    const s = AppState.addEventListener('change', a => { if (a === 'active') check() })
    return () => s.remove()
  }, []))
  return show ? <Card label={t('خليه شغال والموبايل نايم', 'Keep it working while the phone sleeps')} onPress={askForPermissions} style={{ borderColor: c.accent }}><Row><Icon name="moon" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('خليه شغال والموبايل نايم', 'Keep it working while the phone sleeps')}</T></Row><T dim>{t('اضغط ووافق على الإشعارات وعلى التشغيل من غير قيود البطارية.', 'Tap, then allow notifications and unrestricted battery use.')}</T></Card> : null
}

/** The way in for a new person: one step at a time, gone once a first task is done. */
function FirstSteps({ ready, done }: { ready: boolean; done: boolean }) {
  const c = useColors(), step = (n: number, ok: boolean, on: boolean, title: string, text: string, onPress?: () => void) => <Card key={n} label={title} onPress={on ? onPress : undefined} style={on ? { borderColor: c.accent } : { opacity: ok ? 0.7 : 0.55 }}><Row><View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? c.accent : c.soft }}>{ok ? <Icon name="checkmark" size={17} color={c.onAccent} /> : <T w={700} size={14}>{n}</T>}</View><T w={700} style={{ flex: 1 }}>{title}</T></Row>{on ? <T dim size={14}>{text}</T> : null}</Card>
  if (ready && done) return null
  return <>{step(1, ready, !ready, t('وصّل المساعد الأول', 'Connect the assistant first'), t('مجاني، بالخطوات، وفي دقيقتين.', 'Free, step by step, in two minutes.'), () => router.push('/provider'))}
    {step(2, done, ready, t('جرّب أول مهمة', 'Try a first task'), t('اكتبها فوق، أو اختار فكرة من تحت.', 'Write it above, or pick an idea below.'))}</>
}

/** The person's fixed list: one press runs a task again. */
function Saved() {
  const c = useColors(), client = useQueryClient(), list = useApi<{ id: string; title: string }[]>('/saved').data ?? []
  const [busy, setBusy] = useState(''), [error, setError] = useState('')
  const run = async (saved?: string) => { setBusy(saved ?? 'all'); setError(''); try { await api('POST', '/saved/run', { id: uuidv7(), ...(saved ? { saved } : {}) }); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  if (!list.length) return null // the way in is on the tools screen
  return <Card style={{ gap: 12 }}><Row><Icon name="bookmark" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('قائمتي الثابتة', 'My list')}</T>
      <Press accessibilityRole="button" accessibilityLabel={t('تعديل القائمة', 'Edit list')} onPress={() => router.push('/saved')} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><T size={14} w={500} color={c.accent}>{t('تعديل', 'Edit')}</T></Press></Row>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...list, ...(list.length > 1 ? [{ id: 'all', title: t('شغّل الكل', 'Run all') }] : [])].map(x => <Press key={x.id} accessibilityRole="button" accessibilityLabel={`${t('شغّل', 'Run')} ${x.title}`} disabled={!!busy} onPress={() => run(x.id === 'all' ? undefined : x.id)}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 22, backgroundColor: x.id === 'all' ? c.accent : c.soft, opacity: busy && busy !== x.id ? 0.5 : 1 }}><Icon name={x.id === 'all' ? 'play-forward' : 'play'} size={15} color={x.id === 'all' ? c.onAccent : c.accent} /><T size={14} w={500} lines={1} color={x.id === 'all' ? c.onAccent : c.accent} style={{ maxWidth: 220 }}>{x.title}</T></Press>)}</View>
    {error ? <Note bad text={error} /> : null}</Card>
}

/** The first thing on screen: say what you want and send. */
function Composer({ onSent }: { onSent: () => void }) {
  const c = useColors(), ar = getLang() === 'ar', narrow = useWindowDimensions().width < 520
  const [text, setText] = useState(''), [id, setId] = useState(uuidv7), /** The part of the app that the person did not want for this text. */ [plain, setPlain] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [ultra, setUltra] = useState(false)
  const found = pick(text), fits = found && found.label !== plain ? found : null
  const send = async () => {
    if (fits) { Keyboard.dismiss(); router.push(fits.to); setText(''); setPlain(''); return }
    setBusy(true); setError('')
    try {
      await api('POST', '/tasks', { id, prompt: text.trim(), ...(ultra ? { ultra } : {}) })
      setText(''); setPlain(''); setId(uuidv7()); Keyboard.dismiss(); onSent()
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return <View style={{ borderRadius: 28, overflow: 'hidden', padding: 20, gap: 16, boxShadow: '0 2px 6px rgba(4, 40, 28, 0.18), 0 22px 48px rgba(4, 60, 42, 0.26)' }}>
    <LinearGradient colors={[c.heroB, c.heroA]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
    <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.07)', 'rgba(255,255,255,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 110 }} />
    <T size={24} w={700} color="#FFFFFF">{t('سلّمني مهمة', 'Hand me a task')}</T>
    <View style={{ backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.22)', borderWidth: 1, borderRadius: 20, padding: 8 }}>
      <TextInput accessibilityLabel={t('اكتب مهمة سريعة', 'Write a quick task')} multiline maxLength={20000} value={text} onChangeText={setText} placeholder={t('اكتب أي حاجة عايزها: سؤال، ملف، فيديو، بحث، خطة...', 'Anything you want: a question, file, video, research, plan...')} placeholderTextColor="rgba(255,255,255,0.65)"
        style={{ color: '#FFFFFF', fontFamily: 'Plex_400', fontSize: 16, lineHeight: 26, minHeight: 60, maxHeight: 160, paddingHorizontal: 8, paddingVertical: 4, textAlignVertical: 'top', textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr' }} />
      {fits ? <Row style={{ backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, paddingHorizontal: 12, minHeight: 44, marginBottom: 4 }}><Icon name={fits.icon} size={18} color="#FFFFFF" /><T size={13} color="#FFFFFF" style={{ flex: 1 }}>{t('هفتحها لك في', 'This opens in')}: {fits.label}</T>
        <Press accessibilityRole="button" accessibilityLabel={t('لأ، نفذها هنا', 'No, just do it here')} onPress={() => setPlain(fits.label)} style={{ minHeight: 44, justifyContent: 'center' }}><T size={13} w={700} color="#FFFFFF">{t('لأ، نفذها هنا', 'No, just do it here')}</T></Press></Row> : null}
      <Row style={{ gap: 6 }}>
        <Press accessibilityRole="button" accessibilityLabel={t('مهمة جديدة', 'New task')} onPress={() => { router.push({ pathname: '/new', params: { prompt: text } }); setText('') }} style={{ minHeight: 44, paddingHorizontal: 8, flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="options-outline" color="#FFFFFF" />{narrow ? null : <T size={14} color="#FFFFFF">{t('موعد أو ملف', 'Time or file')}</T>}</Press>
        <Press accessibilityRole="switch" accessibilityLabel={t('وضع ألترا', 'Ultra mode')} accessibilityState={{ checked: ultra }} onPress={() => setUltra(!ultra)} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: ultra ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }}><Icon name={ultra ? 'diamond' : 'diamond-outline'} size={15} color={ultra ? '#0A3B2D' : '#FFFFFF'} /><T size={13} w={500} color={ultra ? '#0A3B2D' : '#FFFFFF'}>{t('ألترا', 'Ultra')}</T></Press>
        <View style={{ flex: 1 }} />
        <Press accessibilityRole="button" accessibilityLabel={t('مهمة من صورة', 'Task from a picture')} onPress={async () => { setError(''); try { const [p] = await pickPhotos(Platform.OS !== 'web', false); if (p) { router.push({ pathname: '/new', params: { prompt: text, photo: JSON.stringify(p) } }); setText('') } } catch (e) { setError((e as Error).message) } }} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={22} color="#FFFFFF" /></Press>
        <Mic light onError={setError} onText={s => (text.trim() ? setText(p => `${p} ${s}`) : startChat(s, undefined, { talk: true }).catch(e => setError((e as Error).message)))} />
        <Press accessibilityRole="button" accessibilityLabel={t('ابعت المهمة', 'Send task')} disabled={!text.trim() || busy} onPress={send} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: text.trim() && !busy ? 1 : 0.5 }}><Icon name="arrow-up" size={24} color="#0A3B2D" /></Press>
      </Row>
    </View>
    {ultra ? <T size={12} color="rgba(255,255,255,0.8)">{t('شغل أدق ومتراجع قبل ما يوصلك، وبياخد وقت أطول.', 'More careful work, reviewed before you get it. It takes longer.')}</T> : null}
    {error ? <Note bad text={error} /> : null}
  </View>
}

export default function Tasks() {
  const c = useColors(), client = useQueryClient(), /** The tasks chosen to be deleted. Null when nothing is being deleted. */ [picked, setPicked] = useState<string[] | null>(null)
  const [filter, setFilter] = useState(kept), [more, setMore] = useState(false), wide = useWindowDimensions().width >= 900
  const q = useApi<Task[]>('/tasks', d => (d?.some(x => open.includes(x.status)) ? 3000 : 20_000))
  const me = useApi<{ ready: boolean }>('/me'), notion = useApi<{ notion: string | null }>('/services').data?.notion
  const all = q.data ?? []
  const groups = { all, open: all.filter(x => open.includes(x.status)), scheduled: all.filter(x => x.status === 'scheduled'), done: all.filter(x => ended.includes(x.status)) }
  const list = groups[filter], needs = all.filter(x => x.status === 'waiting_approval'), offline = all.some(x => x.status === 'waiting_network')
  return <Screen wide title={t('المهام', 'Tasks')} onRefresh={() => { q.refetch(); me.refetch() }} refreshing={q.isRefetching && !q.isLoading && !groups.open.length}
    action={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: offline ? c.warn : c.accent2 }} /><T size={13} dim>{offline ? t('مستني الإنترنت', 'Waiting for internet') : t('شغال', 'Working')}</T></View>}>
    <Composer onSent={() => { client.invalidateQueries() }} />
    {me.data && q.data ? <FirstSteps ready={me.data.ready} done={all.some(x => x.last_run_at)} /> : null}
    <Saved />
    {hasBackground && me.data?.ready ? <KeepAwake /> : null}
    {needs.length ? <Card onPress={() => router.push(`/task/${needs[0].id}`)} style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><Row><Icon name="hand-left" color={c.warn} /><T w={500} color={c.warn} style={{ flex: 1 }}>{needs.length === 1 ? t('مهمة مستنية موافقتك', 'One task needs your OK') : t(`${needs.length} مهام مستنية موافقتك`, `${needs.length} tasks need your OK`)}</T></Row></Card> : null}
    {!q.isLoading && !all.length ? <><T w={700}>{t('ابدأ بفكرة', 'Start with an idea')}</T>
      {ideas().slice(0, more ? undefined : 4).map((x, i) => <Rise key={x.label} i={i}><Card label={x.label} onPress={() => router.push({ pathname: '/new', params: { prompt: x.prompt, mode: x.mode } })}><Row><Glyph icon={x.icon} /><View style={{ flex: 1 }}><T w={500}>{x.label}</T><T size={13} dim lines={1}>{x.prompt}</T></View></Row></Card></Rise>)}{more ? null : <Button kind="soft" title={t('أفكار أكتر', 'More ideas')} onPress={() => setMore(true)} />}</>
      : <Chips value={filter} onChange={v => { kept = v; setFilter(v) }} items={[{ v: 'all', label: t('الكل', 'All') }, { v: 'open', label: `${t('شغالة', 'Active')} ${groups.open.length || ''}`.trim() }, { v: 'scheduled', label: `${t('مجدولة', 'Scheduled')} ${groups.scheduled.length || ''}`.trim() }, { v: 'done', label: t('منتهية', 'Finished') }]} />}
    {picked ? <ClearTasks picked={picked} timed={all.filter(x => picked.includes(x.id) && x.status === 'scheduled').length} onAll={() => setPicked(list.map(x => x.id))} onClose={() => setPicked(null)} onGone={async () => { setPicked(null); await client.invalidateQueries() }}>{notion ? <Button kind="soft" icon="open-outline" title={t('امسح من مهام نوشن', 'Delete Notion tasks')} onPress={() => { setPicked(null); router.push('/notion') }} /> : null}</ClearTasks>
      : all.length ? <Press accessibilityRole="button" accessibilityLabel={t('امسح مهام', 'Delete tasks')} onPress={() => setPicked([])} style={{ minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="trash-outline" size={17} color={c.dim} /><T size={14} dim>{t('امسح مهام', 'Delete tasks')}</T></Press> : null}
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} />
      : <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 12 }}>{list.map((x, i) => { const bad = x.status === 'failed', warn = x.status === 'waiting_approval'; return <View key={x.id} style={wide ? { flexGrow: 1, flexBasis: '45%', maxWidth: '49.4%' } : undefined}><Rise i={i}><Card label={x.title} onPress={() => (picked ? setPicked(picked.includes(x.id) ? picked.filter(z => z !== x.id) : [...picked, x.id]) : router.push(`/task/${x.id}`))} style={picked?.includes(x.id) ? { borderColor: c.bad, borderWidth: 1.5 } : undefined}>
        <Row style={{ alignItems: 'flex-start', gap: 12 }}>
          {picked ? <Icon name={picked.includes(x.id) ? 'checkbox' : 'square-outline'} color={picked.includes(x.id) ? c.bad : c.dim} /> : null}<Glyph icon={icons[x.status] ?? 'flash'} tone={bad ? 'bad' : warn ? 'warn' : 'soft'} />
          <View style={{ flex: 1, gap: 4 }}><T w={500} lines={2}>{x.title}</T>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}><Badge status={x.status} /><T size={13} dim>{x.status === 'scheduled' ? x.cron ? `${x.watch ? t('متابعة · ', 'Watching · ') : ''}${cronText(x.cron)}` : x.after ? t('بعد مهمة تانية', 'After another task') : when(x.next_run_at) : x.last_run_at ? when(x.last_run_at) : x.agent}</T></Row>{x.status === 'running' && x.work ? <Progress small work={x.work} /> : null}</View>
        </Row></Card></Rise></View> })}</View>}
    {!q.isLoading && !q.error && all.length && !list.length ? <T dim style={{ textAlign: 'center', paddingVertical: 24 }}>{t('مفيش مهام هنا دلوقتي', 'Nothing here right now')}</T> : null}
  </Screen>
}
