import { useState } from 'react'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { Button, Card, Field, Icon, Note, Row, T, useColors } from './ui'

type Step = { id: string; name: string | null; status: string; title: string | null; args: string | null }
/** The question of a step that waits for an answer. */
export const question = (s: string | null) => { try { return String(JSON.parse(s ?? '{}').question ?? '') } catch { return '' } }
export const pretty = (s: string | null) => { try { return Object.entries(JSON.parse(s || '{}')).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') } catch { return s ?? '' } }

/** What the agent is waiting for: a question to answer, or a step to allow. */
export function Asks({ steps, onDone }: { steps: Step[]; onDone: () => Promise<unknown> }) {
  const c = useColors(), [busy, setBusy] = useState(''), [reply, setReply] = useState(''), [error, setError] = useState('')
  const act = async (key: string, path: string, body: object) => {
    setBusy(key); setError('')
    try { await api('POST', path, body); setReply(''); await onDone() } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  return <>{steps.filter(s => s.status === 'waiting_approval').map(s => s.name === 'ask_user' ? <Card key={s.id} style={{ borderColor: c.accent, borderWidth: 1.5, gap: 12 }}>
    <Row><Icon name="chatbubble-ellipses" color={c.accent} /><T w={700} style={{ flex: 1 }}>{question(s.args)}</T></Row>
    <Field label={t('ردك', 'Your answer')} multiline maxLength={4000} value={reply} onChangeText={setReply} />
    <Row><Button style={{ flex: 1 }} title={t('ابعت الرد', 'Send answer')} busy={busy === s.id} disabled={!!busy || !reply.trim()} onPress={() => act(s.id, `/steps/${s.id}/answer`, { text: reply.trim() })} />
      <Button style={{ flex: 1 }} kind="soft" title={t('كمّل من غيري', 'Decide for me')} disabled={!!busy} onPress={() => act(`${s.id}s`, `/steps/${s.id}`, { approve: true })} /></Row>
  </Card> : <Card key={s.id} style={{ borderColor: c.warn, borderWidth: 1.5 }}>
    <T w={700}>{t('الوكيل عايز يستخدم', 'The agent wants to use')}: {s.title}</T>
    <T dim selectable>{pretty(s.args)}</T>
    <Row><Button style={{ flex: 1 }} title={t('موافق', 'Allow')} busy={busy === s.id} disabled={!!busy} onPress={() => act(s.id, `/steps/${s.id}`, { approve: true })} />
      <Button style={{ flex: 1 }} kind="bad" title={t('ارفض', 'Refuse')} disabled={!!busy} onPress={() => act(`${s.id}n`, `/steps/${s.id}`, { approve: false })} /></Row>
  </Card>)}{error ? <Note bad text={error} /> : null}</>
}
