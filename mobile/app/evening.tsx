import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Chips, Empty, Glyph, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { t, when } from '../lib/i18n'
import { View } from 'react-native'

type Left = { kind: 'event' | 'item'; id: string; title: string; at: number }
type Day = { done: string[]; late: Left[]; points: number; review: { concepts: number; cards: number; lessons: number; minutes: number } }
type To = 'leave' | 'done' | 'tomorrow' | 'week'
/** The end of the day: what got done, what is late, and one yes for every change. */
export default function Evening() {
  const c = useColors(), client = useQueryClient(), q = useApi<Day>('/evening'), [to, setTo] = useState<Record<string, To>>({}), [said, setSaid] = useState<string[] | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), [ok, setOk] = useState(''), d = q.data
  const moves = (d?.late ?? []).flatMap(l => { const w = to[`${l.kind}${l.id}`] ?? 'leave'; return w === 'leave' ? [] : [{ kind: l.kind, id: l.id, to: w }] })
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); setOk(''); try { await fn() } catch (e) { setError((e as Error).message); setSaid(null); await q.refetch() } setBusy('') }
  const look = () => act('look', async () => setSaid((await api<{ said: string[] }>('POST', '/evening/apply', { moves, look: true })).said))
  const apply = () => act('apply', async () => { const r = await api<{ said: string[] }>('POST', '/evening/apply', { moves }); setSaid(null); setTo({}); await client.invalidateQueries(); setOk(t(`تم. ${r.said.length} تعديل اتحفظ.`, `Done. ${r.said.length} changes saved.`)) })
  if (!d) return <Screen back title={t('مراجعة المساء', 'Evening wrap-up')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const text = [d.done.length ? `${t('خلص', 'Done')}: ${d.done.join('، ')}` : '', d.late.length ? `${t('متأخر', 'Late')}: ${d.late.map(l => l.title).join('، ')}` : ''].filter(Boolean).join('\n')
  return <Screen back title={t('مراجعة المساء', 'Evening wrap-up')} onRefresh={() => q.refetch()} footer={said || !moves.length ? null : <Button icon="checkmark-done" busy={busy === 'look'} disabled={!!busy} title={t(`راجع التعديلات (${moves.length})`, `Review the changes (${moves.length})`)} onPress={look} />}>
    {error ? <Note bad text={error} /> : ok ? <Note text={ok} /> : null}
    {said ? <Card style={{ gap: 12, borderColor: c.accent }}><T w={700}>{t('أنفّذ التعديلات دي مرة واحدة؟', 'Make all these changes at once?')}</T>{said.map(s => <Row key={s} style={{ alignItems: 'flex-start' }}><Icon name="arrow-forward-circle-outline" size={18} color={c.accent} /><T style={{ flex: 1 }}>{s}</T></Row>)}
      <Row><Button style={{ flex: 1 }} icon="checkmark" busy={busy === 'apply'} disabled={!!busy} title={t('وافق على الكل', 'Agree to all')} onPress={apply} /><Button kind="soft" disabled={!!busy} title={t('ارجع', 'Back')} onPress={() => setSaid(null)} /></Row></Card> : null}
    <Card><Row><Glyph icon="checkmark-done" size={36} /><T w={700} style={{ flex: 1 }}>{d.done.length ? t(`خلصت النهارده ${d.done.length}`, `${d.done.length} done today`) : t('لسه مفيش حاجة خلصت النهارده', 'Nothing finished yet today')}</T>{d.points ? <T size={13} dim>{t(`${d.points} نقطة مذاكرة`, `${d.points} study points`)}</T> : null}</Row>{d.done.slice(0, 8).map((x, i) => <T key={i} size={14} dim>• {x}</T>)}</Card>
    {d.late.length ? <T w={700}>{t('لسه مفتوح', 'Still open')}</T> : <Empty icon="moon-outline" title={t('مفيش حاجة متأخرة', 'Nothing is late')} text={t('يومك مقفول. تصبح على خير.', 'Your day is closed. Good night.')} />}
    {d.late.map(l => { const k = `${l.kind}${l.id}`; return <Card key={k} style={{ gap: 10 }}><View><T w={500}>{l.title}</T><T size={13} dim>{l.kind === 'item' ? t('خطوة في مشروع', 'A project step') : t('موعد', 'Appointment')} · {when(l.at)}</T></View>
      <Chips value={to[k] ?? 'leave'} onChange={v => { setSaid(null); setTo(o => ({ ...o, [k]: v })) }} items={[{ v: 'leave', label: t('سيبه', 'Leave') }, { v: 'done', label: t('خلص', 'Done') }, { v: 'tomorrow', label: t('بكرة', 'Tomorrow') }, { v: 'week', label: t('بعد أسبوع', 'Next week') }]} /></Card> })}
    {d.review.minutes ? <Card label={t('المراجعة', 'Review')} onPress={() => router.push('/progress')}><Row><Icon name="school" color={c.accent} /><T style={{ flex: 1 }}>{t(`عليك مراجعة حوالي ${d.review.minutes} دقيقة`, `About ${d.review.minutes} minutes of review`)}</T></Row></Card> : null}
    {text ? <Button kind="soft" icon="sparkles" busy={busy === 'words'} disabled={!!busy} title={t('صيغها لي بكلامك (بيستخدم النموذج)', 'Put it in your words (uses a model)')} onPress={() => act('words', () => startChat(t(`لخص لي يومي في كام سطر ودود واقترح أبدأ بكرة بإيه:\n${text}`, `Sum up my day in a few friendly lines and suggest where to start tomorrow:\n${text}`), t('ملخص اليوم', 'Day summary')))} /> : null}
  </Screen>
}
