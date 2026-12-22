import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

/** Everything the agents know about the person, which they can add to, correct and erase. */
export default function Memory() {
  const c = useColors(), q = useApi<{ id: string; text: string }[]>('/memories'), [edit, setEdit] = useState<{ id: string; text: string } | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = () => act('save', async () => { await api('POST', '/memories', { id: edit!.id, text: edit!.text.trim() }); setEdit(null) })
  return <Screen back title={t('ذاكرتك', 'What it remembers')} onRefresh={() => q.refetch()} footer={edit ? <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || edit.text.trim().length < 2} title={t('احفظ', 'Save')} onPress={save} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setEdit(null)} /></Row> : <Button icon="add" title={t('ضيف معلومة', 'Add something')} onPress={() => setEdit({ id: uuidv7(), text: '' })} />}>
    <T dim>{t('كل وكلائك بيشوفوا المعلومات دي في أي محادثة. اللي تمسحه من هنا بيتنسى فوراً.', 'All your agents see this in every chat. What you erase here is forgotten at once.')}</T>
    {error ? <Note bad text={error} /> : null}
    {edit ? <Field multiline autoFocus label={t('المعلومة', 'What to remember')} placeholder={t('مثال: بحب الردود قصيرة، وشغلي محاسب', 'Example: I like short answers and I work as an accountant')} value={edit.text} maxLength={500} onChangeText={text => setEdit({ ...edit, text })} /> : null}
    {q.isLoading ? <Skeleton /> : q.data?.length ? <>{q.data.map(m => <Card key={m.id}><Row style={{ alignItems: 'flex-start' }}><Icon name="bookmark" color={c.accent} /><View style={{ flex: 1 }}><T>{m.text}</T></View></Row>
      <Row><Button style={{ flex: 1 }} kind="soft" title={t('تعديل', 'Edit')} disabled={!!busy} onPress={() => setEdit(m)} /><Button style={{ flex: 1 }} kind="bad" busy={busy === m.id} disabled={!!busy} title={t('انسى', 'Forget')} onPress={() => act(m.id, () => api('DELETE', `/memories/${m.id}`))} /></Row></Card>)}
      <Button kind="bad" icon="trash" busy={busy === 'all'} disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني يمسح الكل', 'Sure? Tap again to erase everything') : t('انسى كل حاجة', 'Forget everything')} onPress={() => (sure ? act('all', async () => { await api('DELETE', '/memories'); setSure(false) }) : setSure(true))} /></>
      : edit ? null : <Empty icon="bookmark-outline" title={t('لسه مش فاكر حاجة', 'Nothing yet')} text={t('قول للوكيل "افتكر إني..." أو ضيف من هنا.', 'Tell the agent "remember that I..." or add it here.')} />}
  </Screen>
}
