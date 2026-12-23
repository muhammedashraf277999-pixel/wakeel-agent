import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

type Rule = { id: string; text: string; keys: string; said: string | null }
/** What it worked out from the person's own replies and corrections. */
function Learned() {
  const c = useColors(), q = useApi<{ on: boolean; rules: Rule[] }>('/rules'), [edit, setEdit] = useState<Rule | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), d = q.data
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy(false) }
  if (!d) return q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={1} />
  return <>
    <Row><T w={700} style={{ flex: 1 }}>{t('اتعلمه منك', 'Learned from you')}</T></Row>
    <T dim size={14}>{t('بيتعلم من كلامك وتصحيحاتك انت بس، مش من المواقع ولا الملفات، وبيستخدم اللي اتعلمه في الطلبات المناسبة. كله محفوظ على جهازك، ومش بيغير الصلاحيات ولا الموافقات.', 'It learns only from your own words and corrections, never from sites or files, and uses them where they fit. All of it stays on your device and never changes permissions.')}</T>
    <Chips value={d.on ? 1 : 0} onChange={v => act(() => api('POST', '/learn', { on: !!v }))} items={[{ v: 1, label: t('التعلم شغال', 'Learning is on') }, { v: 0, label: t('التعلم مقفول', 'Learning is off') }]} />
    {error ? <Note bad text={error} /> : null}
    {d.rules.map(r => edit?.id === r.id ? <Card key={r.id} style={{ gap: 12 }}><Field multiline autoFocus label={t('اللي اتعلمه', 'What it learned')} value={edit.text} maxLength={300} onChangeText={text => setEdit({ ...edit, text })} />
      <Row><Button style={{ flex: 1 }} busy={busy} disabled={busy || edit.text.trim().length < 4} title={t('احفظ التعديل', 'Save the change')} onPress={() => act(async () => { await api('POST', '/rules', { id: r.id, text: edit.text.trim(), keys: r.keys }); setEdit(null) })} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row></Card>
      : <Card key={r.id}><Row style={{ alignItems: 'flex-start' }}><Icon name="school" color={c.accent} /><View style={{ flex: 1 }}><T>{r.text}</T>{r.said ? <T size={13} dim lines={2}>{t('من كلامك', 'You said')}: "{r.said}"</T> : null}</View></Row>
        <Row><Button style={{ flex: 1 }} kind="soft" title={t('عدّل', 'Change')} disabled={busy} onPress={() => setEdit(r)} /><Button style={{ flex: 1 }} kind="bad" title={t('امسحه', 'Erase')} disabled={busy} onPress={() => act(() => api('DELETE', `/rules/${r.id}`))} /></Row></Card>)}
    {d.rules.length > 1 ? <Button kind="bad" icon="trash" disabled={busy} title={sure ? t('متأكد؟ دوس تاني يمسح اللي اتعلمه', 'Sure? Tap again to erase what it learned') : t('امسح كل اللي اتعلمه', 'Erase all it learned')} onPress={() => (sure ? act(async () => { await api('DELETE', '/rules'); setSure(false) }) : setSure(true))} /> : null}
    {d.rules.length ? null : <T size={14} dim>{d.on ? t('لسه ما اتعلمش حاجة. صححه أو قوله بتحب الشغل إزاي وهيفتكر.', 'Nothing learned yet. Correct it or say how you like the work, and it will remember.') : t('مقفول: مش هيتعلم حاجة جديدة، ومش هيستخدم اللي فات.', 'Off: nothing new is learned and the old is not used.')}</T>}
  </>
}
/** Everything the agents know about the person, which they can add to, correct and erase. */
export default function Memory() {
  const c = useColors(), q = useApi<{ id: string; text: string }[]>('/memories'), [edit, setEdit] = useState<{ id: string; text: string } | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = () => act('save', async () => { await api('POST', '/memories', { id: edit!.id, text: edit!.text.trim() }); setEdit(null) })
  return <Screen back title={t('ذاكرتك', 'What it remembers')} onRefresh={() => q.refetch()} footer={edit ? <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || edit.text.trim().length < 2} title={t('احفظ', 'Save')} onPress={save} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row> : <Button icon="add" title={t('ضيف معلومة', 'Add something')} onPress={() => setEdit({ id: uuidv7(), text: '' })} />}>
    <T dim>{t('كل وكلائك بيشوفوا المعلومات دي في أي محادثة. اللي تمسحه من هنا بيتنسى فوراً.', 'All your agents see this in every chat. What you erase here is forgotten at once.')}</T>
    {error ? <Note bad text={error} /> : null}
    {edit ? <Field multiline autoFocus label={t('المعلومة', 'What to remember')} placeholder={t('مثال: بحب الردود قصيرة، وشغلي محاسب', 'Example: I like short answers and I work as an accountant')} value={edit.text} maxLength={500} onChangeText={text => setEdit({ ...edit, text })} /> : null}
    <Learned />
    <T w={700}>{t('معلومات عنك', 'About you')}</T>
    {q.isLoading ? <Skeleton /> : q.data?.length ? <>{q.data.map(m => <Card key={m.id}><Row style={{ alignItems: 'flex-start' }}><Icon name="bookmark" color={c.accent} /><View style={{ flex: 1 }}><T>{m.text}</T></View></Row>
      <Row><Button style={{ flex: 1 }} kind="soft" title={t('تعديل', 'Edit')} disabled={!!busy} onPress={() => setEdit(m)} /><Button style={{ flex: 1 }} kind="bad" busy={busy === m.id} disabled={!!busy} title={t('انسى', 'Forget')} onPress={() => act(m.id, () => api('DELETE', `/memories/${m.id}`))} /></Row></Card>)}
      <Button kind="bad" icon="trash" busy={busy === 'all'} disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني يمسح الكل', 'Sure? Tap again to erase everything') : t('انسى كل حاجة', 'Forget everything')} onPress={() => (sure ? act('all', async () => { await api('DELETE', '/memories'); setSure(false) }) : setSure(true))} /></>
      : edit ? null : <Empty icon="bookmark-outline" title={t('لسه مش فاكر حاجة', 'Nothing yet')} text={t('قول للوكيل "افتكر إني..." أو ضيف من هنا.', 'Tell the agent "remember that I..." or add it here.')} />}
  </Screen>
}
