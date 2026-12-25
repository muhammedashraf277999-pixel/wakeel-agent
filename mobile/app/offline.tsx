import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Field, Icon, Note, Row, Screen, Skeleton, T, useColors, type IconName } from '../components/ui'
import { useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

type Go = '/make' | '/gadgets' | '/pdf' | '/table' | '/templates' | '/library' | '/cards' | '/learn' | '/events' | '/expenses' | '/memory' | '/news' | '/files' | '/scan' | '/ear' | '/bills'
/** What works with no internet and no model, what waits, and for what. */
export default function Offline() {
  const c = useColors(), q = useApi<{ online: boolean | null; keys: number; waiting: { id: string; title: string; chat: string | null; status: string }[] }>('/offline', 4000), d = q.data, [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const say = async () => { setBusy(true); setError(''); try { await startChat(text.trim()); setText('') } catch (e) { setError((e as Error).message) } setBusy(false) }
  const works: [IconName, string, string, Go][] = [
    ['color-wand', t('اعمل ملف أو صورة', 'Make a file or picture'), t('كلامك يتحول لمستند أو عرض أو جدول أو بوستر بتصميم جاهز', 'Your words become a designed document, slides, sheet or poster'), '/make'],
    ['construct', t('أدواتي الخاصة', 'My own tools'), t('الحاسبات والمحولات اللي عملتها', 'Calculators and converters you made'), '/gadgets'],
    ['document-attach', t('أدوات PDF', 'PDF tools'), t('دمج، صفحات معينة، تقسيم، وتحويل من Word وإليه', 'Merge, take pages, split, convert to and from Word'), '/pdf'],
    ['bar-chart', t('تحليل جدول', 'Analyze a table'), t('مجاميع ومتوسطات ورسم من Excel أو CSV', 'Totals, averages and a chart from Excel or CSV'), '/table'],
    ['documents', t('قوالب ملفات', 'File templates'), t('فاتورة، سيرة ذاتية، خطاب، إجازة، جدول مذاكرة، ميزانية', 'Invoice, CV, letter, leave, timetable, budget'), '/templates'],
    ['calendar', t('المواعيد وترتيب اليوم', 'Calendar and day plan'), t('تنبيهات في وقتها وملخص الصباح', 'Reminders on time and the morning brief'), '/events'],
    ['library', t('مكتبتي والدروس والأخبار المحفوظة', 'Saved lessons, news and answers'), t('بحث وقراية وسماع بصوت الجهاز', 'Search, read, and listen with the device voice'), '/library'],
    ['albums', t('كروت المراجعة', 'Study cards'), t('كل كارت بيرجع قبل ما تنساه', 'Each card returns before you forget it'), '/cards'],
    ['school', t('الكورسات والامتحانات', 'Courses and exams'), t('التصحيح والمراجعة. نزّل الدروس من صفحة الكورس قبل ما النت يقطع', 'Marking and reviews. Get lessons ahead from the course page'), '/learn'],
    ['search', t('البحث في الملفات', 'Search your files'), t('الجملة باسم الملف ورقم الصفحة', 'The passage with its file and page'), '/files'],
    ['scan', t('نص من صورة', 'Text from a picture'), t('عربي وإنجليزي، بعد ما تحمّلها مرة', 'Arabic and English, once it is downloaded'), '/scan'],
    ['ear', t('فهم صوتك', 'Understanding speech'), t('مصري، بعد ما تحمّله مرة', 'Egyptian Arabic, once it is downloaded'), '/ear'],
    ['receipt', t('العملاء والفواتير', 'Clients and invoices'), t('مين دفع ومين متأخر، وفاتورة PDF', 'Who paid, who is late, and a PDF invoice'), '/bills'],
    ['wallet', t('المصاريف', 'Spending'), t('تسجيل وتقرير الشهر', 'Record it and see the month'), '/expenses'],
  ]
  const examples = [t('فكرني بكرة 9 الصبح أكلم أحمد', 'Remind me tomorrow at 9 am to call Ahmed'), t('صرفت 50 على أكل', 'I spent 50 on food'), t('خصم 20% على 500', 'discount 20% on 500'), t('دوّر في ملفاتي عن مدة العقد', 'Search my files for contract length'), t('ملاحظة: ', 'Note: '), t('مواعيدي بكرة', 'My events tomorrow')]
  const off = d?.online === false, head = off ? t('مفيش إنترنت دلوقتي', 'No internet right now') : d && !d.keys ? t('المساعد لسه مش متوصّل', 'The assistant is not connected') : t('الإنترنت شغال', 'The internet is on')
  return <Screen back title={t('من غير إنترنت', 'Without internet')} onRefresh={() => q.refetch()}>
    {!d ? q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={2} /> : <Card style={{ backgroundColor: off ? c.warnSoft : c.soft, borderColor: off ? c.warn : c.line }}><Row><Icon name={off ? 'cloud-offline-outline' : 'cloud-done-outline'} color={off ? c.warn : c.accent} /><T w={700} style={{ flex: 1 }}>{head}</T></Row>
      <T size={14}>{off || !d.keys ? t('كل اللي تحت شغال على جهازك عادي.', 'Everything below works on your device as usual.') : t('لو النت قطع، كل اللي تحت يفضل شغال لوحده.', 'If the internet drops, everything below goes on working by itself.')}</T></Card>}
    <T w={700}>{t('اكتب الأمر وهينفذ على طول', 'Write it and it is done at once')}</T>
    <Card style={{ gap: 12 }}><Field label={t('الأمر', 'Request')} placeholder={examples[0]} value={text} onChangeText={setText} maxLength={300} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{examples.map(e => <Pressable key={e} accessibilityRole="button" accessibilityLabel={e} onPress={() => setText(e)} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 20, backgroundColor: c.soft }}><T size={13}>{e}</T></Pressable>)}</View>
      {error ? <Note bad text={error} /> : null}
      <Button icon="flash" busy={busy} disabled={busy || !text.trim()} title={t('نفّذ', 'Do it')} onPress={say} /></Card>
    <T w={700}>{t('شغال من غير إنترنت', 'Works without internet')}</T>
    {works.map(([icon, title, about, to]) => <Card key={to} label={title} onPress={() => router.push(to)} style={{ paddingVertical: 12 }}><Row><Icon name={icon} color={c.accent} /><View style={{ flex: 1 }}><T w={500}>{title}</T><T size={13} dim>{about}</T></View><Icon name="checkmark-circle" size={18} color={c.accent} /></Row></Card>)}
    <T w={700}>{t('محتاج إنترنت', 'Needs the internet')}</T>
    <T dim>{t('الأسئلة المفتوحة، البحث على الويب، تلخيص وترجمة، كتابة درس جديد، نشرة أخبار جديدة، رسم الصور، وتحليل الفيديو. اطلبها عادي: هتستنى هنا وتتنفذ مرة واحدة لما النت يرجع.', 'Open questions, web search, summaries, translation, new lessons, new editions, pictures and video. Ask as usual: they wait here and run once when the internet is back.')}</T>
    {d?.waiting.length ? <><T w={700}>{t(`مستني دلوقتي (${d.waiting.length})`, `Waiting now (${d.waiting.length})`)}</T>{d.waiting.map(w => <Card key={w.id} label={w.title} onPress={() => (w.chat ? router.push(`/chat/${w.chat}`) : router.push(`/task/${w.id}`))} style={{ paddingVertical: 12 }}><Row><Icon name={w.status === 'waiting_quota' ? 'battery-charging-outline' : 'time-outline'} color={c.warn} /><T w={500} lines={1} style={{ flex: 1 }}>{w.title}</T><T size={13} dim>{w.status === 'waiting_quota' ? t('هيكمل بعد شوية', 'Goes on soon') : t('مستني النت', 'For internet')}</T></Row></Card>)}</> : null}
  </Screen>
}
