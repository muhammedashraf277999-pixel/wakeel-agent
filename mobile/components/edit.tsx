import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { partsOf, sectionOf } from '../engine/revise'
import { api, useApi, uuidv7 } from '../lib/api'
import { t, when } from '../lib/i18n'
import { Rich } from './rich'
import { Act, Button, Card, Chips, Field, Icon, Note, Row, Skeleton, T, useColors } from './ui'

/** The name, what is asked for this part, and what it means as a lasting taste. */
export const quick = (): [string, string, string][] => [[t('أقصر', 'Shorter'), 'اختصره للنص من غير ما تضيع معلومة مهمة', 'اكتب ردود ونتايج مختصرة من غير تطويل'], [t('أطول', 'Longer'), 'وسّعه بشرح أوضح من نفس المعلومات من غير ما تضيف حقايق جديدة', 'اشرح بتفصيل أكتر'], [t('أبسط', 'Simpler'), 'بسّط الكلام لحد مش متخصص', 'اكتب بكلام بسيط لحد مش متخصص'], [t('رسمي', 'Formal'), 'خليه بأسلوب رسمي', 'اكتب النتايج بأسلوب رسمي'], [t('عامية', 'Egyptian'), 'خليه بالعامية المصرية', 'اكتب النتايج بالعامية المصرية'], [t('جدول', 'As a table'), 'حوّله لجدول', 'حط المقارنات والأرقام في جدول']]
/** Changes one part of a result and leaves the rest as it is. Every earlier version stays and can come back. */
export function EditPart({ task, text, onDone }: { task: string; text: string; onDone: () => unknown }) {
  const c = useColors(), [mode, setMode] = useState<'' | 'pick' | 'old'>(''), [at, setAt] = useState(-1), [wish, setWish] = useState(''), [mine, setMine] = useState<string | null>(null), [id, setId] = useState(uuidv7), [busy, setBusy] = useState(false), [error, setError] = useState(''), /** A change that can become the rule from now on. */ [taste, setTaste] = useState(''), [kept, setKept] = useState(false), [seen, setSeen] = useState('')
  const parts = mode === 'pick' ? partsOf(text) : [], span = at >= 0 && parts[at] ? sectionOf(parts, at) : null, old = span ? text.slice(span.from, span.to) : ''
  const close = () => { setMode(''); setAt(-1); setWish(''); setMine(null); setError('') }
  const send = async (body: { text: string } | { wish: string }, lasting = '') => { if (!span) return; setBusy(true); setError(''); try { await api('POST', `/tasks/${task}/part`, { id, from: span.from, old, ...body }); setId(uuidv7()); await onDone(); close(); setTaste(lasting); setKept(false) } catch (e) { setError((e as Error).message) } setBusy(false) }
  const always = async () => { setBusy(true); setError(''); try { await api('POST', '/rules', { id: uuidv7(), text: taste, keys: '' }); setKept(true) } catch (e) { setError((e as Error).message) } setBusy(false) }
  if (!mode) return <><Act icon="create-outline" title={t('عدّل جزء', 'Edit a part')} onPress={() => setMode('pick')} /><Act icon="reader-outline" title={t('المحرر', 'Editor')} onPress={() => router.push(`/edit/${task}`)} /><Act icon="time-outline" title={t('النسخ السابقة', 'Earlier versions')} onPress={() => setMode('old')} />
    {taste ? <Card style={{ width: '100%', gap: 10 }}><T w={500}>{kept ? t('تمام، هيراعيها في كل اللي جاي.', 'Done. It will follow this from now on.') : t('يعمل كده دايماً بعد كده؟', 'Do this from now on?')}</T><T size={14} dim>"{taste}"</T>{error ? <Note bad text={error} /> : null}
      {kept ? null : <Row><Button style={{ flex: 1 }} busy={busy} disabled={busy} title={t('أيوه، دايماً', 'Yes, always')} onPress={always} /><Button kind="soft" disabled={busy} title={t('المرة دي بس', 'Just this once')} onPress={() => setTaste('')} /></Row>}</Card> : null}</>
  if (mode === 'old') return <Versions task={task} seen={seen} setSeen={setSeen} onBack={close} onDone={onDone} />
  return <Card style={{ gap: 12, width: '100%' }}><Row><T w={700} style={{ flex: 1 }}>{span ? t('عدّل الجزء ده', 'Change this part') : t('دوس على الجزء اللي عايز تغيره', 'Tap the part you want to change')}</T><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={close} /></Row>
    {span ? <>
      <View style={{ borderStartWidth: 3, borderColor: c.accent, paddingStart: 12, opacity: busy ? 0.5 : 1 }}><Rich text={old} /></View>
      {mine === null ? <><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{quick().map(([label, w, lasting]) => <Button key={label} kind="soft" disabled={busy} title={label} onPress={() => send({ wish: w }, lasting)} />)}</View>
        <Field multiline label={t('أو قول عايزه إزاي', 'Or say how you want it')} placeholder={t('خلي السعر 5000 وشيل الشرط التاني', 'Make the price 5000 and drop the second term')} value={wish} onChangeText={setWish} maxLength={1000} />
        <Row style={{ flexWrap: 'wrap' }}><Button style={{ flexGrow: 1 }} icon="sparkles" busy={busy} disabled={busy || wish.trim().length < 2} title={t('عدّله', 'Change it')} onPress={() => send({ wish: wish.trim() }, wish.trim().length <= 200 ? wish.trim() : '')} /><Button kind="soft" disabled={busy} title={t('أكتبه بإيدي', 'Write it myself')} onPress={() => setMine(old)} /></Row></>
        : <><Field multiline autoFocus label={t('النص', 'Text')} value={mine} onChangeText={setMine} maxLength={60_000} style={{ minHeight: 140 }} /><Button icon="checkmark" busy={busy} disabled={busy || mine === old} title={mine.trim() ? t('احفظ النص', 'Save the text') : t('شيل الجزء ده', 'Remove this part')} onPress={() => send({ text: mine })} /></>}
      {error ? <Note bad text={error} /> : null}
      <Button kind="soft" icon="arrow-back" disabled={busy} title={t('جزء تاني', 'Another part')} onPress={() => { setAt(-1); setMine(null); setError('') }} />
    </> : parts.map((p, i) => <Pressable key={p.from} accessibilityRole="button" accessibilityLabel={`${t('عدّل', 'Edit')}: ${p.text.replace(/[#*|`]/g, ' ').trim().slice(0, 60)}`} onPress={() => setAt(i)} style={({ pressed }) => ({ borderWidth: 1, borderColor: pressed ? c.accent : c.line, borderRadius: 14, padding: 12, minHeight: 44 })}><View pointerEvents="none"><Rich text={p.text} /></View>{p.kind === 'head' ? <T size={12} dim>{t('العنوان وكل اللي تحته', 'The heading and all under it')}</T> : null}</Pressable>)}
  </Card>
}
function Versions({ task, seen, setSeen, onBack, onDone }: { task: string; seen: string; setSeen: (v: string) => void; onBack: () => void; onDone: () => unknown }) {
  const q = useApi<{ id: string; body: string; note: string; at: number }[]>(`/tasks/${task}/versions`), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const back = async (v: string) => { setBusy(v); setError(''); try { await api('POST', `/tasks/${task}/versions/${v}`, { id: uuidv7() }); await onDone(); onBack() } catch (e) { setError((e as Error).message) } setBusy('') }
  return <Card style={{ gap: 12, width: '100%' }}><Row><T w={700} style={{ flex: 1 }}>{t('النسخ السابقة', 'Earlier versions')}</T><Button kind="soft" title={t('إغلاق', 'Close')} onPress={onBack} /></Row>
    {!q.data ? <Skeleton rows={1} /> : q.data.length ? q.data.map(v => <Card key={v.id} label={`${t('نسخة', 'Version')} ${when(v.at)}`} onPress={() => setSeen(seen === v.id ? '' : v.id)}><Row><Icon name="time-outline" /><View style={{ flex: 1 }}><T size={14}>{when(v.at)}</T><T size={13} dim lines={1}>{t('قبل', 'Before')}: {v.note}</T></View><Icon name={seen === v.id ? 'chevron-up' : 'chevron-down'} /></Row>
      {seen === v.id ? <><Rich text={v.body} /><Button icon="arrow-undo" busy={busy === v.id} disabled={!!busy} title={t('ارجع للنسخة دي', 'Bring this one back')} onPress={() => back(v.id)} /></> : null}</Card>) : <T dim>{t('لسه مفيش تعديلات على النتيجة دي.', 'This result has not been changed yet.')}</T>}
    {error ? <Note bad text={error} /> : null}</Card>
}
