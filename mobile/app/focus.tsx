import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Say } from '../components/say'
import { OnTime } from '../components/ontime'
import { Button, Card, Chips, Field, Glyph, Icon, More, Note, Press, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { askExactOnce } from '../lib/background'
import { t } from '../lib/i18n'

type Life = { day: string; habits: { id: string; name: string; days: string[]; today: boolean; streak: number }[]; notes: { id: string; text: string; list: string; at: number; done: boolean }[]; focus: { about: string; from: number; until: number } | null; spent: Record<string, number> }
const NOTES = 'ملاحظات', two = (n: number) => String(n).padStart(2, '0'), back = (day: string, n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
/** Focus time, habits, and notes with lists. All of it works without a connection. */
export default function Focus() {
  const c = useColors(), client = useQueryClient(), q = useApi<Life>('/life', 20_000), [now, setNow] = useState(Date.now), [mins, setMins] = useState(25), [about, setAbout] = useState(''), [habit, setHabit] = useState(''), [text, setText] = useState(''), [list, setList] = useState(NOTES), [fresh, setFresh] = useState(''), [id, setId] = useState(uuidv7), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { if (busy) return; setBusy(k); setError(''); try { await fn(); setId(uuidv7()); await client.invalidateQueries({ queryKey: ['/life'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  const d = q.data, on = d?.focus && d.focus.until > now ? d.focus : null
  useEffect(() => { if (!d?.focus) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [d?.focus])
  if (!d) return <Screen back title={t('إنتاجيتك', 'Your focus')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const left = on ? Math.max(0, Math.round((on.until - now) / 1000)) : 0, share = on ? 1 - left / Math.max(1, (on.until - on.from) / 1000) : 0, week = Array.from({ length: 7 }, (_, i) => back(d.day, 6 - i)), lists = [...new Set([NOTES, t('المشتريات', 'Shopping'), ...d.notes.map(n => n.list)])], into = fresh.trim() || list, shown = d.notes.filter(n => n.list === list).sort((a, b) => Number(a.done) - Number(b.done) || b.at - a.at)
  const bin = (label: string, go: () => void) => <Press accessibilityRole="button" accessibilityLabel={label} hitSlop={8} disabled={!!busy} onPress={go} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={18} color={c.dim} /></Press>
  const tick = (label: string, done: boolean, go: () => void) => <Press accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: done }} hitSlop={8} disabled={!!busy} onPress={go} style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={done ? c.accent : c.dim} /></Press>
  return <Screen back title={t('إنتاجيتك', 'Your focus')} onRefresh={() => q.refetch()}>
    {error ? <Note bad text={error} /> : null}
    <Say area="notes" hint={t('قول ملاحظة أو حاجة للمشتريات', 'Say a note or something to buy')} />
    <Rise><Card style={{ gap: 14, ...(on ? { backgroundColor: c.soft, borderColor: c.soft } : {}) }}><Row><Glyph icon="timer" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('وقت تركيز', 'Focus time')}</T><T size={13} dim>{t(`النهارده ${d.spent[d.day] ?? 0} دقيقة، والأسبوع ${week.reduce((n, k) => n + (d.spent[k] ?? 0), 0)} دقيقة`, `${d.spent[d.day] ?? 0} min today, ${week.reduce((n, k) => n + (d.spent[k] ?? 0), 0)} this week`)}</T></View></Row>
      {on ? <><T size={52} w={700} style={{ textAlign: 'center', lineHeight: 70 }}>{`${two(Math.floor(left / 60))}:${two(left % 60)}`}</T>{on.about ? <T style={{ textAlign: 'center' }}>{on.about}</T> : null}
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.card, overflow: 'hidden' }}><View style={{ height: 8, borderRadius: 4, width: `${share * 100}%`, backgroundColor: c.accent }} /></View>
        <Button kind="soft" icon="stop" busy={busy === 'focus'} disabled={!!busy} title={t('وقّف', 'Stop')} onPress={() => act('focus', () => api('DELETE', '/life/focus'))} /></>
        : <><Chips value={mins} onChange={setMins} items={[15, 25, 45, 60].map(v => ({ v, label: t(`${v} دقيقة`, `${v} min`) }))} /><Field label={t('هتركز على إيه؟ (اختياري)', 'On what? (optional)')} value={about} onChangeText={setAbout} maxLength={120} />
          <Button icon="play" busy={busy === 'focus'} disabled={!!busy} title={t('ابدأ التركيز', 'Start')} onPress={() => act('focus', async () => { await api('POST', '/life/focus', { id, minutes: mins, about: about.trim() }); setNow(Date.now()); await askExactOnce() })} /><OnTime /></>}</Card></Rise>
    <Rise i={1}><Card style={{ gap: 12 }}><Row><Glyph icon="repeat" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('عاداتك', 'Your habits')}</T><T size={13} dim>{d.habits.length ? t(`خلصت ${d.habits.filter(h => h.today).length} من ${d.habits.length} النهارده`, `${d.habits.filter(h => h.today).length} of ${d.habits.length} done today`) : t('عادة صغيرة كل يوم، وهو يعد لك الأيام ورا بعض.', 'A small thing each day, with its days in a row counted.')}</T></View></Row>
      {d.habits.map(h => <Row key={h.id} style={{ gap: 6 }}>{tick(h.name, h.today, () => act(h.id, () => api('PATCH', `/life/habits/${h.id}`, { done: !h.today })))}<View style={{ flex: 1, gap: 4 }}><T>{h.name}</T><Row style={{ gap: 4 }}>{week.map(k => <View key={k} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: h.days.includes(k) ? c.accent : c.soft }} />)}{h.streak > 1 ? <T size={12} color={c.accent}>{t(`${h.streak} يوم ورا بعض`, `${h.streak} days in a row`)}</T> : null}</Row></View>{bin(t(`امسح عادة ${h.name}`, `Delete the habit ${h.name}`), () => act(h.id, () => api('DELETE', `/life/habits/${h.id}`)))}</Row>)}
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field label={t('عادة جديدة', 'New habit')} placeholder={t('أمشي نص ساعة', 'Walk for half an hour')} value={habit} onChangeText={setHabit} maxLength={80} /></View><Button kind="soft" icon="add" title={t('ضيف', 'Add')} busy={busy === 'habit'} disabled={!!busy || habit.trim().length < 2} onPress={() => act('habit', async () => { await api('POST', '/life/habits', { id, name: habit.trim() }); setHabit('') })} /></Row></Card></Rise>
    <Rise i={2}><Card style={{ gap: 12 }}><Row><Glyph icon="document-text" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('ملاحظات وقوايم', 'Notes and lists')}</T><T size={13} dim>{t('أو قوله في الشات أو تيليجرام: "ضيف لبن وعيش لقايمة المشتريات".', 'Or tell it in the chat or Telegram.')}</T></View></Row>
      <Chips value={list} onChange={v => { setList(v); setFresh('') }} items={lists.map(v => ({ v, label: v }))} />
      {shown.slice(0, 60).map(n => <Row key={n.id} style={{ gap: 6 }}>{list === NOTES ? null : tick(n.text, n.done, () => act(n.id, () => api('PATCH', `/life/notes/${n.id}`, { done: !n.done })))}<T selectable dim={n.done} style={{ flex: 1, ...(n.done ? { textDecorationLine: 'line-through' } : {}) }}>{n.text}</T>{bin(t(`امسح ${n.text.slice(0, 40)}`, `Delete ${n.text.slice(0, 40)}`), () => act(n.id, () => api('DELETE', `/life/notes/${n.id}`)))}</Row>)}
      <Field multiline={into === NOTES} label={into === NOTES ? t('ملاحظة جديدة', 'New note') : t(`ضيف لقايمة ${into}`, `Add to ${into}`)} value={text} onChangeText={setText} maxLength={2000} />
      <Button kind="soft" icon="add" title={t('احفظ', 'Save')} busy={busy === 'note'} disabled={!!busy || !text.trim()} onPress={() => act('note', async () => { await api('POST', '/life/notes', { id, text: text.trim(), list: into }); setText(''); setList(into); setFresh('') })} />
      <More title={t('قايمة جديدة', 'A new list')}><Field label={t('اسم القايمة', 'List name')} value={fresh} onChangeText={setFresh} maxLength={40} /></More></Card></Rise>
  </Screen>
}
