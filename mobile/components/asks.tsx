import { useState } from 'react'
import { View } from 'react-native'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { Button, Card, Chips, Field, Icon, Note, Row, T, useColors } from './ui'

type Step = { id: string; name: string | null; status: string; title: string | null; args: string | null }
type Plan = { questions: { q: string; options: string[] }[]; steps: string[] }
/** Steps that wait for words, not for a yes. */
export const asksWords = (name: string | null) => name === 'ask_user' || name === 'agree_plan'
/** The question of a step that waits for an answer. */
export const question = (s: string | null) => { try { const a = JSON.parse(s ?? '{}'); return a.steps ? `${(a as Plan).questions.map(x => x.q).join('\n')}\n${t('الخطة', 'The plan')}: ${(a as Plan).steps.join('. ')}` : String(a.question ?? '') } catch { return '' } }
export const pretty = (s: string | null) => { try { return Object.entries(JSON.parse(s || '{}')).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') } catch { return s ?? '' } }

/** Two or three questions and the plan, which the person changes before a big task starts. */
function PlanCard({ plan, busy, onStart, onSkip }: { plan: Plan; busy: '' | 'start' | 'skip' | 'other'; onStart: (text: string) => void; onSkip: () => void }) {
  const c = useColors(), [said, setSaid] = useState<string[]>(() => plan.questions.map(() => '')), [steps, setSteps] = useState(plan.steps.join('\n')), put = (i: number, v: string) => setSaid(l => l.map((x, n) => (n === i ? v : x)))
  const start = () => { const list = steps.split('\n').map(s => s.trim()).filter(Boolean); onStart([...plan.questions.flatMap((x, i) => (said[i].trim() ? [`${x.q}\n${said[i].trim()}`] : [])), `الخطة:\n${list.map((s, i) => `${i + 1}) ${s}`).join('\n')}`].join('\n\n').slice(0, 4000)) }
  return <Card style={{ borderColor: c.accent, borderWidth: 1.5, gap: 14 }}>
    <Row><Icon name="list" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('قبل ما أبدأ', 'Before I start')}</T></Row>
    {plan.questions.map((x, i) => <View key={i} style={{ gap: 8 }}><T w={500}>{x.q}</T>
      {x.options.length ? <Chips value={said[i]} onChange={v => put(i, v === said[i] ? '' : v)} items={x.options.map(o => ({ v: o, label: o }))} /> : null}
      <Field label={x.options.length ? t('أو اكتب ردك', 'Or write your answer') : t('ردك', 'Your answer')} value={said[i]} maxLength={500} onChangeText={v => put(i, v)} /></View>)}
    <Field multiline label={t('الخطة: عدّل أو امسح أو زوّد سطر', 'The plan: change, delete or add a line')} value={steps} maxLength={2400} onChangeText={setSteps} />
    <Button icon="play" title={t('ابدأ بالخطة دي', 'Start with this plan')} busy={busy === 'start'} disabled={!!busy || !steps.trim()} onPress={start} />
    <Button kind="soft" title={t('ابدأ على طول من غير ردود', 'Start now without answers')} busy={busy === 'skip'} disabled={!!busy} onPress={onSkip} />
  </Card>
}
const foldersIn = (s: string | null): string[] | null => { try { const l = JSON.parse(s ?? '').folders; return Array.isArray(l) && l.length ? l.map(f => String(f.name)) : null } catch { return null } }
/** The folders the agent proposes for the mail. The person renames them or empties a name to leave one out. */
function FolderCard({ title, folders, busy, onYes, onNo }: { title: string; folders: string[]; busy: '' | 'yes' | 'no' | 'other'; onYes: (names: string[]) => void; onNo: () => void }) {
  const c = useColors(), [names, setNames] = useState(folders)
  return <Card style={{ borderColor: c.accent, borderWidth: 1.5, gap: 12 }}>
    <Row><Icon name="mail" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('الفولدرات المقترحة', 'Proposed folders')}</T></Row>
    <T selectable>{title}</T>
    <T dim>{t('غيّر أي اسم، أو امسحه لو مش عايز الفولدر ده.', 'Change any name, or clear it to leave that folder out.')}</T>
    {names.map((n, i) => <Field key={i} label={folders[i]} value={n} maxLength={40} onChangeText={v => setNames(l => l.map((x, k) => (k === i ? v : x)))} />)}
    <Row><Button style={{ flex: 1 }} icon="checkmark" title={t('رتبهم', 'Sort them')} busy={busy === 'yes'} disabled={!!busy || !names.some(n => n.trim())} onPress={() => onYes(names)} />
      <Button style={{ flex: 1 }} kind="bad" title={t('ارفض', 'Refuse')} busy={busy === 'no'} disabled={!!busy} onPress={onNo} /></Row>
  </Card>
}
const planOf = (s: string | null): Plan | null => { try { const p = JSON.parse(s ?? ''); return Array.isArray(p.steps) && Array.isArray(p.questions) ? p : null } catch { return null } }

