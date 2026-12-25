import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { Act, Acts, Button, Card, Icon, Note, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { t } from '../../lib/i18n'

/** Formulas and code keep their own direction inside an Arabic screen. */
const plain = (s: string) => (/[\u0600-\u06ff]/.test(s) ? s : `\u2066${s}\u2069`)
type Result = { score: number; passed: boolean; results: { right: number; ok: boolean; why: string; reason?: 'forget' | 'confusion' | 'careless'; mixed?: { with: string; compare: string } }[] }
type Hint = { text: string; answer?: number }

export default function Quiz() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), q = useApi<{ course: string; kind: 'lesson' | 'unit' | 'level' | 'review'; pos: number | null; title: string; questions: { q: string; options: string[] }[] }>(`/lessons/${id}`), d = q.data
  const [picked, setPicked] = useState<Record<number, number>>({}), [done, setDone] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message] = useState(uuidv7), [hints, setHints] = useState<Record<number, Hint[]>>({})
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  if (!d) return <Screen back title={t('اختبار', 'Quiz')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const left = d.questions.length - Object.keys(picked).length
  const send = () => act(async () => { setDone(await api<Result>('POST', `/lessons/${id}`, { answers: d.questions.map((_, i) => picked[i]), hints: d.questions.map((_, i) => hints[i]?.length ?? 0) })); client.invalidateQueries() })
  // Three steps: a light hint, the rule, and the explained solution, which is shown only when asked for and does not count as known.
  const hint = (n: number) => act(async () => { const h = await api<Hint>('POST', `/lessons/${id}/hint`, { n, level: (hints[n]?.length ?? 0) + 1 }); setHints(o => ({ ...o, [n]: [...(o[n] ?? []), h] })); if (h.answer !== undefined) setPicked(o => ({ ...o, [n]: h.answer! })) })
  const name = { lesson: t(`اختبار الدرس ${d.pos}`, `Lesson ${d.pos} quiz`), unit: t('امتحان الوحدة', 'Unit exam'), level: t('اختبار تحديد المستوى', 'Level test'), review: t('مراجعة', 'Review') }[d.kind]
  const build = () => act(async () => {
    const list = (ok: boolean) => d.questions.filter((_, i) => done!.results[i].ok === ok).map(z => `- ${z.q}`).join('\n') || '-'
    await api('POST', `/chats/${d.course}`, { id: message, text: t(`نتيجة اختبار تحديد المستوى: ${done!.score}%.\nجاوبت صح:\n${list(true)}\nغلطت في:\n${list(false)}\n\nاعمل لي الكورس دلوقتي على مستوايا ده: ما تعيدش اللي أعرفه، وابدأ من أول حاجة وقفت عندها.`, `Level test result: ${done!.score}%.\nRight:\n${list(true)}\nWrong:\n${list(false)}\n\nNow make me the course for this level: skip what I know and begin where I first got stuck.`) })
    client.invalidateQueries(); router.replace(`/chat/${d.course}`)
  })
  const review = () => act(async () => {
    const wrong = d.questions.flatMap((z, i) => (done!.results[i].ok ? [] : [`- ${z.q}\n  ${t('إجابتي', 'My answer')}: ${z.options[picked[i]]}`])).join('\n')
    await api('POST', `/chats/${d.course}`, { id: message, text: t(`جبت ${done!.score}% في ${name}${d.kind === 'unit' ? `: ${d.title}` : ''}. اشرحلي اللي غلطت فيه بطريقة تانية${d.kind === 'lesson' ? '، وبعدها جهّز لي اختبار جديد عليه' : ''}:\n${wrong}`, `I got ${done!.score}% in ${name}${d.kind === 'unit' ? `: ${d.title}` : ''}. Explain what I got wrong in another way${d.kind === 'lesson' ? ', then prepare a new quiz on it' : ''}:\n${wrong}`) })
    client.invalidateQueries(); router.replace(`/chat/${d.course}`)
  })
  return <Screen back title={name} footer={done ? null : <Button icon="checkmark" busy={busy} disabled={!!left || busy} title={left ? t(`فاضل ${left} أسئلة`, `${left} questions left`) : t('صحّح', 'Check my answers')} onPress={send} />}>
    {d.title ? <T dim>{d.title}</T> : null}
    {done ? <Card><T size={32} w={700} color={done.passed ? c.accent : c.warn} style={{ textAlign: 'center' }}>{done.score}%</T><T style={{ textAlign: 'center' }}>{d.kind === 'level' ? t('ده مستواك دلوقتي، والكورس هيبدأ منه.', 'This is your level now, and the course begins from it.') : d.kind === 'review' ? done.score === 100 ? t('فاكر كل حاجة. المراجعة الجاية هتبعد أكتر.', 'You remember it all. The next review will be later.') : t('اللي نسيته هيرجعلك بكرة.', 'What you forgot comes back tomorrow.') : done.passed ? d.kind === 'unit' ? t('نجحت في الوحدة. ممتاز!', 'You passed the unit. Excellent!') : t('نجحت. كمّل على الدرس اللي بعده.', 'You passed. Go on to the next lesson.') : t('محتاج 70% علشان تعدي. راجع اللي غلطت فيه وجرّب تاني.', 'You need 70% to pass. Review your mistakes and try again.')}</T>
      {d.kind === 'level' ? <Button icon="school" busy={busy} disabled={busy} title={t('ابني الكورس على مستوايا', 'Build the course for my level')} onPress={build} /> : done.score < 100 ? <Button icon="school" busy={busy} disabled={busy} kind={done.passed ? 'soft' : 'main'} title={t('اشرحلي اللي غلطت فيه', 'Explain my mistakes')} onPress={review} /> : null}
      {d.kind === 'level' ? null : <Button kind={done.passed ? 'main' : 'soft'} icon="list" title={t('صفحة الكورس', 'Course page')} onPress={() => router.replace(`/course/${d.course}`)} />}</Card> : null}
    {error ? <Note bad text={error} /> : null}
    {d.questions.map((z, i) => <Card key={i}><T w={700}>{i + 1}. {z.q}</T>
      {z.options.map((o, n) => { const on = picked[i] === n, r = done?.results[i], good = !!r && r.right === n, bad = !!r && on && !r.ok; return <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !!done }} accessibilityLabel={good ? `${o}، ${t('الإجابة الصح', 'the right answer')}` : o} disabled={!!done} onPress={() => setPicked(p => ({ ...p, [i]: n }))}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: on || good ? 2 : 1, borderColor: bad ? c.bad : on || good ? c.accent : c.line, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Icon name={good ? 'checkmark-circle' : bad ? 'close-circle' : on ? 'radio-button-on' : 'radio-button-off'} color={bad ? c.bad : on || good ? c.accent : c.dim} /><T style={{ flex: 1 }}>{plain(o)}</T></Pressable> })}
      {done ? null : <>{hints[i]?.map((h, n) => <Note key={n} text={h.text} />)}{(hints[i]?.length ?? 0) < 3 ? <Acts><Act icon="bulb-outline" disabled={busy} title={[t('تلميح خفيف', 'A light hint'), t('اشرح القاعدة', 'Explain the rule'), t('وريني الحل بالشرح', 'Show the solution')][hints[i]?.length ?? 0]} onPress={() => hint(i)} /></Acts> : <T size={13} dim>{t('شفت الحل، فالسؤال ده هيرجعلك تاني.', 'You saw the solution, so this one will come back.')}</T>}</>}
      {done && !done.results[i].ok ? <T size={14} w={500} color={c.warn}>{done.results[i].reason === 'careless' ? t('غلطة سرعة: مش هتأخرك كتير، بس راجع قبل ما تختار.', 'A slip: it costs little, just check before choosing.') : done.results[i].reason === 'confusion' ? t(`خلط ${done.results[i].mixed ? `بينه وبين ${done.results[i].mixed!.with}` : 'بين مفهومين'}: هيرجعلك قريب.`, `Mixed up${done.results[i].mixed ? ` with ${done.results[i].mixed!.with}` : ''}: it comes back soon.`) : t('محتاج تفتكرها: هترجعلك بكرة.', 'Forgotten: it comes back tomorrow.')}</T> : null}
      {done?.results[i].mixed?.compare ? <Note text={done.results[i].mixed!.compare} /> : null}
      {done && done.results[i].why ? <T size={14} dim>{done.results[i].why}</T> : null}</Card>)}
  </Screen>
}
