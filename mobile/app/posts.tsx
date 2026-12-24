import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { inDays, momentOf, timeOf, When, type Moment } from '../components/day'
import { Button, Card, Chips, Empty, Field, Icon, Note, Press, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { dayName, t, when } from '../lib/i18n'
import { copyText } from '../lib/transfer'

type Post = { id: string; title: string; body: string; place: string; at: number; done: number }
const places = () => [['فيسبوك', 'Facebook'], ['إنستجرام', 'Instagram'], ['تيك توك', 'TikTok'], ['يوتيوب', 'YouTube'], ['لينكدإن', 'LinkedIn'], ['X', 'X'], ['واتساب', 'WhatsApp'], ['موقع', 'Website']].map(([v, en]) => ({ v, label: t(v, en) }))
const start = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add)
/** What will be published and when. It reminds; the person publishes. */
export default function Posts() {
  const c = useColors(), client = useQueryClient(), q = useApi<Post[]>('/posts', 30_000), all = q.data ?? [], [week, setWeek] = useState(0), [day, setDay] = useState<number | null>(null), [form, setForm] = useState<{ id: string; title: string; body: string; place: string; at: Moment } | null>(null), [open, setOpen] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries({ queryKey: ['/posts'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  // Weeks begin on Saturday.
  const today = new Date(), first = start(today, -((today.getDay() + 1) % 7) + week * 7), days = Array.from({ length: 7 }, (_, i) => start(first, i)), on = (d: Date) => all.filter(p => p.at >= +d && p.at < +start(d, 1))
  const shown = day === null ? all.filter(p => p.at >= +first && p.at < +start(first, 7)) : on(new Date(day)), late = all.filter(p => !p.done && p.at < Date.now() && !shown.includes(p))
  const make = () => { setError(''); setForm({ id: uuidv7(), title: '', body: '', place: 'فيسبوك', at: day && day >= +start(today) ? momentOf(day + 19 * 3_600_000) : inDays(1, '19:00') }) }
  const card = (p: Post) => <Card key={p.id} style={{ gap: 10, ...(!p.done && p.at < Date.now() ? { borderColor: c.warn } : {}) }}>
    <Press accessibilityRole="button" accessibilityLabel={p.title} accessibilityState={{ expanded: open === p.id }} onPress={() => setOpen(open === p.id ? '' : p.id)}><Row><Icon name={p.done ? 'checkmark-circle' : 'megaphone-outline'} color={p.done ? c.accent : c.dim} /><View style={{ flex: 1 }}><T w={500}>{p.title}</T><T size={13} dim>{places().find(x => x.v === p.place)?.label} · {when(p.at)}</T></View><Icon name={open === p.id ? 'chevron-up' : 'chevron-down'} color={c.dim} /></Row></Press>
    {open === p.id ? <>{p.body ? <T selectable>{p.body}</T> : null}
      <Row>{p.body ? <Button style={{ flex: 1 }} kind="soft" icon="copy-outline" disabled={!!busy} title={t('انسخ النص', 'Copy the text')} onPress={act(p.id, () => copyText(p.body))} /> : null}<Button style={{ flex: 1 }} kind={p.done ? 'soft' : 'main'} icon={p.done ? 'arrow-undo' : 'checkmark'} disabled={!!busy} title={p.done ? t('لسه ما اتنشرش', 'Not published yet') : t('نشرته', 'Published')} onPress={act(p.id, () => api('PATCH', `/posts/${p.id}`, { done: !p.done }))} /></Row>
      <Row><Button style={{ flex: 1 }} kind="soft" title={t('تعديل', 'Edit')} onPress={() => { setError(''); setForm({ id: p.id, title: p.title, body: p.body, place: p.place, at: momentOf(p.at) }) }} /><Button style={{ flex: 1 }} kind="bad" disabled={!!busy} title={t('حذف', 'Delete')} onPress={act(p.id, () => api('DELETE', `/posts/${p.id}`))} /></Row></> : null}</Card>
  return <Screen back title={t('تقويم المنشورات', 'Posts calendar')} onRefresh={() => q.refetch()} footer={form ? <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || !form.title.trim()} title={t('احفظ المنشور', 'Save the post')} onPress={act('save', async () => { const at = timeOf(form.at); await api('POST', '/posts', { id: form.id, title: form.title.trim(), body: form.body.trim(), place: form.place, at }); setForm(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setForm(null)} /></Row> : <Button icon="add" title={t('منشور جديد', 'New post')} onPress={make} />}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    {form ? <Card style={{ gap: 12 }}><Field label={t('العنوان', 'Title')} placeholder={t('عرض الجمعة', 'Friday offer')} value={form.title} onChangeText={title => setForm({ ...form, title })} maxLength={200} /><Field multiline label={t('نص المنشور', 'Text of the post')} value={form.body} onChangeText={body => setForm({ ...form, body })} maxLength={10_000} />
      <T w={500} size={14}>{t('فين؟', 'Where?')}</T><Chips value={form.place} onChange={place => setForm({ ...form, place })} items={places()} /><When hour label={t('ميعاد النشر', 'When to publish')} value={form.at} onChange={at => setForm({ ...form, at })} days={[0, 1, 2, 3, 4, 5, 6]} /></Card> : <>
      <Row style={{ justifyContent: 'space-between' }}><Button kind="soft" title={t('اللي قبله', 'Previous')} onPress={() => { setWeek(week - 1); setDay(null) }} /><T w={700}>{week === 0 ? t('الأسبوع ده', 'This week') : `${first.getDate()}/${first.getMonth() + 1} - ${days[6].getDate()}/${days[6].getMonth() + 1}`}</T><Button kind="soft" title={t('اللي بعده', 'Next')} onPress={() => { setWeek(week + 1); setDay(null) }} /></Row>
      <Row style={{ gap: 6 }}>{days.map(d => { const n = on(d), me = day === +d, now = +d === +start(today); return <Press key={+d} accessibilityRole="button" accessibilityState={{ selected: me }} accessibilityLabel={t(`${dayName(d.getDay())} ${d.getDate()}، ${n.length} منشور`, `${dayName(d.getDay())} ${d.getDate()}, ${n.length} posts`)} onPress={() => setDay(me ? null : +d)} style={{ flex: 1, minHeight: 72, borderRadius: 14, borderWidth: 1, borderColor: me || now ? c.accent : c.line, backgroundColor: me ? c.soft : c.card, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <T size={11} dim lines={1}>{dayName(d.getDay()).replace(/^ال/, '').slice(0, 5)}</T><T w={700}>{d.getDate()}</T><Row style={{ gap: 3, height: 8 }}>{n.slice(0, 4).map(p => <View key={p.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.done ? c.accent : c.warn }} />)}</Row></Press> })}</Row>
      {late.length ? <><T w={700}>{t('فات ميعادها', 'Past their time')}</T>{late.map(card)}</> : null}
      {q.isLoading ? <Skeleton rows={2} /> : shown.length ? shown.map(card) : <Empty icon="calendar-outline" title={t('مفيش منشورات هنا', 'No posts here')} text={t('ضيف واحد من تحت، أو قول للوكيل: "اعمل خطة 7 بوستات للكافيه وحطها في تقويم المنشورات".', 'Add one below, or tell the agent: "plan 7 posts for the café and put them in the posts calendar".')}><Button kind="soft" icon="megaphone" title={t('وكيل المحتوى يكتب', 'Let the content agent write')} onPress={() => router.push('/content')} /></Empty>}
      <T size={13} dim>{t('في ميعاد كل منشور هيجيلك تنبيه بالنص جاهز للنسخ. النشر بإيدك.', 'At its time you get a reminder with the text ready to copy. You publish it yourself.')}</T></>}
  </Screen>
}