/** What the agent is waiting for: a question to answer, or a step to allow. */
export function Asks({ steps, onDone }: { steps: Step[]; onDone: () => Promise<unknown> }) {
  const c = useColors(), [busy, setBusy] = useState(''), [reply, setReply] = useState(''), [error, setError] = useState('')
  const act = async (key: string, path: string, body: object) => {
    setBusy(key); setError('')
    try { await api('POST', path, body); setReply(''); await onDone() } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  return <>{steps.filter(s => s.status === 'waiting_approval').map(s => s.name === 'agree_plan' && planOf(s.args) ? <PlanCard key={s.id} plan={planOf(s.args)!} busy={busy === s.id ? 'start' : busy === `${s.id}s` ? 'skip' : busy ? 'other' : ''}
    onStart={text => act(s.id, `/steps/${s.id}/answer`, { text })} onSkip={() => act(`${s.id}s`, `/steps/${s.id}`, { approve: true })} /> : asksWords(s.name) ? <Card key={s.id} style={{ borderColor: c.accent, borderWidth: 1.5, gap: 12 }}>
    <Row><Icon name="chatbubble-ellipses" color={c.accent} /><T w={700} style={{ flex: 1 }}>{question(s.args)}</T></Row>
    <Field label={t('ردك', 'Your answer')} multiline maxLength={4000} value={reply} onChangeText={setReply} />
    <Row><Button style={{ flex: 1 }} title={t('ابعت الرد', 'Send answer')} busy={busy === s.id} disabled={!!busy || !reply.trim()} onPress={() => act(s.id, `/steps/${s.id}/answer`, { text: reply.trim() })} />
      <Button style={{ flex: 1 }} kind="soft" title={t('كمّل من غيري', 'Decide for me')} disabled={!!busy} onPress={() => act(`${s.id}s`, `/steps/${s.id}`, { approve: true })} /></Row>
  </Card> : s.name === 'sort_email' && foldersIn(s.args) ? <FolderCard key={s.id} title={s.title ?? ''} folders={foldersIn(s.args)!} busy={busy === s.id ? 'yes' : busy === `${s.id}n` ? 'no' : busy ? 'other' : ''}
    onYes={names => act(s.id, `/steps/${s.id}`, { approve: true, names })} onNo={() => act(`${s.id}n`, `/steps/${s.id}`, { approve: false })} /> : <Card key={s.id} style={{ borderColor: c.warn, borderWidth: 1.5 }}>
    <T w={700}>{t('الوكيل عايز يستخدم', 'The agent wants to use')}: {s.title}</T>
    <T dim selectable>{pretty(s.args)}</T>
    <Row><Button style={{ flex: 1 }} title={t('موافق', 'Allow')} busy={busy === s.id} disabled={!!busy} onPress={() => act(s.id, `/steps/${s.id}`, { approve: true })} />
      <Button style={{ flex: 1 }} kind="bad" title={t('ارفض', 'Refuse')} disabled={!!busy} onPress={() => act(`${s.id}n`, `/steps/${s.id}`, { approve: false })} /></Row>
  </Card>)}{error ? <Note bad text={error} /> : null}</>
}
