import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable, View } from 'react-native'
import { TimeField } from '../components/time'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { clock, t } from '../lib/i18n'

type Topic = { id: string; topic: string; sites: string[]; only: boolean }
type Daily = { id: string; status: string; time: string; alert: boolean; topics: Topic[] }
type Found = { site: string; name: string; page: string; title: string }
type Form = Topic & { /** The summary it belongs to, or none for a new one. */ into: string; old: boolean }
const short = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), full = (s: string) => (/^https?:\/\//i.test(s) ? s : `https://${s}`)
const hour = (s: string) => { const at = clock(s); if (!at) throw new Error(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30')); return at.map(n => String(n).padStart(2, '0')).join(':') }

/** The subjects followed every day, each with its own sites and pages, and the time their summary comes. */
export default function News() {
  const c = useColors(), client = useQueryClient(), q = useApi<Daily[]>('/digests', 10_000), list = q.data ?? []
  const blank = (into = list[0]?.id ?? ''): Form => ({ id: uuidv7(), topic: '', sites: [], only: false, into, old: false })
  const [form, setForm] = useState<Form | null>(null), [own, setOwn] = useState(''), [found, setFound] = useState<Found[] | null>(null), [time, setTime] = useState('08:00'), [alert, setAlert] = useState(true), [busy, setBusy] = useState(''), [error, setError] = useState(''), [times, setTimes] = useState<Record<string, string>>({})
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message === 'بيانات غير صالحة' ? t('راجع المواقع: كل سطر رابط واحد زي bbc.com، وبحد أقصى 15.', 'Check the sites: one address per line, such as bbc.com, up to 15.') : (e as Error).message) } setBusy('') }
  const open = (f: Form | null) => { setForm(f); setOwn(''); setFound(null); setError('') }
  const sure = (title: string, go: () => void) => (Platform.OS === 'web' ? go() : Alert.alert(title, '', [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('حذف', 'Delete'), style: 'destructive', onPress: go }]))

  if (q.isLoading) return <Screen back title={t('المتابعة اليومية', 'Daily follow-up')}><Skeleton rows={3} /></Screen>
  const f = form ?? (list.length ? null : blank(''))
  if (f) {
    const set = (v: Partial<Form>) => setForm({ ...f, ...v }), flip = (u: string) => set({ sites: f.sites.includes(u) ? f.sites.filter(x => x !== u) : [...f.sites, u] })
    const save = () => act('save', async () => {
      const body = { topic: f.topic.trim(), sites: [...new Set([...f.sites, ...own.split(/[\n,،\s]+/).filter(Boolean).map(full)])], only: f.only }
      if (f.into) { await api('POST', `/digests/${f.into}/topics`, { id: f.id, ...body }); open(null) } else { await api('POST', '/digests', { id: f.id, ...body, time: hour(time), alert }); open(null); router.push(`/task/${f.id}`) }
    })
    const line = (u: string, name: string, about: string) => { const on = f.sites.includes(u); return <Pressable key={u} accessibilityRole="checkbox" accessibilityLabel={name} accessibilityState={{ checked: on }} onPress={() => flip(u)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name={on ? 'checkbox' : 'square-outline'} color={on ? c.accent : c.dim} /><View style={{ flex: 1 }}><T w={500} lines={1}>{name}</T>{about ? <T size={12} dim lines={1}>{about}</T> : null}</View></Pressable> }
    const offers = (found ?? []).filter(x => !f.sites.includes(x.site) || found!.some(z => z.site === x.site)), kept = f.sites.filter(u => !offers.some(x => x.site === u))
    return <Screen back={list.length ? undefined : true} title={f.old ? t('تعديل الموضوع', 'Change the subject') : t('موضوع جديد', 'New subject')} footer={<Row><Button style={{ flex: 1 }} icon="checkmark" busy={busy === 'save'} disabled={!!busy || f.topic.trim().length < 2} title={f.into ? t('احفظ', 'Save') : t('ابدأ المتابعة', 'Start following')} onPress={save} />{list.length ? <Button kind="soft" title={t('رجوع للقائمة', 'Back to the list')} onPress={() => open(null)} /> : null}</Row>}>
      {list.length ? null : <T dim>{t('اختار مواضيعك ومواقعك، وكل يوم في معادك يوصلك ملخص واحد فيه كل موضوع لوحده، وكل معلومة بمصدرها ورابطها ومن غير تكرار.', 'Choose your subjects and sites. Every day at your time you get one summary with each subject apart, every fact with its source and link, and no repeats.')}</T>}
      <Field label={t('الموضوع', 'Topic')} hint={t('اكتبه بالعربي والإنجليزي بينهم فاصلة علشان أدور في مواقع أكتر.', 'Separate up to 3 wordings with commas to search more sites.')} placeholder={t('أسعار الدهب، gold price', 'gold price, gold market')} value={f.topic} onChangeText={topic => set({ topic })} maxLength={200} />
      <Button kind="soft" icon="search" busy={busy === 'find'} disabled={!!busy || f.topic.trim().length < 2} title={t('هاتلي مواقع عن الموضوع', 'Find sites on this subject')} onPress={() => act('find', async () => setFound(await api<Found[]>('POST', '/digests/find', { topic: f.topic.trim() })))} />
      {offers.length || kept.length ? <Card style={{ gap: 2 }}><T w={700}>{t('علّم على اللي تتابعه', 'Tick what to follow')}</T>{kept.map(u => line(u, short(u), ''))}{offers.map(x => line(x.site, x.name, x.title))}</Card> : found ? <Note text={t('مالقيتش مواقع دلوقتي. جرّب كلمات تانية أو اكتب الروابط بنفسك.', 'No sites found now. Try other words or write the links yourself.')} /> : null}
      <Field multiline ltr label={t('روابط من عندك (اختياري)', 'Your own links (optional)')} hint={t('كل رابط في سطر. رابط الموقع بيتابع أخباره عن موضوعك، ورابط صفحة معينة بيقارنها بآخر مرة ويجيب اللي اتغير فيها.', 'One per line. A site address follows its news on your subject. An exact page is compared with the last visit for what changed.')} placeholder={'youm7.com\nexample.com/prices'} value={own} onChangeText={setOwn} maxLength={6000} />
      <T w={500} size={14}>{t('أدوّر فين؟', 'Where to look?')}</T><Chips value={f.only ? 1 : 0} onChange={v => set({ only: !!v })} items={[{ v: 0, label: t('النت كله ومعاه مواقعي', 'The whole web and my sites') }, { v: 1, label: t('مواقعي بس', 'My sites only') }]} />
      {!f.old && list.length ? <><T w={500} size={14}>{t('يوصلك مع مين؟', 'Which summary?')}</T><Chips value={f.into} onChange={into => set({ into })} items={[...list.map(d => ({ v: d.id, label: t(`ملخص الساعة ${d.time}`, `The ${d.time} summary`) })), { v: '', label: t('ملخص لوحده بميعاد تاني', 'A separate one at another time') }]} /></> : null}
      {f.into ? null : <><TimeField label={t('توصلك الساعة', 'Deliver at')} value={time} onChange={setTime} /><T w={500} size={14}>{t('أنبهك قبل الملخص لو ظهر خبر كبير أو صفحة اتغيرت؟', 'Alert you to a big story or a changed page before the summary?')}</T><Chips value={alert ? 1 : 0} onChange={v => setAlert(!!v)} items={[{ v: 1, label: t('آه', 'Yes') }, { v: 0, label: t('لا', 'No') }]} /></>}
      {error ? <Note bad text={error} /> : null}
      <Note text={t('فيسبوك وإنستجرام وتيك توك وإكس ولينكدإن بيمنعوا القراءة الآلية، فمش بتابعهم. والمواقع اللي باشتراك باخد منها العنوان والملخص المنشور بس.', 'Facebook, Instagram, TikTok, X and LinkedIn forbid automatic reading, so I do not follow them. From sites with a subscription I use only the published headline and summary.')} />
    </Screen>
  }
  return <Screen back title={t('المتابعة اليومية', 'Daily follow-up')} footer={<Button icon="add" title={t('موضوع جديد', 'New subject')} onPress={() => open(blank())} />}>
    {error ? <Note bad text={error} /> : null}
    {list.map(d => <Card key={d.id} style={{ gap: 12 }}>
      <Row><Icon name="newspaper" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t(`ملخص كل يوم الساعة ${d.time}`, `Every day at ${d.time}`)}</T></Row>
      {d.topics.map(x => <Row key={x.id} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}><View style={{ flex: 1 }}><T w={500}>{x.topic}</T><T size={13} dim lines={2}>{[x.only ? '' : t('النت كله', 'The whole web'), ...x.sites.map(short)].filter(Boolean).join('، ')}</T></View>
        <Pressable accessibilityRole="button" accessibilityLabel={t(`عدّل ${x.topic}`, `Change ${x.topic}`)} hitSlop={10} onPress={() => open({ ...x, into: d.id, old: true })} style={{ padding: 8 }}><Icon name="create-outline" color={c.accent} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t(`شيل ${x.topic}`, `Remove ${x.topic}`)} hitSlop={10} onPress={() => sure(t(`تشيل "${x.topic}" من المتابعة؟`, `Stop following "${x.topic}"?`), () => act('del', () => (d.topics.length > 1 ? api('DELETE', `/digests/${d.id}/topics/${x.id}`) : api('PATCH', `/tasks/${d.id}`, { action: 'cancel' }))))} style={{ padding: 8 }}><Icon name="trash-outline" color={c.bad} /></Pressable></Row>)}
      <Row><Button style={{ flex: 1 }} kind="soft" icon="reader" title={t('آخر ملخص', 'Last summary')} onPress={() => router.push(`/task/${d.id}`)} /><Button style={{ flex: 1 }} kind="soft" icon="refresh" busy={busy === `run${d.id}`} disabled={!!busy || d.status !== 'scheduled'} title={d.status === 'scheduled' ? t('هاته دلوقتي', 'Get it now') : t('بيتجهز', 'In progress')} onPress={() => act(`run${d.id}`, async () => { await api('PATCH', `/tasks/${d.id}`, { action: 'run' }); router.push(`/task/${d.id}`) })} /></Row>
      <More title={t('الميعاد والتنبيه', 'Time and alerts')}><TimeField label={t('توصلك الساعة', 'Deliver at')} value={times[d.id] ?? d.time} onChange={v => setTimes(o => ({ ...o, [d.id]: v }))} />
        {times[d.id] && times[d.id] !== d.time ? <Button kind="soft" icon="time" busy={busy === 'time'} title={t('احفظ الميعاد', 'Save the time')} onPress={() => act('time', async () => { await api('PATCH', `/digests/${d.id}`, { time: hour(times[d.id]) }); setTimes({}) })} /> : null}
        <T w={500} size={14}>{t('أنبهك لو ظهر خبر كبير أو صفحة اتغيرت؟', 'Alert you to a big story or a changed page?')}</T><Chips value={d.alert ? 1 : 0} onChange={v => act('alert', () => api('PATCH', `/digests/${d.id}`, { alert: !!v }))} items={[{ v: 1, label: t('آه، بيراجع كل 3 ساعات', 'Yes, checks every 3 hours') }, { v: 0, label: t('لا', 'No') }]} /></More>
    </Card>)}
    <Note text={t('تقدر تغيّر كل ده من الشات كمان: "تابع لي أسعار الدهب وهات مواقعها"، "شيل الكورة"، "خلي الملخص الساعة 7". لو الموبايل مقفول أو من غير نت وقت الميعاد، الملخص بيتعمل أول ما يرجع. وعلى الكمبيوتر لازم الجهاز يكون شغال ومش نايم. كل موضوع بياخد من طلب لـ 6 طلبات من حصتك في اليوم.', 'You can change all of this in the chat too: "follow gold prices and find its sites", "drop football", "send the summary at 7". If the phone is off or has no internet at that time, the summary is made as soon as it is back. A computer must be on and awake. Each subject takes 1 to 6 requests of your daily quota.')} />
  </Screen>
}
