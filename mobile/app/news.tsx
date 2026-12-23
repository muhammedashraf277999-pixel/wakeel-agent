import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { TimeField } from '../components/time'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { clock, cronText, t } from '../lib/i18n'

/** Daily digests: the ones running, and a form for a new one. Each is a repeated task, so its editions stay in it. */
export default function News() {
  const c = useColors(), client = useQueryClient(), list = (useApi<{ id: string; title: string; status: string; cron: string | null; digest: number }[]>('/tasks', 10_000).data ?? []).filter(x => x.digest && x.status !== 'cancelled')
  const [id] = useState(uuidv7), [topic, setTopic] = useState(''), [sites, setSites] = useState(''), [time, setTime] = useState('08:00'), [alert, setAlert] = useState<'yes' | 'no'>('yes'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const start = async () => {
    const at = clock(time)
    if (!at) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
    setBusy(true); setError('')
    try { await api('POST', '/digests', { id, topic: topic.trim(), time: at.map(n => String(n).padStart(2, '0')).join(':'), sites: sites.split(/[\n,،\s]+/).filter(Boolean), alert: alert === 'yes' }); client.invalidateQueries(); router.replace(`/task/${id}`) }
    catch (e) { setError((e as Error).message === 'بيانات غير صالحة' ? t('راجع المواقع: كل سطر عنوان موقع زي bbc.com، وبحد أقصى 10.', 'Check the sites: one address per line, such as bbc.com, up to 10.') : (e as Error).message); setBusy(false) }
  }
  return <Screen back title={t('أخبار كل يوم', 'Daily news')} footer={<Button icon="newspaper" busy={busy} disabled={topic.trim().length < 2 || busy} title={t('هات أول نشرة دلوقتي', 'Get the first digest now')} onPress={start} />}>
    <T dim>{t('كل يوم في معادك: بدوّر في النت كله وفي أكبر الجرايد على كل أخبار موضوعك، وأقرا المقالات وألخصهالك بكل بياناتها، كل خبر بمصدره وتاريخه ورابطه، ومن غير تكرار.', 'Every day at your time: I search the whole web and large newspapers for all the news on your topic, read the articles and sum up every fact, each with its source, date and link, and no repeats.')}</T>
    {list.map(x => <Card key={x.id} label={x.title} onPress={() => router.push(`/task/${x.id}`)}><Row><Icon name="newspaper" color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{x.title}</T>{x.cron ? <T size={13} dim>{cronText(x.cron)}</T> : null}</Row></Card>)}
    <Field label={t('الموضوع', 'Topic')} hint={t('اكتبه بالعربي والإنجليزي بينهم فاصلة علشان أدور في جرايد أكتر.', 'Separate up to 3 wordings with commas to search more papers.')} placeholder={t('الذكاء الاصطناعي، artificial intelligence', 'artificial intelligence, AI')} value={topic} onChangeText={setTopic} maxLength={200} />
    <TimeField label={t('توصلك الساعة', 'Deliver at')} value={time} onChange={setTime} />
    <More>
    <T w={500} size={14}>{t('أنبهك لو ظهر خبر كبير قبل النشرة؟', 'Alert you to a big story before the digest?')}</T><Chips value={alert} onChange={setAlert} items={[{ v: 'yes', label: t('آه', 'Yes') }, { v: 'no', label: t('لا', 'No') }]} />
    <Field multiline label={t('جرايد ومواقع تحبها (اختياري)', 'Papers and sites you like (optional)')} hint={t('كل موقع في سطر. من غيرها بدوّر في النت كله، وبتابع كمان BBC والجزيرة وسكاي نيوز عربية والجارديان ونيويورك تايمز.', 'One per line. Without any I search the whole web, and also follow BBC, Al Jazeera, The Guardian and The New York Times.')} placeholder="youm7.com" value={sites} onChangeText={setSites} maxLength={2000} />
    <Note text={t('الجرايد اللي بتمنع البرامج أو باشتراك باخد منها العنوان والملخص المنشور بس، والرابط يفتحها عندك.', 'From papers that block apps or need a subscription I use only the published headline and summary. The link opens them for you.')} />
    </More>
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
