import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Chips, Field, Note, Screen, T, Tile, Tiles } from '../../components/ui'
import { asFile, Kinds, type Kind } from '../../components/saveas'
import { startChat } from '../../lib/ask'
import { t } from '../../lib/i18n'
import { opened } from '../../lib/recent'
import { sections } from '../../lib/tools'

/** One part of the app: say what you want in it, or open one of its tools. */
export default function SectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), s = sections().find(x => x.id === id), [pick, setPick] = useState(0), [text, setText] = useState(''), [kind, setKind] = useState<Kind>(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  if (!s) return <Redirect href="/tools" />
  const start = s.starts[pick], go = async () => { setBusy(true); setError(''); try { await startChat(`${start.want}\n\n${text.trim()}${asFile(kind)}`, `${start.label}: ${text.trim()}`, { typed: true }); setText('') } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={s.title}>
    <T dim>{s.about}</T>
    <Card style={{ gap: 12 }}><Chips value={pick} onChange={setPick} items={s.starts.map((x, v) => ({ v, label: x.label }))} />
      <Field multiline label={t('الموضوع', 'Subject')} placeholder={start.hint} value={text} onChangeText={setText} maxLength={4000} />
      <Kinds value={kind} onChange={setKind} />
      {error ? <Note bad text={error} /> : null}
      <Button icon="sparkles" busy={busy} disabled={busy || text.trim().length < 3} title={t('ابدأ', 'Start')} onPress={go} /></Card>
    {s.lists.map(l => <Tiles key={l.title} title={l.title}>{l.list.map(([icon, label, to]) => <Tile key={to} icon={icon} label={label} onPress={() => { opened(to); if (to === '/events') router.navigate(to); else router.push(to) }} />)}</Tiles>)}
  </Screen>
}
