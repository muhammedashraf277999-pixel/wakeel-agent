import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { Button, Card, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { t } from '../../lib/i18n'

type Lesson = { id: string; pos: number; title: string; aim: string; sources: { title: string; url: string }[]; score: number | null; passed: boolean; tries: number; task: string | null; quiz: boolean; weak: number }

export default function Course() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient()
  const q = useApi<{ title: string; live: boolean; lessons: Lesson[] }>(`/courses/${id}`, d => (d?.live ? 2000 : 15_000)), d = q.data, passed = d?.lessons.filter(l => l.passed).length ?? 0, next = d?.lessons.find(l => !l.passed)
  const [open, setOpen] = useState(''), [ids] = useState<Record<string, string>>({}), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const ask = async (l: Lesson, text: string) => {
    setBusy(l.id); setError('')
    try { await api('POST', `/chats/${id}`, { id: ids[l.id] ??= uuidv7(), text }); delete ids[l.id]; client.invalidateQueries(); router.push(`/chat/${id}`) } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  const teach = (l: Lesson) => ask(l, t(`اشرحلي الدرس ${l.pos}: ${l.title}`, `Teach me lesson ${l.pos}: ${l.title}`))
  if (!d) return <Screen back title={t('الكورس', 'Course')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  return <Screen back title={d.title} onRefresh={() => q.refetch()} action={<Pressable accessibilityRole="button" accessibilityLabel={t('كلّم الأستاذ', 'Talk to the teacher')} hitSlop={12} onPress={() => router.push(`/chat/${id}`)}><Icon name="chatbubbles" color={c.accent} /></Pressable>}>
    <Card><Row><T w={700} style={{ flex: 1 }}>{passed === d.lessons.length ? t('خلصت الكورس، مبروك!', 'You finished the course!') : t('تقدمك', 'Your progress')}</T><T w={700} color={c.accent}>{t(`${passed} من ${d.lessons.length}`, `${passed} of ${d.lessons.length}`)}</T></Row>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: d.lessons.length, now: passed }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${d.lessons.length ? (100 * passed) / d.lessons.length : 0}%`, height: 8, backgroundColor: c.accent }} /></View></Card>
    {error ? <Note bad text={error} /> : null}
    {d.live ? <Note text={t('الأستاذ بيكتب دلوقتي. افتح الشات وتابعه.', 'The teacher is writing now. Open the chat to follow.')} /> : null}
    {d.lessons.map(l => { const on = open ? open === l.id : l === next, begun = l.quiz; return <Card key={l.id} label={`${t('الدرس', 'Lesson')} ${l.pos}: ${l.title}`} onPress={() => setOpen(on ? 'none' : l.id)}>
      <Row><View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: l.passed ? c.accent : c.soft }}>{l.passed ? <Icon name="checkmark" size={18} color={c.onAccent} /> : <T w={700} size={14}>{l.pos}</T>}</View>
        <T w={500} style={{ flex: 1 }}>{l.title}</T>{l.score !== null ? <T size={13} w={700} color={l.passed ? c.accent : c.warn}>{l.score}%</T> : null}</Row>
      {on ? <>
        {l.aim ? <T size={14} dim>{l.aim}</T> : null}
        {l.sources.map(s => <Pressable key={s.url} accessibilityRole="link" accessibilityLabel={s.title || s.url} onPress={() => Linking.openURL(s.url).catch(() => {})} style={{ minHeight: 44, justifyContent: 'center' }}><Row><Icon name={/youtu/.test(s.url) ? 'logo-youtube' : 'link'} size={17} color={c.accent} /><T size={14} color={c.accent} lines={2} style={{ flex: 1 }}>{s.title || s.url}</T></Row></Pressable>)}
        <Button icon="school" kind={begun ? 'soft' : 'main'} busy={busy === l.id} disabled={!!busy || d.live} title={begun ? t('اشرحه تاني', 'Teach it again') : t('ابدأ الدرس', 'Start the lesson')} onPress={() => teach(l)} />
        {begun ? <Row><Button style={{ flex: 1 }} icon="checkbox" kind={l.passed ? 'soft' : 'main'} title={l.tries ? t('أعد الاختبار', 'Retake the quiz') : t('اختبر نفسك', 'Take the quiz')} onPress={() => router.push(`/quiz/${l.id}`)} />{l.task ? <Button style={{ flex: 1 }} kind="soft" icon="document-text-outline" title={t('راجع الشرح', 'Read it again')} onPress={() => router.push(`/task/${l.task}`)} /> : null}</Row> : null}
      </> : null}
    </Card> })}
  </Screen>
}
