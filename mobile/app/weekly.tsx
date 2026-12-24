import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { money } from '../components/bill'
import { TimeField } from '../components/time'
import { Button, Card, Chips, More, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api } from '../lib/api'
import { clock, dayName, t } from '../lib/i18n'

type Week = { from: number; to: number; done: number; before: number; failed: number; files: number; top: string[]; used: { calls: number; tokens: number }; spent: { category: string; currency: string; total: number }[]; total: Record<string, number>; last: Record<string, number>; income: Record<string, number>; late: { id: string }[]; owed: Record<string, number>; posts: number; next: { title: string; at: number }[]; day: number | null; time: string }
const sums = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => money(v, k)).join('\n') || '0'
/** What the week held: work done, money out and in, and what comes next. Counted on the device, with no model. */
export default function Weekly() {
  const c = useColors(), client = useQueryClient(), [back, setBack] = useState(0), q = useQuery({ queryKey: ['/weekly', back], queryFn: () => api<Week>('POST', '/weekly', { back }), refetchInterval: 30_000 }), w = q.data, [hour, setHour] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const set = async (day: number | null, time: string) => { setBusy(true); setError(''); try { const hm = clock(time); if (!hm) throw new Error(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30')); await api('POST', '/weekly/when', { day, time: hm.map(n => String(n).padStart(2, '0')).join(':') }); await client.invalidateQueries({ queryKey: ['/weekly'] }) } catch (e) { setError((e as Error).message) } setBusy(false) }
  const box = (label: string, value: string, note = '') => <View style={{ flexGrow: 1, flexBasis: '45%' }}><Card style={{ padding: 14, gap: 2, flexGrow: 1 }}><T size={13} dim>{label}</T><T size={20} w={700}>{value}</T>{note ? <T size={12} dim>{note}</T> : null}</Card></View>
  const d = (n: number) => { const x = new Date(n); return `${x.getDate()}/${x.getMonth() + 1}` }, coin = w ? Object.keys(w.total)[0] : undefined, spent = w?.spent.filter(s => s.currency === coin) ?? [], top = Math.max(1, ...spent.map(s => s.total)), was = w && coin ? w.last[coin] : 0, more = w && coin && was ? Math.round((w.total[coin] / was - 1) * 100) : 0
  return <Screen back title={t('تقرير الأسبوع', 'Weekly report')} onRefresh={() => q.refetch()}>
    <Row style={{ justifyContent: 'space-between' }}><Button kind="soft" disabled={back >= 52} title={t('اللي قبله', 'Previous')} onPress={() => setBack(back + 1)} /><T w={700}>{w ? `${d(w.from)} - ${d(w.to)}` : ''}</T><Button kind="soft" disabled={!back} title={t('اللي بعده', 'Next')} onPress={() => setBack(back - 1)} /></Row>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    {!w ? q.error ? null : <Skeleton rows={3} /> : <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {box(t('مهام خلصت', 'Tasks finished'), String(w.done), w.before ? t(`الأسبوع اللي قبله ${w.before}`, `${w.before} the week before`) : w.failed ? t(`${w.failed} ما كملتش`, `${w.failed} not finished`) : '')}
        {box(t('المصاريف', 'Spending'), sums(w.total), more ? t(`${more > 0 ? 'أكتر' : 'أقل'} ${Math.abs(more)}% من اللي قبله`, `${Math.abs(more)}% ${more > 0 ? 'more' : 'less'} than before`) : '')}
        {box(t('دخل من الفواتير', 'Invoice income'), sums(w.income))}
        {box(t('ليك عند العملاء دلوقتي', 'Owed by clients now'), sums(w.owed), w.late.length ? t(`${w.late.length} متأخرة`, `${w.late.length} late`) : '')}
        {box(t('منشورات اتنشرت', 'Posts published'), String(w.posts))}{box(t('ملفات اتعملت', 'Files made'), String(w.files))}</View>
      {spent.length ? <Card style={{ gap: 10 }}><T w={700}>{t('المصاريف راحت فين', 'Where the money went')}</T>{spent.slice(0, 8).map(s => <View key={s.category} style={{ gap: 4 }}><Row><T size={14} style={{ flex: 1 }}>{s.category}</T><T size={14} dim>{money(s.total, s.currency)}</T></Row><View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c.accent, width: `${(s.total / top) * 100}%` }} /></View></View>)}</Card> : null}
      {w.top.length ? <Card><T w={700}>{t('أهم اللي اتعمل', 'Main work')}</T>{w.top.map((x, i) => <T key={i} size={14} lines={2}>• {x}</T>)}</Card> : null}
      {w.next.length && !back ? <Card><T w={700}>{t('الأسبوع الجاي', 'Next week')}</T>{w.next.map((x, i) => <Row key={i}><T size={14} style={{ flex: 1 }}>{x.title}</T><T size={13} dim>{dayName(new Date(x.at).getDay())}</T></Row>)}</Card> : null}
      <Row><Button style={{ flex: 1 }} kind="soft" icon="receipt-outline" title={t('الفواتير', 'Invoices')} onPress={() => router.push('/bills')} /><Button style={{ flex: 1 }} kind="soft" icon="wallet-outline" title={t('المصاريف', 'Spending')} onPress={() => router.push('/expenses')} /></Row>
      <More title={w.day === null ? t('التقرير مش بيوصلك لوحده', 'The report is off') : t(`بيوصلك كل ${dayName(w.day)} الساعة ${w.time}`, `Comes every ${dayName(w.day)} at ${w.time}`)}>
        <Chips value={w.day ?? -1} onChange={v => { if (!busy) void set(v < 0 ? null : v, hour || w.time) }} items={[...[6, 0, 1, 2, 3, 4, 5].map(v => ({ v, label: dayName(v) })), { v: -1, label: t('وقّفه', 'Off') }]} />
        {w.day === null ? null : <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><TimeField label={t('الساعة', 'Time')} value={hour || w.time} onChange={setHour} /></View><Button kind="soft" busy={busy} disabled={busy || !hour} title={t('احفظ', 'Save')} onPress={() => set(w.day, hour)} /></Row>}</More>
      <T size={13} dim>{t(`استخدمت ${w.used.calls} طلب من مفاتيحك. الأرقام محسوبة على جهازك من غير نموذج.`, `You used ${w.used.calls} requests of your keys. The numbers are counted on your device, with no model.`)}</T></>}
  </Screen>
}
