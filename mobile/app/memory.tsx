import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Act, Acts, Button, Card, Chips, Empty, Field, Glyph, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t, when } from '../lib/i18n'
import { ChangeLine, type Change } from '../components/notes'

type Rule = { id: string; text: string; keys: string; said: string | null; times: number }
/** What it worked out from the person's own replies and corrections. */
function Learned() {
  const q = useApi<{ on: boolean; edits: number; rules: Rule[] }>('/rules'), client = useQueryClient(), [told, setTold] = useState(''), [edit, setEdit] = useState<Rule | null>(null), [sure, setSure] = useState(false), [one, setOne] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), d = q.data
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy(false) }
  if (!d) return q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={1} />
  return <>
    <Row><T w={700} style={{ flex: 1 }}>{t('اتعلمه منك', 'Learned from you')}</T></Row>
    <T dim size={14}>{t('بيتعلم من كلامك في المحادثات، وتصحيحاتك، وتعديلاتك على النتايج والفيديوهات. مش من المواقع ولا الملفات. وبيستخدم اللي اتعلمه في الطلبات المناسبة، وبيكتب لك تحت الرد إنه استخدمه. كله محفوظ على جهازك، ومش بيغير الصلاحيات ولا الموافقات.', 'It learns from what you say in chats, your corrections, and your changes to results and videos. Never from sites or files. It uses them where they fit and says so under the reply. All of it stays on your device and never changes permissions.')}</T>
    <Chips value={d.on ? 1 : 0} onChange={v => act(() => api('POST', '/learn', { on: !!v }))} items={[{ v: 1, label: t('التعلم شغال', 'Learning is on') }, { v: 0, label: t('التعلم مقفول', 'Learning is off') }]} />
    {d.on ? <Acts><Act icon="chatbubbles-outline" busy={busy} disabled={busy} title={t('اتعلم من محادثاتنا القديمة', 'Learn from our earlier chats')} onPress={() => act(async () => { setTold(''); const { learned } = await api<{ learned: number }>('POST', '/learn/past'); await client.invalidateQueries({ queryKey: ['/memories'] }); setTold(learned ? t(`اتعلم ${learned} حاجة جديدة`, `Learned ${learned} new things`) : t('مفيش جديد في الكلام القديم', 'Nothing new in earlier chats')) })} /></Acts> : null}
    {told ? <T size={14} w={500}>{told}</T> : null}
    {d.edits ? <T size={13} dim>{t(`متابع ${d.edits} من تعديلاتك. لو اتكرر نفس الذوق هيتعلمه.`, `Watching ${d.edits} of your changes. A taste that repeats is learned.`)}</T> : null}
    {error ? <Note bad text={error} /> : null}
    {d.rules.map(r => edit?.id === r.id ? <Card key={r.id} style={{ gap: 12 }}><Field multiline autoFocus label={t('اللي اتعلمه', 'What it learned')} value={edit.text} maxLength={300} onChangeText={text => setEdit({ ...edit, text })} />
      <Row><Button style={{ flex: 1 }} busy={busy} disabled={busy || edit.text.trim().length < 4} title={t('احفظ التعديل', 'Save the change')} onPress={() => act(async () => { await api('POST', '/rules', { id: r.id, text: edit.text.trim(), keys: r.keys }); setEdit(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row></Card>
      : <Card key={r.id}><Row style={{ alignItems: 'flex-start' }}><Glyph icon="school" size={36} /><View style={{ flex: 1 }}><T>{r.text}</T>{r.said ? <T size={13} dim lines={2}>{t('من كلامك', 'You said')}: "{r.said}"</T> : null}{r.times ? <T size={12} dim>{t(`راعاها في ${r.times} رد`, `Kept in mind for ${r.times} replies`)}</T> : null}</View></Row>
        <Acts><Act icon="create-outline" title={t('عدّل', 'Change')} disabled={busy} onPress={() => setEdit(r)} /><Act icon="trash-outline" title={one === r.id ? t('متأكد؟ امسحه', 'Sure? Erase') : t('امسحه', 'Erase')} disabled={busy} onPress={() => (one === r.id ? act(() => api('DELETE', `/rules/${r.id}`)) : setOne(r.id))} /></Acts></Card>)}
    {d.rules.length > 1 ? <Button kind="bad" icon="trash" disabled={busy} title={sure ? t('متأكد؟ دوس تاني يمسح اللي اتعلمه', 'Sure? Tap again to erase what it learned') : t('امسح كل اللي اتعلمه', 'Erase all it learned')} onPress={() => (sure ? act(async () => { await api('DELETE', '/rules'); setSure(false) }) : setSure(true))} /> : null}
    {d.rules.length ? null : <T size={14} dim>{d.on ? t('لسه ما اتعلمش حاجة. صححه أو قوله بتحب الشغل إزاي وهيفتكر.', 'Nothing learned yet. Correct it or say how you like the work, and it will remember.') : t('مقفول: مش هيتعلم حاجة جديدة، ومش هيستخدم اللي فات.', 'Off: nothing new is learned and the old is not used.')}</T>}
  </>
}
/** The same note changed on two devices: both are here until one is chosen. */
function Clashes() {
  const q = useApi<{ id: string; kind: string; here: string; other: string; at: number }[]>('/clashes'), client = useQueryClient(), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const pick = async (id: string, other: boolean) => { setBusy(id); setError(''); try { await api('POST', `/clashes/${id}`, { other }); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  if (!q.data?.length) return null
  return <><T w={700}>{t('نسختين من نفس الملاحظة', 'Two versions of one note')}</T><T dim size={14}>{t('اتعدلت على جهازين قبل المزامنة. الاتنين محفوظين لحد ما تختار.', 'Changed on two devices before they synced. Both are kept until you choose.')}</T>{error ? <Note bad text={error} /> : null}
    {q.data.map(x => <Card key={x.id} style={{ gap: 12 }}><Row><Glyph icon="git-compare" size={36} tone="warn" /><T w={700} style={{ flex: 1 }}>{x.kind === 'event' ? t('موعد', 'Appointment') : x.kind === 'rule' ? t('طريقة شغل', 'Way of working') : t('معلومة عنك', 'About you')}</T></Row>
      <View><T size={13} dim>{t('الأحدث (المستخدمة دلوقتي)', 'Newer (used now)')}</T><T>{x.here}</T></View><View><T size={13} dim>{t('التانية', 'The other')} · {when(x.at)}</T><T>{x.other}</T></View>
      <Acts><Act icon="checkmark" title={t('خلي الأحدث', 'Keep the newer')} disabled={!!busy} onPress={() => pick(x.id, false)} /><Act icon="swap-horizontal" title={t('خلي التانية', 'Use the other')} busy={busy === x.id} disabled={!!busy} onPress={() => pick(x.id, true)} /></Acts></Card>)}</>
}
/** What it changed in its memory by itself, newest first. */
function Log() {
  const q = useApi<Change[]>('/memory-log'), [all, setAll] = useState(false), l = q.data ?? []
  if (!l.length) return null
  return <><T w={700}>{t('آخر التعديلات في الذاكرة', 'Latest changes')}</T>{l.slice(0, all ? undefined : 5).map(m => <View key={m.id} style={{ gap: 4 }}><ChangeLine change={m} /><Row><T size={12} dim style={{ flex: 1 }}>{when(m.at)}</T>{m.chat || m.task ? <Act icon="chatbubble-outline" title={t('الرسالة', 'The message')} onPress={() => router.push(m.chat ? `/chat/${m.chat}` : `/task/${m.task}`)} /> : null}</Row></View>)}
    {l.length > 5 && !all ? <Button kind="soft" title={t(`كل التعديلات (${l.length})`, `All changes (${l.length})`)} onPress={() => setAll(true)} /> : null}</>
}
/** Everything the agents know about the person, which they can add to, correct and erase. */
export default function Memory() {
  const q = useApi<{ id: string; text: string; said: string }[]>('/memories'), [edit, setEdit] = useState<{ id: string; text: string } | null>(null), [sure, setSure] = useState(false), [one, setOne] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = () => act('save', async () => { await api('POST', '/memories', { id: edit!.id, text: edit!.text.trim() }); setEdit(null) })
  return <Screen back title={t('ذاكرتك', 'What it remembers')} onRefresh={() => q.refetch()} footer={edit ? <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || edit.text.trim().length < 2} title={t('احفظ', 'Save')} onPress={save} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row> : <Button icon="add" title={t('ضيف معلومة', 'Add something')} onPress={() => setEdit({ id: uuidv7(), text: '' })} />}>
    <T dim>{t('كل وكلائك بيشوفوا المعلومات دي في أي محادثة. اللي تمسحه من هنا بيتنسى فوراً.', 'All your agents see this in every chat. What you erase here is forgotten at once.')}</T>
    {error ? <Note bad text={error} /> : null}
    {edit ? <Field multiline autoFocus label={t('المعلومة', 'What to remember')} placeholder={t('مثال: بحب الردود قصيرة، وشغلي محاسب', 'Example: I like short answers and I work as an accountant')} value={edit.text} maxLength={500} onChangeText={text => setEdit({ ...edit, text })} /> : null}
    <Clashes />
    <Log />
    <Learned />
    <T w={700}>{t('معلومات عنك', 'About you')}</T>
    {q.isLoading ? <Skeleton /> : q.data?.length ? <>{q.data.map(m => <Card key={m.id}><Row style={{ alignItems: 'flex-start' }}><Glyph icon="person" size={36} /><View style={{ flex: 1 }}><T>{m.text}</T>{m.said ? <T size={13} dim lines={2}>{t('من كلامك', 'You said')}: "{m.said}"</T> : null}</View></Row>
      <Acts><Act icon="create-outline" title={t('تعديل', 'Edit')} disabled={!!busy} onPress={() => setEdit(m)} /><Act icon="trash-outline" busy={busy === m.id} disabled={!!busy} title={one === m.id ? t('متأكد؟ انسى', 'Sure? Forget') : t('انسى', 'Forget')} onPress={() => (one === m.id ? act(m.id, () => api('DELETE', `/memories/${m.id}`)) : setOne(m.id))} /></Acts></Card>)}
      <Button kind="bad" icon="trash" busy={busy === 'all'} disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني يمسح الكل', 'Sure? Tap again to erase everything') : t('انسى كل حاجة', 'Forget everything')} onPress={() => (sure ? act('all', async () => { await api('DELETE', '/memories'); setSure(false) }) : setSure(true))} /></>
      : edit ? null : <Empty icon="bookmark-outline" title={t('لسه مش فاكر حاجة', 'Nothing yet')} text={t('قول للوكيل "افتكر إني..." أو ضيف من هنا.', 'Tell the agent "remember that I..." or add it here.')} />}
  </Screen>
}
