import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Platform } from 'react-native'
import { BillCard, BillForm, type Bill } from '../../components/bill'
import { inDays, timeOf, When } from '../../components/day'
import { asFile, Kinds, type Kind } from '../../components/saveas'
import { Badge, Button, Card, Chips, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { startChat } from '../../lib/ask'
import { t, when } from '../../lib/i18n'
import { unlock } from '../../lib/lock'
import { openFile, pickAndUpload } from '../../lib/transfer'

type Space = { id: string; title: string; about: string; person: string; phone: string; email: string; locked: number; bills: Bill[]; events: { id: string; title: string; note: string; at: number }[]; chats: { id: string; title: string; updated_at: number }[]; tasks: { id: string; title: string; status: string }[]; projects: { id: string; title: string; closed: number; auto: number }[]; files: { id: string; name: string; created_at: number }[] }
export default function SpaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), q = useApi<Space>(`/spaces/${id}`, 5000), d = q.data
  const [text, setText] = useState(''), [goal, setGoal] = useState(0), [kind, setKind] = useState<Kind>(''), [edit, setEdit] = useState<{ title: string; about: string; person: string; phone: string; email: string } | null>(null), [bill, setBill] = useState<{ old?: Bill } | null>(null), [follow, setFollow] = useState<{ id: string; at: ReturnType<typeof inDays>; note: string } | null>(null), [password, setPassword] = useState(''), rooms = useApi<{ id: string; title: string; locked: number }[]>('/spaces'), room = rooms.data?.find(r => r.id === id), [sure, setSure] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const run = (k: string, fn: () => Promise<unknown>) => act(k, fn)()
  /** The phone asks for the fingerprint; a computer has none for this app, so the account's password opens it. */
  const door = (to: 'open' | 'lock' | 'unlock') => act(to, async () => { if (!await unlock()) return; await api('POST', `/spaces/${id}/${to}`, password ? { password } : {}); setPassword('') })
  const key = Platform.OS === 'web' ? <Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور حسابك', 'Your account password')} value={password} onChangeText={setPassword} maxLength={200} /> : null
  if (q.error && room?.locked) return <Screen back title={room.title}><Card style={{ gap: 12, alignItems: 'stretch' }}><Row><Icon name="lock-closed" color={c.accent} size={26} /><T w={700} style={{ flex: 1 }}>{t('المساحة دي مقفولة', 'This space is locked')}</T></Row>{key}{error ? <Note bad text={error} /> : null}
    <Button icon={key ? 'lock-open-outline' : 'finger-print'} busy={busy === 'open'} disabled={!!busy || !!key && !password} title={key ? t('افتحها', 'Open it') : t('افتحها ببصمتك', 'Open with your fingerprint')} onPress={door('open')} /></Card></Screen>
  if (!d) return <Screen back title={t('المساحة', 'Space')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const start = act('go', async () => {
    if (!goal) await startChat(`${text.trim()}${asFile(kind)}`, text.trim().split('\n')[0], { space: id, typed: true })
    else { const p = uuidv7(); await api('POST', '/projects', { id: p, goal: text.trim(), auto: true, space: id }); router.push(`/project/${p}`) }
    setText('')
  })
  const line = (icon: IconName, key: string, title: string, end: React.ReactNode, onPress: () => unknown) => <Card key={key} label={title} onPress={onPress} style={{ paddingVertical: 12 }}><Row><Icon name={icon} color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{title}</T>{end}</Row></Card>
  return <Screen back title={d.title} onRefresh={() => q.refetch()}>
    {edit ? <Card style={{ gap: 12 }}><Field label={t('الاسم', 'Name')} value={edit.title} onChangeText={title => setEdit({ ...edit, title })} maxLength={100} /><Field multiline label={t('التفاصيل اللي الوكيل يعرفها', 'What the agent should know')} value={edit.about} onChangeText={about => setEdit({ ...edit, about })} maxLength={3000} />
      <Field label={t('الشخص المسؤول', 'Contact person')} value={edit.person} onChangeText={person => setEdit({ ...edit, person })} maxLength={100} /><Field ltr label={t('الموبايل', 'Phone')} keyboardType="phone-pad" value={edit.phone} onChangeText={phone => setEdit({ ...edit, phone })} maxLength={40} /><Field ltr label={t('الإيميل', 'Email')} keyboardType="email-address" autoCapitalize="none" value={edit.email} onChangeText={email => setEdit({ ...edit, email })} maxLength={200} />
      <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || !edit.title.trim()} title={t('احفظ', 'Save')} onPress={act('save', async () => { await api('POST', '/spaces', { id, title: edit.title.trim(), about: edit.about.trim(), person: edit.person.trim(), phone: edit.phone.trim(), email: edit.email.trim() }); setEdit(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row></Card>
      : <Card label={t('عدّل التفاصيل', 'Edit the details')} onPress={() => setEdit({ title: d.title, about: d.about, person: d.person, phone: d.phone, email: d.email })}><Row style={{ alignItems: 'flex-start' }}><Icon name="information-circle-outline" color={c.accent} /><T dim={!d.about} style={{ flex: 1 }}>{d.about || t('ضيف تفاصيل العميل علشان الوكيل يشتغل بيها', 'Add details for the agent to work with')}</T><Icon name="create-outline" size={18} color={c.dim} /></Row></Card>}
    {!edit && (d.person || d.phone || d.email) ? <Card><Row style={{ flexWrap: 'wrap' }}><Icon name="person-circle-outline" color={c.accent} /><T style={{ flex: 1 }}>{[d.person, d.phone, d.email].filter(Boolean).join(' · ')}</T></Row>
      {d.phone || d.email ? <Row>{d.phone ? <Button style={{ flex: 1 }} kind="soft" icon="call-outline" title={t('اتصل', 'Call')} onPress={() => { Linking.openURL(`tel:${d.phone.replace(/[^\d+]/g, '')}`).catch(() => {}) }} /> : null}{d.email ? <Button style={{ flex: 1 }} kind="soft" icon="mail-outline" title={t('إيميل', 'Email')} onPress={() => { Linking.openURL(`mailto:${encodeURIComponent(d.email)}`).catch(() => {}) }} /> : null}</Row> : null}</Card> : null}
    <Card style={{ gap: 12 }}><Field multiline label={t('عايز إيه للمساحة دي؟', 'What do you need for this space?')} placeholder={t('اعمل عرض سعر للشهر الجاي بنفس شروط الملف اللي فات', 'Write next month\u2019s quote on the terms of the last file')} value={text} onChangeText={setText} maxLength={6000} />
      <Chips value={goal} onChange={setGoal} items={[{ v: 0, label: t('طلب', 'A request') }, { v: 1, label: t('هدف ينفذه لحد الآخر', 'A goal, to its end') }]} />
      {goal ? null : <Kinds value={kind} onChange={setKind} />}
      {error ? <Note bad text={error} /> : null}
      <Row><Button style={{ flex: 1 }} icon="arrow-up" busy={busy === 'go'} disabled={!!busy || text.trim().length < (goal ? 5 : 2)} title={t('ابدأ الشغل', 'Start')} onPress={start} /><Button kind="soft" icon="attach" busy={busy === 'file'} disabled={!!busy} title={t('ضيف ملف', 'Add a file')} onPress={act('file', () => pickAndUpload(id))} /></Row></Card>
    {bill ? <BillForm key={bill.old?.id ?? 'new'} old={bill.old} space={id} busy={busy} act={run} onDone={() => setBill(null)} /> : null}
    {follow ? <Card style={{ gap: 12 }}><When hour label={t('أفكرك تتابع إمتى؟', 'When should I remind you?')} value={follow.at} onChange={at => setFollow({ ...follow, at })} days={[1, 2, 3, 7, 14]} /><Field label={t('عن إيه؟ (اختياري)', 'About what? (optional)')} value={follow.note} onChangeText={note => setFollow({ ...follow, note })} maxLength={2000} />
      <Row><Button style={{ flex: 1 }} busy={busy === 'follow'} disabled={!!busy} title={t('فكرني', 'Remind me')} onPress={act('follow', async () => { await api('POST', `/spaces/${id}/follow`, { id: follow.id, at: timeOf(follow.at), note: follow.note.trim() }); setFollow(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setFollow(null)} /></Row></Card> : null}
    {bill || follow ? null : <Row><Button style={{ flex: 1 }} kind="soft" icon="receipt-outline" title={t('فاتورة أو عرض', 'Invoice or quote')} onPress={() => { setError(''); setBill({}) }} /><Button style={{ flex: 1 }} kind="soft" icon="alarm-outline" title={t('فكرني أتابع', 'Follow-up')} onPress={() => { setError(''); setFollow({ id: uuidv7(), at: inDays(3, '11:00'), note: '' }) }} /></Row>}
    {d.events.length ? <><T w={700}>{t('المتابعات', 'Follow-ups')}</T>{d.events.map(e => line('alarm-outline', e.id, e.note || e.title, <T size={12} dim>{when(e.at)}</T>, () => router.push('/events')))}</> : null}
    {d.bills.length && !bill ? <><T w={700}>{t('الفواتير والعروض', 'Invoices and quotes')}</T>{d.bills.map(b => <BillCard plain key={b.id} b={b} act={run} busy={busy} onEdit={() => setBill({ old: b })} />)}</> : null}
    {d.files.length ? <><T w={700}>{t('الملفات', 'Files')}</T>{d.files.map(f => line('document-text-outline', f.id, f.name, <Icon name="open-outline" size={18} color={c.dim} />, act(f.id, () => openFile(f.id))))}</> : null}
    {d.chats.length ? <><T w={700}>{t('المحادثات', 'Chats')}</T>{d.chats.map(x => line('chatbubble-outline', x.id, x.title, <T size={12} dim>{when(x.updated_at)}</T>, () => router.push(`/chat/${x.id}`)))}</> : null}
    {d.projects.length ? <><T w={700}>{t('الأهداف', 'Goals')}</T>{d.projects.map(x => line('rocket-outline', x.id, x.title, <T size={12} dim>{x.closed ? t('خلص', 'Finished') : x.auto ? t('شغال', 'Working') : ''}</T>, () => router.push(`/project/${x.id}`)))}</> : null}
    {d.tasks.length ? <><T w={700}>{t('المهام', 'Tasks')}</T>{d.tasks.map(x => line('flash-outline', x.id, x.title, <Badge status={x.status} />, () => router.push(`/task/${x.id}`)))}</> : null}
    <More title={d.locked ? t('المساحة مقفولة ببصمة أو كلمة مرور', 'This space has a lock') : t('اقفل المساحة دي', 'Lock this space')}><T size={14} dim>{t('محادثاتها وملفاتها وفواتيرها بتختفي من التطبيق لحد ما تفتحها، وبتقفل لوحدها بعد 10 دقايق من غير استخدام. الوكيل نفسه لسه يقدر يستخدمها لما تطلب منه.', 'Its chats, files and invoices are hidden across the app until you open it, and it locks again after 10 minutes without use. The agent can still use them when you ask it to.')}</T>
      {d.locked ? <><Button icon="lock-closed" busy={busy === 'shut'} disabled={!!busy} title={t('اقفلها دلوقتي', 'Lock it now')} onPress={act('shut', async () => { await api('POST', `/spaces/${id}/shut`, {}); router.back() })} />{key}<Button kind="soft" busy={busy === 'unlock'} disabled={!!busy || !!key && !password} title={t('شيل القفل', 'Remove the lock')} onPress={door('unlock')} /></>
        : <Button icon={key ? 'lock-closed' : 'finger-print'} busy={busy === 'lock'} disabled={!!busy} title={key ? t('اقفلها بكلمة مرور الحساب', 'Lock it with the account password') : t('اقفلها ببصمتي', 'Lock it with my fingerprint')} onPress={door('lock')} />}</More>
    <More title={t('مسح المساحة', 'Delete the space')}><T size={14} dim>{t('المحادثات والملفات والمهام بتفضل في التطبيق. المساحة وتفاصيلها بس اللي بتتمسح.', 'Chats, files and tasks stay in the app. Only the space and its details go.')}</T><Button kind="bad" icon="trash-outline" disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني', 'Sure? Tap again') : t('امسح المساحة', 'Delete the space')} onPress={() => (sure ? act('del', async () => { await api('DELETE', `/spaces/${id}`); router.back() })() : setSure(true))} /></More>
  </Screen>
}
