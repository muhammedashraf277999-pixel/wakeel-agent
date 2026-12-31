import { useQueryClient } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Button, Card, Chips, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { View } from 'react-native'
import { askAlerts } from '../../lib/background'
import { OnTime } from '../../components/ontime'
import { startChat } from '../../lib/ask'
import { DateField, TimeField } from '../../components/time'
import { dateText, isDate } from '../../lib/dates'
import { clock, dayName, t, when } from '../../lib/i18n'

type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'
type Event = { id: string; title: string; note: string; at: number; before: number; repeat: Repeat; done: number }
const repeats = (): Record<Repeat, string> => ({ none: t('مرة واحدة', 'Once'), daily: t('كل يوم', 'Daily'), weekly: t('كل أسبوع', 'Weekly'), monthly: t('كل شهر', 'Monthly') })
const blank = () => ({ id: uuidv7(), title: '', note: '', time: '10:00', day: 0, date: '', before: 30, repeat: 'none' as Repeat })

export default function Events() {
  const c = useColors(), client = useQueryClient(), q = useApi<Event[]>('/events', 30_000), brief = useApi<{ time: string | null; text: string | null }>('/brief', 60_000), dusk = useApi<{ time: string | null; late: unknown[] }>('/evening', 60_000)
  const [f, set] = useState<ReturnType<typeof blank> | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), [morning, setMorning] = useState('08:00'), [night, setNight] = useState('21:00'), [todo, setTodo] = useState(''), [ahead, setAhead] = useState(0), [sure, setSure] = useState('')
  const { refetch } = q; useFocusEffect(useCallback(() => { refetch() }, [refetch])) // one made in a chat or on another device shows at once
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); void client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = () => {
    const hm = clock(f!.time), d = new Date(), date = isDate(f!.date) ? dateText(f!.date).match(/^(\d{4})-(\d\d)-(\d\d)$/) : null
    if (!hm) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
    if (f!.day === 9 && !date) return setError(t('اختار التاريخ', 'Choose the date'))
    if (date && f!.day === 9) d.setFullYear(+date[1], +date[2] - 1, +date[3]); else d.setDate(d.getDate() + f!.day)
    d.setHours(hm[0], hm[1], 0, 0)
    act('save', async () => { await api('POST', '/events', { id: f!.id, title: f!.title.trim(), note: f!.note.trim(), at: +d, before: f!.before, repeat: f!.repeat }); set(null); await askAlerts() })
  }
  const edit = (e: Event) => { const d = new Date(e.at), p = (n: number) => String(n).padStart(2, '0'); set({ id: e.id, title: e.title, note: e.note, time: `${p(d.getHours())}:${p(d.getMinutes())}`, day: 9, date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, before: e.before, repeat: e.repeat }) }
  const open = q.data?.filter(e => !e.done) ?? [], late = open.filter(e => e.at < Date.now()), next = open.filter(e => e.at >= Date.now()), done = q.data?.filter(e => e.done) ?? []
  const row = (e: Event, bad?: boolean) => <Card key={e.id} style={bad ? { borderColor: c.warn } : undefined}><Row><Icon name={bad ? 'alert-circle' : 'calendar'} color={bad ? c.warn : c.accent} /><T w={700} style={{ flex: 1 }}>{e.title}</T></Row>
    <T size={13} dim>{when(e.at)}{e.repeat === 'none' ? '' : ` · ${repeats()[e.repeat]}`}</T>{e.note ? <T size={14} dim>{e.note}</T> : null}
    <Row><Button style={{ flex: 1 }} kind="soft" icon="checkmark" title={t('تم', 'Done')} disabled={!!busy} onPress={() => act(e.id, () => api('PATCH', `/events/${e.id}`, {}))} />
      {bad ? <Button style={{ flex: 1 }} kind="soft" title={t('أجّل ساعة', 'In an hour')} disabled={!!busy} onPress={() => act(e.id, () => api('PATCH', `/events/${e.id}`, { snooze: 60 }))} /> : <Button style={{ flex: 1 }} kind="soft" title={t('تعديل', 'Edit')} onPress={() => edit(e)} />}
      <Button style={{ flex: 1 }} kind="bad" title={sure === e.id ? t('متأكد؟', 'Sure?') : t('حذف', 'Delete')} disabled={!!busy} onPress={() => (sure !== e.id ? setSure(e.id) : act(e.id, () => api('DELETE', `/events/${e.id}`)))} /></Row></Card>
  return <Screen title={t('المواعيد', 'Calendar')} onRefresh={() => q.refetch()} footer={f ? <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy} need={[!f.title.trim() && t('اسم الموعد', 'the event')]} title={t('احفظ الموعد', 'Save')} onPress={save} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => { set(null); setError('') }} /></Row> : <Button icon="add" title={t('موعد جديد', 'New event')} onPress={() => set(blank())} />}>
    {error ? <Note bad text={error} /> : null}
    {f ? <Card style={{ gap: 12 }}>
      <Field label={t('الموعد', 'Event')} placeholder={t('دكتور الأسنان', 'Dentist')} maxLength={200} value={f.title} onChangeText={title => set({ ...f, title })} />
      <Chips value={f.day} onChange={day => set({ ...f, day })} items={[...Array.from({ length: 7 }, (_, i) => ({ v: i, label: i === 0 ? t('النهارده', 'Today') : i === 1 ? t('بكرة', 'Tomorrow') : dayName((new Date().getDay() + i) % 7) })), { v: 9, label: t('تاريخ تاني', 'Other date') }]} />
      {f.day === 9 ? <DateField label={t('التاريخ', 'Date')} value={f.date} onChange={date => set({ ...f, date })} /> : null}
      <TimeField label={t('الساعة', 'Time')} value={f.time} onChange={time => set({ ...f, time })} />
      <T w={500} size={14}>{t('نبّهني قبلها بـ', 'Warn me before')}</T><Chips value={f.before} onChange={before => set({ ...f, before })} items={[{ v: 0, label: t('في وقتها بس', 'Only on time') }, { v: 10, label: t('10 دقايق', '10 min') }, { v: 30, label: t('نص ساعة', '30 min') }, { v: 60, label: t('ساعة', '1 hour') }, { v: 1440, label: t('يوم', '1 day') }]} />
      <T w={500} size={14}>{t('التكرار', 'Repeat')}</T><Chips value={f.repeat} onChange={repeat => set({ ...f, repeat })} items={(Object.keys(repeats()) as Repeat[]).map(v => ({ v, label: repeats()[v] }))} />
      <Field multiline label={t('ملاحظات', 'Notes')} maxLength={2000} value={f.note} onChangeText={note => set({ ...f, note })} /></Card> : null}
    {next.length && !f ? <OnTime /> : null}
    {brief.data?.text ? <Card style={{ backgroundColor: c.soft }}><T selectable>{brief.data.text}</T></Card> : null}
    {f ? null : <Card style={{ gap: 12 }}><T w={700}>{t('رتب يومي', 'Plan my day')}</T>
      <Field multiline label={t('عايز تعمل إيه؟', 'What do you want to get done?')} placeholder={t('مذاكرة ساعتين، جيم، أكلم المحاسب', 'Study two hours, gym, call the accountant')} value={todo} onChangeText={setTodo} maxLength={2000} />
      <Chips value={ahead} onChange={setAhead} items={[{ v: 0, label: t('النهارده', 'Today') }, { v: 1, label: t('بكرة', 'Tomorrow') }]} />
      <Button icon="sparkles" busy={busy === 'plan'} disabled={!!busy || !todo.trim()} title={t('رتبها حوالين مواعيدي', 'Fit them around my events')} onPress={() => act('plan', async () => { const d = new Date(); d.setDate(d.getDate() + ahead); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; await startChat(t(`رتب لي يوم ${day} حوالين مواعيدي واحفظه بتنبيهات. عايز أعمل: ${todo.trim()}`, `Plan ${day} for me around my events and save it with reminders. I want to: ${todo.trim()}`), t(`خطة ${day}`, `Plan for ${day}`)); setTodo('') })} /></Card>}
    {q.isLoading ? <Skeleton rows={3} /> : <>
      {late.length ? <T w={700}>{t('فات معادها', 'Overdue')}</T> : null}{late.map(e => row(e, true))}
      {next.length ? <T w={700}>{t('الجاية', 'Upcoming')}</T> : !late.length && !f ? <Empty icon="calendar-outline" title={t('مفيش مواعيد', 'No events')} text={t('أضف موعد من هنا، أو قول للوكيل: "فكرني بكرة الساعة 5 أكلم أحمد".', 'Add one here, or tell the agent: "remind me tomorrow at 5 to call Ahmed".')} /> : null}{next.map(e => row(e))}
      {done.length ? <><T w={700}>{t('خلصت الأسبوع ده', 'Done this week')}</T>{done.slice(0, 10).map(e => <Row key={e.id}><Icon name="checkmark-circle" color={c.dim} /><T dim style={{ flex: 1 }}>{e.title}</T></Row>)}</> : null}</>}
    <T w={700}>{t('ملخص الصباح', 'Morning brief')}</T>
    <Card style={{ gap: 12 }}><T dim>{t('مواعيدك واللي متأخر واللي عليه مراجعة في رسالة واحدة كل يوم.', 'Your appointments, what is late and what to review, in one message a day.')}</T>
      {brief.data?.time ? <><T>{t('كل يوم الساعة', 'Every day at')} {brief.data.time}</T><Button kind="bad" busy={busy === 'brief'} title={t('وقّفه', 'Turn off')} onPress={() => act('brief', () => api('POST', '/brief', { time: null }))} /></>
        : <Row><View style={{ flex: 1 }}><TimeField label={t('الساعة', 'Time')} value={morning} onChange={setMorning} /></View><Button style={{ flex: 1, marginTop: 28 }} busy={busy === 'brief'} title={t('شغّله', 'Turn on')} onPress={() => { const hm = clock(morning); if (!hm) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30')); act('brief', () => api('POST', '/brief', { time: hm.map(n => String(n).padStart(2, '0')).join(':') })) }} /></Row>}</Card>
    <T w={700}>{t('مراجعة المساء', 'Evening wrap-up')}</T>
    <Card style={{ gap: 12 }}><T dim>{t('اللي خلص واللي متأخر، وتنقل المتأخر أو تقفله كله بموافقة واحدة.', 'What got done and what is late, moved or closed together with one yes.')}</T>
      <Button kind="soft" icon="moon" title={dusk.data?.late.length ? t(`راجع يومك (${dusk.data.late.length} مفتوح)`, `Wrap up the day (${dusk.data.late.length} open)`) : t('راجع يومك', 'Wrap up the day')} onPress={() => router.push('/evening')} />
      {dusk.data?.time ? <><T>{t('تنبيه كل يوم الساعة', 'A reminder every day at')} {dusk.data.time}</T><Button kind="bad" busy={busy === 'dusk'} title={t('وقّف التنبيه', 'Turn off')} onPress={() => act('dusk', () => api('POST', '/evening', { time: null }))} /></>
        : <Row><View style={{ flex: 1 }}><TimeField label={t('الساعة', 'Time')} value={night} onChange={setNight} /></View><Button style={{ flex: 1, marginTop: 28 }} busy={busy === 'dusk'} title={t('شغّله', 'Turn on')} onPress={() => { const hm = clock(night); if (!hm) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30')); act('dusk', () => api('POST', '/evening', { time: hm.map(n => String(n).padStart(2, '0')).join(':') })) }} /></Row>}</Card>
  </Screen>
}
