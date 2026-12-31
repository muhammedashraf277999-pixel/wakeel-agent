import { router } from 'expo-router'
import { useState } from 'react'
import { Platform, TextInput, View } from 'react-native'
import { Button, Card, Glyph, Icon, Note, Press, Row, Screen, T, useColors, type IconName } from '../../components/ui'
import { OnTime } from '../../components/ontime'
import { Photos } from '../../components/photos'
import { Mic } from '../../components/voice'
import { hits } from '../../engine/find'
import { clockIn } from '../../engine/live'
import { api, useApi, uuidv7 } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import { opened } from '../../lib/recent'
import { tools } from '../../lib/tools'
import { pickPhotos } from '../../lib/transfer'

type Mode = 'auto' | 'assistant' | 'teacher'
/** One light card, only when it is time for it: the morning brief, the evening wrap-up, or the switch that keeps reminders on time. */
function Now({ ready }: { ready?: boolean }) {
  const c = useColors(), today = useApi<{ city: { tz: string } | null; next: { name: string; at: number } | null }>('/today', 60_000).data, brief = useApi<{ text: string | null }>('/brief', 60_000).data, dusk = useApi<{ time: string | null; late: unknown[] }>('/evening', 60_000).data, waits = useApi<{ at: number; done: number }[]>('/events', 60_000).data?.some(e => !e.done && e.at > Date.now()), meds = !!useApi<{ meds: unknown[] }>('/care', 60_000).data?.meds.length, d = new Date(), clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const card = (icon: IconName, title: string, text: string, to: '/provider' | '/events' | '/evening' | '/day') => <Card label={title} onPress={() => router.push(to)}><Row style={{ gap: 12 }}><Glyph icon={icon} size={40} /><View style={{ flex: 1 }}><T w={700}>{title}</T><T size={14} dim lines={3}>{text}</T></View><Icon name={getLang() === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row></Card>
  // Nothing works before this, so it takes the card's place until it is done.
  if (ready === false) return card('sparkles', t('وصّل المساعد الأول', 'Connect the assistant first'), t('مجاني، بالخطوات، وفي دقيقتين.', 'Free, step by step, in two minutes.'), '/provider')
  if (dusk?.time && clock >= dusk.time) return card('moon', t('مراجعة المساء', 'Evening wrap-up'), dusk.late.length ? t(`${dusk.late.length} حاجة لسه مفتوحة. اقفل يومك في دقيقة.`, `${dusk.late.length} still open. Close your day in a minute.`) : t('شوف خلصت إيه النهارده.', 'See what you got done today.'), '/evening')
  if (brief?.text && d.getHours() < 13) return card('sunny', t('ملخص الصباح', 'Morning brief'), brief.text, '/events')
  return <>{waits || meds ? <OnTime /> : null}{card('partly-sunny', t('يومك', 'Your day'), today?.next ? t(`${today.next.name} ${clockIn(today.next.at, today.city!.tz)}. الجو والأسعار وتنبيهاتك هنا.`, 'Weather, prices and your alerts are here.') : t('الجو والصلاة والأسعار وتنبيهاتك في مكان واحد.', 'Weather, prayers, prices and alerts in one place.'), '/day')}</>
}
/** The home screen: a box to write, say or show, the way of answering, and nothing else to read. */
export default function Home() {
  const c = useColors(), ar = getLang() === 'ar', me = useApi<{ ready: boolean; name: string }>('/me').data, name = me?.name?.split(' ')[0], hour = new Date().getHours()
  const [text, setText] = useState(''), [images, setImages] = useState<string[]>([]), [mode, setMode] = useState<Mode>('auto'), [ids, setIds] = useState(() => ({ chat: uuidv7(), message: uuidv7() })), [busy, setBusy] = useState(false), [error, setError] = useState(''), can = !busy && !!(text.trim() || images.length)
  const act = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  // The ids stay the same until it is taken, so a second try never makes a second chat.
  const send = (said?: string) => act(async () => {
    await api('POST', `/chats/${ids.chat}`, { id: ids.message, text: (said ?? text).trim().slice(0, 20_000) || t('اشرح اللي في الصورة', 'Explain this picture'), ...(said ? { spoken: true } : { typed: true }), ...(mode === 'auto' ? {} : { mode }), ...(images.length ? { images } : {}) })
    setText(''); setImages([]); setIds({ chat: uuidv7(), message: uuidv7() }); router.push(`/chat/${ids.chat}`)
  })
  const photo = (camera: boolean) => act(async () => { const l = await pickPhotos(camera); setImages(a => [...a, ...l.map(p => p.id)].slice(-5)) })
  const tool = (icon: IconName, label: string, onPress: () => void) => <Press accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={c.dim} /></Press>
  // A short line that names a tool offers it, one press away. Longer ones are requests.
  const said = text.trim(), near = said.length > 2 && said.split(/\s+/).length < 4 ? tools().flatMap(g => g.list).filter(([, label, , more]) => hits(said, `${label} ${more}`, false)).slice(0, 2) : []
  return <Screen title={t('وكيلي', 'Wakeel')} action={<Press accessibilityRole="button" accessibilityLabel={t('محادثاتك', 'Your chats')} onPress={() => router.push('/chats')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="time-outline" size={24} color={c.text} /></Press>}>
    <View style={{ paddingTop: 40, paddingBottom: 12, gap: 2 }}><T dim style={{ textAlign: 'center' }}>{hour < 12 ? t('صباح الخير', 'Good morning') : t('مساء الخير', 'Good evening')}{name ? (ar ? ` يا ${name}` : `, ${name}`) : ''}</T><T size={27} w={700} style={{ textAlign: 'center' }}>{t('أعمل لك إيه النهارده؟', 'What can I do for you?')}</T></View>
    <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 26, padding: 10, boxShadow: '0 12px 34px rgba(3, 30, 20, 0.10)' }}>
      <Photos images={images} onRemove={x => setImages(a => a.filter(y => y !== x))} onAsk={setText} />
      <TextInput accessibilityLabel={t('اكتب رسالتك', 'Write your message')} multiline maxLength={20000} value={text} onChangeText={setText} placeholder={t('اسأل أو اطلب أي حاجة...', 'Ask or request anything...')} placeholderTextColor={c.dim}
        onKeyPress={e => { const k = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); if (can) send() } }}
        style={{ color: c.text, fontFamily: 'Plex_400', fontSize: 17, lineHeight: 28, minHeight: 84, maxHeight: 200, paddingHorizontal: 10, paddingVertical: 8, textAlignVertical: 'top', textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}) }} />
      <Row style={{ gap: 2 }}>
        {tool('image-outline', t('أرفق صورة', 'Attach a picture'), () => photo(false))}{Platform.OS === 'web' ? null : tool('camera-outline', t('صوّر', 'Camera'), () => photo(true))}
        <View style={{ flex: 1 }} />
        <Mic onError={setError} onText={s => (text.trim() ? setText(v => `${v} ${s}`) : send(s))} />
        <Press accessibilityRole="button" accessibilityLabel={t('ابعت الرسالة', 'Send message')} accessibilityState={{ disabled: !can }} disabled={!can} onPress={() => send()} style={{ width: 46, height: 46, marginStart: 8, borderRadius: 23, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: can ? 1 : 0.45 }}><Icon name="arrow-up" size={24} color={c.onAccent} /></Press>
      </Row>
    </View>
    {near.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>{near.map(([icon, label, to]) => <Press key={to} accessibilityRole="button" accessibilityLabel={t(`افتح ${label}`, `Open ${label}`)} onPress={() => { opened(to); if (to === '/events') router.navigate(to); else router.push(to) }} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: c.soft }}><Icon name={icon} size={16} color={c.accent} /><T size={14} w={500}>{label}</T></Press>)}</View> : null}
    <View accessibilityRole="radiogroup" accessibilityLabel={t('طريقة الرد', 'Way of answering')} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{([['auto', 'sparkles-outline', t('تلقائي', 'Auto')], ['assistant', 'flash-outline', t('مساعد', 'Assistant')], ['teacher', 'school-outline', t('مدرس', 'Teacher')]] as [Mode, IconName, string][]).map(([v, icon, label]) => { const on = v === mode; return <Press key={v} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => setMode(v)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: on ? c.soft : 'transparent' }}><Icon name={icon} size={16} color={on ? c.accent : c.dim} /><T size={14} w={500} color={on ? c.accent : c.dim}>{label}</T></Press> })}</View>
    {error ? <Note bad text={error} /> : null}
    <Now ready={me?.ready} />
  </Screen>
}
