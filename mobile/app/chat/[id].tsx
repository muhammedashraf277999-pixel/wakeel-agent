import { FileCard } from '../../components/filecard'
import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Alert, Platform, Pressable, Share, TextInput, useWindowDimensions, View } from 'react-native'
import { asksWords, Asks, pretty, question } from '../../components/asks'
import { Photos } from '../../components/photos'
import { Picture } from '../../components/picture'
import { Progress, type Work } from '../../components/progress'
import { Trouble, Waiting } from '../../components/trouble'
import { Rich } from '../../components/rich'
import { Act, Acts, Button, Card, Chips, Glyph, Icon, Note, Press, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { NotesLine, type Notes } from '../../components/notes'
import { EditPart } from '../../components/edit'
import { Room } from '../../components/room'
import { SaveAs } from '../../components/saveas'
import { Wrong } from '../../components/wrong'
import { Call, Mic, Speak, type Heed } from '../../components/voice'
import { api, useApi, uuidv7 } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import { nextSteps } from '../../lib/next'
import { copyText, pickPhotos, pickToAsk } from '../../lib/transfer'

type Mode = 'auto' | 'assistant' | 'teacher'
type Message = { mode: 'assistant' | 'teacher' | null; id: string; prompt: string; status: string; images: number; quiz: string | null; result: string | null; error: string | null; notes: Notes; files: { id: string; name: string }[]; steps: { id: string; name: string; title: string; status: string; args: string | null }[] }

const ended = ['done', 'failed', 'cancelled']
const starts = (): [IconName, string][] => [['bulb-outline', t('اشرحلي ببساطة: ', 'Explain simply: ')], ['search-outline', t('ابحثلي عن آخر أخبار ', 'Find the latest news about ')], ['logo-youtube', t('لخصلي الفيديو ده بأهم نقاطه: ', 'Summarize this video with its key points: ')], ['document-text-outline', t('اعمل لي ملف Word عن ', 'Make me a Word file about ')], ['image-outline', t('ارسم لي صورة: ', 'Draw me a picture: ')]]

/** The answer while it is being written. */
function Saying({ chat, id, onEnd, children }: { chat: string; id: string; onEnd: () => void; children: ReactNode }) {
  const now = useApi<{ id: string | null; text: string; work: Work | null }>(`/chats/${chat}/live`, 150).data, over = !!now && now.id !== id
  useEffect(() => { if (over) onEnd() }, [over])
  return now?.id !== id ? children : now.text ? <Rich text={now.text} /> : now.work ? <Progress work={now.work} /> : children
}

export default function Chat() {
  const { id, call: calling, voice, camera } = useLocalSearchParams<{ id: string; camera?: string; call?: string; voice?: string }>(), c = useColors(), client = useQueryClient(), ar = getLang() === 'ar'
  const q = useApi<{ title: string; agent?: string | null; space: string | null; mode?: 'assistant' | 'teacher' | null; course?: number; messages: Message[] }>(`/chats/${id}`, d => (d?.messages.some(m => !ended.includes(m.status)) ? 1000 : 3000)), list = q.data?.messages ?? [], live = list.find(m => !ended.includes(m.status)), newest = list.at(-1)
  const [text, setText] = useState(''), [next, setNext] = useState(uuidv7), [images, setImages] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), agents = useApi<{ id: string; name: string }[]>('/agents').data ?? [], [agent, setAgent] = useState(''), [copied, setCopied] = useState(''), [ultra, setUltra] = useState(false), narrow = useWindowDimensions().width < 520, [adds, setAdds] = useState(false)
  const [call, setCall] = useState(calling === '1'), [picked, setPicked] = useState<Mode | null>(null), mode: Mode = picked ?? q.data?.mode ?? 'auto', how = picked ? { mode: picked } : {}
  const act = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  const fresh = () => client.invalidateQueries()
  const can = !busy && !live && !!(text.trim() || images.length)
  const send = () => can && act(async () => {
    await api('POST', `/chats/${id}`, { id: next, typed: true, ...how, ...(ultra ? { ultra } : {}), text: text.trim() || t('اشرح اللي في الصورة', 'Explain this picture'), ...(images.length ? { images } : {}), ...(agent && !list.length ? { agentId: agent } : {}) })
    setText(''); setImages([]); setNext(uuidv7()); await fresh()
  })
  const stop = live?.steps.find(s => s.status === 'waiting_approval')
  const heed: Heed | null = !q.data ? null : stop ? { id: stop.id, kind: asksWords(stop.name) ? 'question' : 'allow', text: asksWords(stop.name) ? question(stop.args) : t(`محتاج موافقتك على: ${stop.title}.\n${pretty(stop.args).slice(0, 350)}\nأيوه ولا لأ؟`, `I need your yes for: ${stop.title}.\n${pretty(stop.args).slice(0, 350)}\nYes or no?`) } : live ? null : { id: newest?.id ?? 'new', kind: 'answer', text: newest?.result ?? newest?.error ?? null }
  const say = async (s: string, to: Heed) => { setError(''); try { if (to.kind === 'question') await api('POST', `/steps/${to.id}/answer`, { text: s.slice(0, 4000) }); else await api('POST', `/chats/${id}`, { id: uuidv7(), spoken: true, ...how, text: s.slice(0, 20_000), ...(agent && !list.length ? { agentId: agent } : {}) }); await fresh() } catch (e) { setError((e as Error).message); setCall(false) } }
  const halt = () => act(async () => { if (live) { await api('PATCH', `/tasks/${live.id}`, { action: 'cancel' }); await fresh() } })
  // Said into an empty box, it goes at once; added to written words, it waits for them.
  const dictated = (s: string) => { if (text.trim() || live) return setText(v => `${v}${v ? ' ' : ''}${s}`); void act(async () => { try { await api('POST', `/chats/${id}`, { id: uuidv7(), spoken: true, ...how, ...(ultra ? { ultra } : {}), text: s.slice(0, 20_000), ...(images.length ? { images } : {}), ...(agent && !list.length ? { agentId: agent } : {}) }); setImages([]) } catch (e) { setText(s); throw e } await fresh() }) }
  const remove = () => {
    const go = () => act(async () => { await api('DELETE', `/chats/${id}`); router.back(); fresh() })
    if (Platform.OS === 'web') return void go()
    Alert.alert(t('حذف المحادثة؟', 'Delete this chat?'), q.data?.course ? t('هيتمسح معاها الكورس ودروسه ودرجاتك.', 'The course, its lessons and your marks go too.') : t('هتتمسح كل رسايلها.', 'All its messages go too.'), [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('حذف', 'Delete'), style: 'destructive', onPress: go }])
  }
  const tool = (icon: IconName, label: string, onPress: () => void) => <Press accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={c.dim} /></Press>
  const photo = (camera: boolean) => act(async () => { const l = await pickPhotos(camera); setImages(a => [...a, ...l.map(p => p.id)].slice(-5)); setAdds(false) })
  useEffect(() => { if (camera === '1') photo(Platform.OS !== 'web') }, [])
  const attach = <>
    {tool('attach', t('أرفق ملف', 'Attach a file'), () => act(async () => { const f = await pickToAsk(); if (f?.photo) setImages(a => [...a, f.id].slice(-5)); else if (f) setText(s => `${s}${s ? '\n' : ''}${t('الملف', 'File')}: ${f.name}`); setAdds(false) }))}
    {tool('image-outline', t('أرفق صورة', 'Attach a picture'), () => photo(false))}
    {Platform.OS === 'web' ? null : tool('camera-outline', t('صوّر', 'Camera'), () => photo(true))}
  </>
  return <Screen back end title={q.data?.title || t('محادثة جديدة', 'New chat')}
    action={list.length ? <Row style={{ gap: 18 }}>{q.data?.course ? <Pressable accessibilityRole="button" accessibilityLabel={t('صفحة الكورس', 'Course page')} hitSlop={12} onPress={() => router.push(`/course/${id}`)}><Icon name="school" color={c.accent} /></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel={t('حذف المحادثة', 'Delete chat')} hitSlop={12} onPress={remove}><Icon name="trash-outline" color={c.dim} /></Pressable></Row> : null}
    footer={<View style={{ gap: 8 }}>
      {error ? <Note bad text={error} /> : null}
      {call ? <Call voice={voice} last={heed} onSay={say} onStop={halt} onAllow={(step, yes) => act(async () => { await api('POST', `/steps/${step}`, { approve: yes }); await fresh() })} onEnd={() => setCall(false)} onError={setError} /> : null}
      <Photos images={images} onRemove={x => setImages(a => a.filter(y => y !== x))} onAsk={setText} />
      <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 24, padding: 8, boxShadow: '0 10px 30px rgba(3, 30, 20, 0.10)' }}>
        <TextInput accessibilityLabel={t('اكتب رسالتك', 'Write your message')} multiline maxLength={20000} value={text} onChangeText={setText} placeholder={images.length ? t('اسأل عن الصورة، بالكتابة أو بالصوت...', 'Ask about the picture, typed or spoken...') : t('اكتب رسالتك...', 'Write your message...')} placeholderTextColor={c.dim}
          onKeyPress={e => { const k = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); send() } }}
          style={{ color: c.text, fontFamily: 'Plex_400', fontSize: 16, lineHeight: 26, minHeight: 44, maxHeight: 160, paddingHorizontal: 10, paddingVertical: 8, textAlignVertical: 'top', textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}) }} />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('طريقة الرد', 'Way of answering')} style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 4, paddingBottom: 4 }}>{([['auto', 'sparkles-outline', t('تلقائي', 'Auto')], ['assistant', 'flash-outline', t('مساعد', 'Assistant')], ['teacher', 'school-outline', t('مدرس', 'Teacher')]] as [Mode, IconName, string][]).map(([v, icon, label]) => { const on = v === mode; return <Press key={v} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} hitSlop={6} onPress={() => setPicked(v)} style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: on ? c.soft : 'transparent' }}><Icon name={icon} size={14} color={on ? c.accent : c.dim} /><T size={13} w={500} color={on ? c.accent : c.dim}>{label}</T></Press> })}</View>
        {narrow && adds ? <Row style={{ gap: 2 }}>{attach}</Row> : null}
        <Row style={{ gap: 2 }}>
          {narrow ? <>{tool(adds ? 'close' : 'add', t('أرفق', 'Attach'), () => setAdds(!adds))}{adds ? null : tool('image-outline', t('أرفق صورة', 'Attach a picture'), () => photo(false))}</> : attach}
          <Press accessibilityRole="switch" accessibilityLabel={t('وضع ألترا', 'Ultra mode')} accessibilityState={{ checked: ultra }} onPress={() => setUltra(!ultra)} style={{ minHeight: 36, marginStart: 4, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: ultra ? c.accent : c.line, backgroundColor: ultra ? c.soft : 'transparent' }}><Icon name={ultra ? 'diamond' : 'diamond-outline'} size={15} color={ultra ? c.accent : c.dim} />{narrow ? null : <T size={13} w={500} color={ultra ? c.accent : c.dim}>{t('ألترا', 'Ultra')}</T>}</Press>
          <View style={{ flex: 1 }} />
          {call ? null : tool('headset', t('محادثة صوتية', 'Voice conversation'), () => setCall(true))}
          <Mic onError={setError} onText={dictated} />
          {live ? <Press accessibilityRole="button" accessibilityLabel={t('وقّف الرد', 'Stop the answer')} disabled={busy} onPress={halt} style={{ width: 46, height: 46, marginStart: 8, borderRadius: 23, backgroundColor: c.badSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="stop" color={c.bad} /></Press>
            : <Press accessibilityRole="button" accessibilityLabel={t('ابعت الرسالة', 'Send message')} accessibilityState={{ disabled: !can }} disabled={!can} onPress={send} style={{ width: 46, height: 46, marginStart: 8, borderRadius: 23, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: can ? 1 : 0.45 }}><Icon name="arrow-up" size={24} color={c.onAccent} /></Press>}
        </Row>
      </View>
      {ultra ? <T size={12} dim style={{ textAlign: 'center' }}>{t('شغل أدق ومتراجع قبل ما يوصلك، وبياخد وقت أطول.', 'More careful work, reviewed before you get it. It takes longer.')}</T> : null}
    </View>}>
    {q.isLoading ? <Skeleton rows={3} /> : q.error ? <Note bad text={q.error.message} /> : !list.length ? <View style={{ gap: 12, paddingTop: 32 }}>
      <View style={{ alignItems: 'center' }}><Glyph icon="sparkles" size={64} tone="main" /></View><T size={26} w={700} style={{ textAlign: 'center' }}>{t('نتكلم في إيه؟', 'What shall we talk about?')}</T><T dim style={{ textAlign: 'center', marginBottom: 8 }}>{t('اسأل أو اطلب، وكمّل على اللي قلناه.', 'Ask or request, and build on what we said.')}</T>
      {agents.length > 1 ? <><T w={500} size={14}>{t('تكلم مين؟', 'Who do you want to talk to?')}</T><Chips value={agent || agents[0].id} onChange={setAgent} items={agents.map(a => ({ v: a.id, label: a.name }))} /></> : null}
      {starts().map(([icon, s]) => <Card key={s} label={s} onPress={() => setText(s)} style={{ paddingVertical: 12 }}><Row><Glyph icon={icon} size={36} /><T style={{ flex: 1 }}>{s.trim().replace(/:$/, '')}</T></Row></Card>)}</View> : null}
    {list.map(m => { const step = m.steps.at(-1), done = [...new Set(m.steps.filter(s => s.status === 'done').map(s => s.title))]; return <View key={m.id} style={{ gap: 12 }}>
      <View style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: c.soft, borderRadius: 20, borderBottomEndRadius: 6, paddingHorizontal: 16, paddingVertical: 10, marginTop: 8 }}><T size={16} selectable>{m.prompt}</T>{m.images ? <T size={12} dim>{t(`مع ${m.images} صورة`, `With ${m.images} pictures`)}</T> : null}</View>
      <Row style={{ gap: 8 }}><Glyph icon="sparkles" size={26} tone="main" /><T size={13} w={700}>{q.data?.agent || t('وكيلي', 'Wakeel')}</T>{m.mode ? <T size={12} dim>{m.mode === 'teacher' ? t('مدرس', 'Teacher') : t('مساعد', 'Assistant')}</T> : null}</Row>
      <Asks steps={m.steps} onDone={fresh} />
      {ended.includes(m.status) ? <>
        {done.length ? <Row style={{ gap: 6 }}><Icon name="checkmark-circle-outline" size={15} color={c.dim} /><T size={12} dim lines={2} style={{ flex: 1 }}>{done.join('، ')}</T></Row> : null}
        {m.result && m.status !== 'cancelled' ? <Rich text={m.result} /> : m === newest ? <Trouble task={m.id} error={m.error} stopped={m.status === 'cancelled'} /> : m.status === 'cancelled' ? <T dim>{t('وقّفت الرد ده.', 'You stopped this answer.')}</T> : <Note bad text={m.error ?? t('الرد ما اكتملش', 'No answer came')} />}
        {m.files.filter(f => /\.(png|jpe?g|webp)$/i.test(f.name)).map(f => <Picture key={`p${f.id}`} id={f.id} name={f.name} />)}
        {m.files.map(f => <FileCard key={f.id} id={f.id} name={f.name} />)}
        {m.quiz ? <Button icon="checkbox" title={m.steps.some(s => s.name === 'make_quiz' && /مستوى|level/i.test(m.prompt)) && !q.data?.course ? t('ابدأ اختبار المستوى', 'Start the level test') : t('اختبر نفسك في الدرس', 'Take the lesson quiz')} onPress={() => router.push(`/quiz/${m.quiz}`)} /> : m.steps.some(s => s.name === 'make_cards' && s.status === 'done') ? <Button icon="albums" title={t('افتح الكروت', 'Open the cards')} onPress={() => router.push('/cards')} /> : m.steps.some(s => s.name === 'set_lessons' && s.status === 'done') ? <Button icon="school" title={t('افتح الكورس', 'Open the course')} onPress={() => router.push(`/course/${id}`)} /> : null}
        {m.result ? <NotesLine notes={m.notes} /> : null}
        {m === newest && m.result ? <Acts><Act icon={copied === m.id ? 'checkmark' : 'copy-outline'} title={copied === m.id ? t('اتنسخ', 'Copied') : t('انسخ', 'Copy')} onPress={() => { copyText(m.result!).then(() => setCopied(m.id), () => {}) }} /><Speak text={m.result} /><Act icon="share-social-outline" title={t('مشاركة', 'Share')} onPress={() => { Share.share({ message: m.result! }).catch(() => {}) }} />
          {m.status === 'done' && !call ? <><SaveAs title={m === list[0] && q.data?.title ? q.data.title : m.prompt} text={m.result} /><EditPart key={`e${m.id}`} task={m.id} text={m.result} onDone={fresh} /><Wrong task={m.id} onDone={fresh} /></> : null}</Acts> : null}
        {m === newest && m.result && m.status === 'done' && !call && !q.data?.course ? <Acts>{nextSteps({ result: m.result, files: m.files.map(f => f.name), used: m.steps.filter(s => s.status === 'done').map(s => s.name) }).map(s => <Act key={s.label} icon="arrow-redo-outline" title={s.label} disabled={busy} onPress={() => (s.fill ? setText(s.say) : act(async () => { await api('POST', `/chats/${id}`, { id: uuidv7(), typed: true, ...how, text: s.say }); await fresh() }))} />)}</Acts> : null}
      </> : m.status === 'waiting_approval' ? null : <Saying chat={id} id={m.id} onEnd={fresh}><Waiting status={m.status} /><Row><ActivityIndicator color={c.accent} /><T size={14} dim style={{ flex: 1 }}>{m.status === 'scheduled' ? t('في الدور', 'In line') : m.status.startsWith('waiting') ? t('محفوظ، وهيكمل لوحده', 'Saved, and goes on by itself') : step && step.status !== 'done' ? step.title : step ? t(`خلّص: ${step.title}، وبيكمّل`, `Finished: ${step.title}, continuing`) : t('بيفكر', 'Thinking')}</T></Row></Saying>}
    </View> })}
    {q.data && list.length && !live && !call ? <Room kind="chat" id={id} now={q.data.space} /> : null}
  </Screen>
}
