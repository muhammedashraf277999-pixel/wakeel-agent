import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { Field } from '../components/ui'
import { startChat } from '../lib/ask'
import { api, useApi } from '../lib/api'
import { dayName, t } from '../lib/i18n'

export type Progress = { goal: number | null; today: number; streak: number; reviews: { id: string; title: string; n: number }[]; cards: number; concepts: number; week: { days: { day: number; points: number }[]; quizzes: number; average: number | null; cards: number; learned: string[]; weak: { title: string; course: string; points: string[] }[] }; next: { course: string; name: string; title: string; pos: number } | null }

/** Today's goal and the days in a row, in one line. */
export function Today({ d }: { d: Progress }) {
  const c = useColors(), part = d.goal ? Math.min(1, d.today / d.goal) : 0
  return <><Row><View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={d.streak ? 'flame' : 'flag'} color={d.streak ? c.warn : c.accent} /></View>
    <View style={{ flex: 1 }}><T w={700}>{d.streak ? t(`${d.streak} يوم متواصل`, `${d.streak} days in a row`) : t('ابدأ عداد أيامك النهارده', 'Start your streak today')}</T><T size={13} dim>{d.goal ? part >= 1 ? t(`خلصت هدف النهارده: ${d.today} نقطة`, `Today's goal is done: ${d.today} points`) : t(`${d.today} من ${d.goal} نقطة النهارده`, `${d.today} of ${d.goal} points today`) : t(`${d.today} نقطة النهارده. حدد هدف يومي`, `${d.today} points today. Set a daily goal`)}</T></View></Row>
    {d.goal ? <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: d.goal, now: Math.min(d.goal, d.today) }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${part * 100}%`, height: 8, backgroundColor: c.accent }} /></View> : null}</>
}
type Concept = { id: string; subject: string; name: string; step: number; due: number; weak: string; reason: 'forget' | 'confusion' | 'careless' | null; mixed: string }
const mixed = (x: Concept) => { try { const m = JSON.parse(x.mixed) as { with: string; compare: string }; return t(`اتلخبطت بينها وبين ${m.with}. ${m.compare}`, `Mixed up with ${m.with}. ${m.compare}`) } catch { return t('اتلخبطت بين فكرتين', 'You mixed up two ideas') } }
/** What the teacher knows about this person: how they like things explained, and each concept with how firmly it is held. */
function Profile() {
  const c = useColors(), q = useApi<{ style: string; level: string; concepts: Concept[] }>('/learner'), [edit, setEdit] = useState<{ style: string; level: string } | null>(null), [one, setOne] = useState(''), [topic, setTopic] = useState(''), [all, setAll] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState(''), d = q.data
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy('') }
  if (!d) return q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={1} />
  const due = d.concepts.filter(x => x.due <= Date.now()), days = (x: Concept) => Math.ceil((x.due - Date.now()) / 86_400_000), names = due.slice(0, 5).map(x => `${x.name} (${x.subject})`).join('، ')
  return <>
    <T w={700}>{t('ملفك كمتعلم', 'You as a learner')}</T>{error ? <Note bad text={error} /> : null}
    <Card style={{ gap: 12 }}>{edit ? <><Field multiline label={t('بتحب الشرح إزاي؟', 'How do you like explanations?')} placeholder={t('أمثلة من الحياة، وخطوة خطوة', 'Everyday examples, step by step')} value={edit.style} maxLength={300} onChangeText={style => setEdit({ ...edit, style })} />
      <Field label={t('مستواك', 'Your level')} placeholder={t('تانية ثانوي، أو مبتدئ في البرمجة', 'Second year, or new to programming')} value={edit.level} maxLength={200} onChangeText={level => setEdit({ ...edit, level })} />
      <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy} title={t('احفظ', 'Save')} onPress={() => act('save', async () => { await api('POST', '/learner', { style: edit.style.trim(), level: edit.level.trim() }); setEdit(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row></>
      : <><T>{d.style || t('قول للمدرس بتحب الشرح إزاي، أو اكتبه هنا.', 'Tell the teacher how you like explanations, or write it here.')}</T>{d.level ? <T size={13} dim>{d.level}</T> : null}<Button kind="soft" icon="create-outline" title={t('تعديل', 'Edit')} onPress={() => setEdit({ style: d.style, level: d.level })} /></>}</Card>
    {due.length ? <Button icon="refresh-circle" busy={busy === 'review'} disabled={!!busy} title={t(`راجع معايا ${due.length} من المفاهيم`, `Review ${due.length} concepts with me`)} onPress={() => act('review', () => startChat(t(`راجع معايا المفاهيم دي، سؤال سؤال: ${names}`, `Review these concepts with me, one question at a time: ${names}`), t('مراجعة مفاهيم', 'Concept review'), { mode: 'teacher', typed: true }))} /> : null}
    <Card style={{ gap: 12 }}><Field label={t('اختبار تشخيصي', 'Diagnostic quiz')} hint={t('كام سؤال قصير تعرف بيهم إيه اللي نسيته، وإيه اللي اتلخبطت فيه، وإيه اللي استعجلت فيه.', 'A few short questions that show what you forgot, mixed up or rushed.')} placeholder={t('الموضوع: كسور، قواعد الشرط', 'Topic: fractions, conditionals')} value={topic} maxLength={120} onChangeText={setTopic} />
      <Button kind="soft" icon="pulse" busy={busy === 'test'} disabled={!!busy || topic.trim().length < 2} title={t('اختبرني', 'Test me')} onPress={() => act('test', async () => { await startChat(t(`اعمل لي اختبار تشخيصي (تحديد مستوى) في: ${topic.trim()}. من 5 لـ 8 أسئلة، ولكل سؤال مفهومه وتلميحين وسبب كل اختيار غلط.`, `Make me a diagnostic (level) quiz on: ${topic.trim()}. 5 to 8 questions, each with its concept, two hints and why each wrong option is wrong.`), t(`اختبار ${topic.trim()}`, `Quiz: ${topic.trim()}`), { mode: 'teacher', typed: true }); setTopic('') })} /></Card>
    {d.concepts.slice(0, all ? undefined : 6).map(x => <Card key={x.id}><Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1, gap: 4 }}><T w={500}>{x.name}</T><T size={13} dim>{x.subject} · {x.due <= Date.now() ? t('وقت مراجعته', 'Due now') : t(`مراجعته بعد ${days(x)} يوم`, `Review in ${days(x)} days`)}</T>{x.weak ? <T size={13} color={c.warn}>{x.weak}</T> : null}{x.weak && x.reason ? <T size={13} dim>{x.reason === 'confusion' ? mixed(x) : x.reason === 'careless' ? t('السبب: سرعة وقلة تركيز', 'Why: a slip') : t('السبب: نسيان', 'Why: forgotten')}</T> : null}
      <View accessible accessibilityLabel={t(`الإتقان ${x.step} من 6`, `Mastery ${x.step} of 6`)} style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: 6 }, (_, i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < x.step ? c.accent : c.soft }} />)}</View></View>
      <Button kind="soft" icon="trash-outline" disabled={!!busy} title={one === x.id ? t('متأكد؟', 'Sure?') : t('شيله', 'Remove')} onPress={() => (one === x.id ? act(x.id, () => api('DELETE', `/concepts/${x.id}`)) : setOne(x.id))} /></Row></Card>)}
    {d.concepts.length > 6 && !all ? <Button kind="soft" title={t(`كل المفاهيم (${d.concepts.length})`, `All concepts (${d.concepts.length})`)} onPress={() => setAll(true)} /> : null}
    {d.concepts.length ? null : <T size={14} dim>{t('كل مفهوم تجاوب عليه في وضع "مدرس" بيتسجل هنا، وبيرجعلك للمراجعة قبل ما تنساه.', 'Each concept you answer on in "Teacher" mode is kept here, and comes back before you forget it.')}</T>}
  </>
}
export default function ProgressScreen() {
  const c = useColors(), client = useQueryClient(), q = useApi<Progress>('/progress', 20_000), d = q.data, [error, setError] = useState('')
  if (!d) return <Screen back title={t('تقدمك', 'Your progress')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const w = d.week, top = Math.max(1, ...w.days.map(x => x.points)), number = (n: string | number, label: string) => <View key={label} style={{ flex: 1, alignItems: 'center' }}><T size={24} w={700} color={c.accent}>{n}</T><T size={13} dim>{label}</T></View>
  return <Screen back title={t('تقدمك', 'Your progress')} onRefresh={() => q.refetch()}>
    <Card><Today d={d} /></Card>
    <T w={700}>{t('هدفك اليومي', 'Daily goal')}</T>
    <Chips value={d.goal ?? 0} onChange={async v => { setError(''); try { await api('POST', '/goal', { points: v || null }); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } }} items={[{ v: 0, label: t('من غير', 'None') }, { v: 10, label: t('10 نقط، خفيف', '10, light') }, { v: 20, label: t('20 نقطة', '20 points') }, { v: 40, label: t('40 نقطة، مكثف', '40, intense') }]} />
    <T size={13} dim>{t('كل اختبار بـ 5 نقط، وكل كارت بنقطة. هفكرك بالليل لو فاضل عليك.', 'A quiz is 5 points and a card is 1. I remind you in the evening if some is left.')}</T>
    {error ? <Note bad text={error} /> : null}
    <T w={700}>{t('آخر 7 أيام', 'Last 7 days')}</T>
    <Card style={{ gap: 16 }}><Row style={{ alignItems: 'flex-end', height: 110, gap: 6 }}>{w.days.map((x, i) => <View key={i} accessible accessibilityLabel={`${dayName(x.day)}: ${x.points}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}><T size={12} dim>{x.points || ''}</T><View style={{ width: '70%', maxWidth: 34, height: Math.max(4, (64 * x.points) / top), borderRadius: 6, backgroundColor: x.points ? c.accent : c.soft }} /><T size={11} dim lines={1}>{dayName(x.day)}</T></View>)}</Row>
      <Row>{number(w.quizzes, t('اختبارات', 'quizzes'))}{number(w.average === null ? '-' : `${w.average}%`, t('المتوسط', 'average'))}{number(w.cards, t('كروت', 'cards'))}</Row></Card>
    <Profile />
    {w.learned.length ? <Card><T w={700}>{t('اتعلمت الأسبوع ده', 'Learned this week')}</T>{w.learned.map(x => <Row key={x}><Icon name="checkmark-circle" size={18} color={c.accent} /><T style={{ flex: 1 }}>{x}</T></Row>)}</Card> : null}
    {w.weak.length ? <Card><T w={700}>{t('محتاج تراجع', 'Needs another look')}</T>{w.weak.map((x, i) => <View key={i} style={{ gap: 2 }}><T w={500}>{x.title}</T>{x.points.map(z => <T key={z} size={13} dim>• {z}</T>)}</View>)}</Card> : null}
    {d.next ? <Card label={t('الخطوة الجاية', 'Next step')} onPress={() => router.push(`/course/${d.next!.course}`)} style={{ borderColor: c.accent }}><T size={13} dim>{t('الخطوة الجاية', 'Next step')}</T><T w={700}>{t(`الدرس ${d.next.pos}: ${d.next.title}`, `Lesson ${d.next.pos}: ${d.next.title}`)}</T><T size={13} dim>{d.next.name}</T></Card>
      : <Button icon="school" title={t('ابدأ كورس جديد', 'Start a new course')} onPress={() => router.push('/learn')} />}
  </Screen>
}
