import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Fragment, useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { Button, Card, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { getLang, t, when } from '../../lib/i18n'

type Lesson = { id: string; pos: number; unit: string | null; title: string; aim: string; sources: { title: string; url: string }[]; score: number | null; passed: boolean; tries: number; task: string | null; quiz: boolean; weak: number }

export default function Course() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient()
  const q = useApi<{ title: string; live: boolean; due: number; next: number | null; exams: { id: string; unit: string; score: number | null; passed: boolean }[]; lessons: Lesson[] }>(`/courses/${id}`, d => (d?.live ? 2000 : 15_000)), d = q.data, passed = d?.lessons.filter(l => l.passed).length ?? 0, next = d?.lessons.find(l => !l.passed)
  const [open, setOpen] = useState(''), [ids] = useState<Record<string, string>>({}), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const ask = async (l: { id: string }, text: string) => {
    setBusy(l.id); setError('')
    try { await api('POST', `/chats/${id}`, { id: ids[l.id] ??= uuidv7(), text }); delete ids[l.id]; client.invalidateQueries(); router.push(`/chat/${id}`) } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  const review = async () => { setBusy('review'); setError(''); try { router.push(`/quiz/${(await api<{ id: string }>('POST', `/courses/${id}/review`)).id}`) } catch (e) { setError((e as Error).message) } setBusy('') }
  const ahead = async () => { setBusy('ahead'); setError(''); try { await api('POST', `/courses/${id}/ahead`, { lang: getLang() }); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const teach = (l: Lesson) => ask(l, t(`اشرحلي الدرس ${l.pos}: ${l.title}`, `Teach me lesson ${l.pos}: ${l.title}`))
  if (!d) return <Screen back title={t('الكورس', 'Course')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  return <Screen back title={d.title} onRefresh={() => q.refetch()} action={<Pressable accessibilityRole="button" accessibilityLabel={t('كلّم الأستاذ', 'Talk to the teacher')} hitSlop={12} onPress={() => router.push(`/chat/${id}`)}><Icon name="chatbubbles" color={c.accent} /></Pressable>}>
    <Card><Row><T w={700} style={{ flex: 1 }}>{passed === d.lessons.length ? t('خلصت الكورس، مبروك!', 'You finished the course!') : t('تقدمك', 'Your progress')}</T><T w={700} color={c.accent}>{t(`${passed} من ${d.lessons.length}`, `${passed} of ${d.lessons.length}`)}</T></Row>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: d.lessons.length, now: passed }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${d.lessons.length ? (100 * passed) / d.lessons.length : 0}%`, height: 8, backgroundColor: c.accent }} /></View></Card>
    {error ? <Note bad text={error} /> : null}
    {d.live ? <Note text={t('الأستاذ بيكتب دلوقتي. افتح الشات وتابعه.', 'The teacher is writing now. Open the chat to follow.')} /> : null}
    {!d.live && d.lessons.some(l => !l.quiz) ? <Card style={{ gap: 10 }}><Row><Icon name="cloud-download" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('الدروس من غير إنترنت', 'Lessons without internet')}</T></Row><T size={14} dim>{t('الأستاذ يكتب كل الدروس الباقية واختباراتها دلوقتي، وتقراها وتسمعها وتمتحن فيها بعدين من غير نت. بتاخد وقت ومن حصة المفاتيح.', 'The teacher writes every remaining lesson and its quiz now, to read, hear and take later with no internet. It takes time and key quota.')}</T>
      <Button kind="soft" icon="cloud-download" busy={busy === 'ahead'} disabled={!!busy} title={t(`نزّل ${d.lessons.filter(l => !l.quiz).length} درس`, `Get ${d.lessons.filter(l => !l.quiz).length} lessons`)} onPress={ahead} /></Card> : null}
    {d.due ? <Card label={t('مراجعة سريعة', 'Quick review')} onPress={review} style={{ borderColor: c.accent }}><Row><Icon name="refresh-circle" color={c.accent} /><View style={{ flex: 1 }}><T w={700}>{t('مراجعة سريعة', 'Quick review')}</T><T size={13} dim>{t('أسئلة من دروس فاتت، علشان تثبت.', 'Questions from earlier lessons, so they stay.')}</T></View></Row></Card> : d.next ? <T size={13} dim>{t(`المراجعة الجاية: ${when(d.next)}`, `Next review: ${when(d.next)}`)}</T> : null}
    {d.lessons.map((l, i) => { const on = open ? open === l.id : l === next, begun = l.quiz, last = l.unit && d.lessons[i + 1]?.unit !== l.unit, exam = d.exams.find(e => e.unit === l.unit), ready = d.lessons.every(z => z.unit !== l.unit || z.passed); return <Fragment key={l.id}>{l.unit && l.unit !== d.lessons[i - 1]?.unit ? <T w={700} style={{ marginTop: 8 }}>{l.unit}</T> : null}<Card label={`${t('الدرس', 'Lesson')} ${l.pos}: ${l.title}`} onPress={() => setOpen(on ? 'none' : l.id)}>
      <Row><View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: l.passed ? c.accent : c.soft }}>{l.passed ? <Icon name="checkmark" size={18} color={c.onAccent} /> : <T w={700} size={14}>{l.pos}</T>}</View>
        <T w={500} style={{ flex: 1 }}>{l.title}</T>{l.score !== null ? <T size={13} w={700} color={l.passed ? c.accent : c.warn}>{l.score}%</T> : null}</Row>
      {on ? <>
        {l.aim ? <T size={14} dim>{l.aim}</T> : null}
        {l.sources.map(s => <Pressable key={s.url} accessibilityRole="link" accessibilityLabel={s.title || s.url} onPress={() => Linking.openURL(s.url).catch(() => {})} style={{ minHeight: 44, justifyContent: 'center' }}><Row><Icon name={/youtu/.test(s.url) ? 'logo-youtube' : 'link'} size={17} color={c.accent} /><T size={14} color={c.accent} lines={2} style={{ flex: 1 }}>{s.title || s.url}</T></Row></Pressable>)}
        <Button icon="school" kind={begun ? 'soft' : 'main'} busy={busy === l.id} disabled={!!busy || d.live} title={begun ? t('اشرحه تاني', 'Teach it again') : t('ابدأ الدرس', 'Start the lesson')} onPress={() => teach(l)} />
        {begun ? <Row><Button style={{ flex: 1 }} icon="checkbox" kind={l.passed ? 'soft' : 'main'} title={l.tries ? t('أعد الاختبار', 'Retake the quiz') : t('اختبر نفسك', 'Take the quiz')} onPress={() => router.push(`/quiz/${l.id}`)} />{l.task ? <Button style={{ flex: 1 }} kind="soft" icon="document-text-outline" title={t('راجع الشرح', 'Read it again')} onPress={() => router.push(`/task/${l.task}`)} /> : null}</Row> : null}
        {begun ? <Button kind="soft" icon="albums" busy={busy === `c${l.id}`} disabled={!!busy || d.live} title={t('اعمل لي كروت الدرس', 'Make cards of it')} onPress={() => ask({ id: `c${l.id}` }, t(`اعمل لي كروت مراجعة من الدرس ${l.pos}: ${l.title}. احفظها بـ make_cards.`, `Make study cards from lesson ${l.pos}: ${l.title}. Save them with make_cards.`))} /> : null}
      </> : null}
    </Card>
      {last && ready ? <Card style={{ borderColor: exam?.passed ? c.line : c.accent }}><Row><Icon name="ribbon" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('امتحان الوحدة', 'Unit exam')}</T>{exam?.score != null ? <T w={700} color={exam.passed ? c.accent : c.warn}>{exam.score}%</T> : null}</Row>
        {exam && !exam.passed ? <Button icon="checkbox" title={exam.score === null ? t('ابدأ الامتحان', 'Start the exam') : t('أعد الامتحان', 'Retake the exam')} onPress={() => router.push(`/quiz/${exam.id}`)} /> : null}
        {!exam || exam.score !== null ? <Button kind={exam ? 'soft' : 'main'} icon="create" busy={busy === `u${l.unit}`} disabled={!!busy || d.live} title={exam ? t('امتحان جديد', 'A new exam') : t('جهّز الامتحان', 'Prepare the exam')} onPress={() => ask({ id: `u${l.unit}` }, t(`اعمل لي امتحان الوحدة: ${l.unit}`, `Make me the unit exam: ${l.unit}`))} /> : null}</Card> : null}</Fragment> })}
    {passed ? <Card><Row><Icon name="construct" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('مشروع عملي', 'Practical project')}</T></Row><T size={14} dim>{t('مشروع صغير تطبق فيه اللي اتعلمته. اعمله وابعت صورته أو ملفه في الشات، والأستاذ يقيمه.', 'A small project that uses what you learned. Do it, send its picture or file in the chat, and the teacher marks it.')}</T>
      <Button kind={passed === d.lessons.length ? 'main' : 'soft'} icon="construct" busy={busy === 'project'} disabled={!!busy || d.live} title={t('اديني مشروع', 'Give me a project')} onPress={() => ask({ id: 'project' }, t(`اديني مشروع عملي على الدروس اللي نجحت فيها في كورس ${d.title}: المطلوب بالظبط، وخطواته، والوقت المتوقع، وإزاي هتقيمه (بنود ودرجة كل بند من 100). اعمله على قد مستوايا وركز على اللي غلطت فيه. لما أبعته، قيمه بالبنود دي وقول إيه اللي ينقصه.`, `Give me a practical project on the lessons I passed in ${d.title}: exactly what to do, the steps, the time it takes, and how you will mark it (points out of 100 for each part). Fit it to my level and focus on what I got wrong. When I send it, mark it by those parts and say what is missing.`))} /></Card> : null}
  </Screen>
}
