import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { openFile, pickAndUpload } from '../lib/transfer'
import { Picture } from './picture'
import { Rich } from './rich'
import { Button, Card, Icon, Note, Row, Skeleton, T, useColors } from './ui'

type Made = { text: string; files: { id: string; name: string; mime: string }[] }
/** A tool that needs no model and no internet, run straight from a screen. */
export function useFree() {
  const client = useQueryClient(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState<Made | null>(null)
  const act = async <R,>(fn: () => Promise<R>) => { setBusy(true); setError(''); try { return await fn() } catch (e) { setError((e as Error).message) } finally { setBusy(false) } }
  return { busy, error, done, act, clear: () => setDone(null), run: (tool: string, args: object, quiet = false) => act(async () => { const r = await api<Made>('POST', '/do', { tool, args }); if (!quiet) setDone(r); if (r.files.length) client.invalidateQueries({ queryKey: ['/files'] }); return r }) }
}
export function Result({ of }: { of: ReturnType<typeof useFree> }) {
  const c = useColors()
  return <>
    {of.error ? <Note bad text={of.error} /> : null}
    {of.done ? <Card style={{ gap: 12 }}><Rich text={of.done.text} />
      {of.done.files.filter(f => f.mime.startsWith('image/')).map(f => <Picture key={f.id} id={f.id} name={f.name} />)}
      {of.done.files.map(f => <Button key={f.id} kind="soft" icon="open-outline" title={`${t('افتح', 'Open')} ${f.name}`} onPress={() => of.act(() => openFile(f.id))} />)}</Card> : null}
  </>
}
/** The person's files of some kinds, in the order they are pressed. */
export function Choose({ ends, value, onChange, many }: { ends: RegExp; value: string[]; onChange: (v: string[]) => void; many?: boolean }) {
  const c = useColors(), client = useQueryClient(), q = useApi<{ id: string; name: string }[]>('/files'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [all, setAll] = useState(false)
  const list = [...new Set((q.data ?? []).map(f => f.name))].filter(n => ends.test(n)), shown = all ? list : list.slice(0, 8)
  const add = async () => { setBusy(true); setError(''); try { const n = await pickAndUpload(); await client.invalidateQueries({ queryKey: ['/files'] }); if (n) { if (ends.test(n)) onChange(many ? [...value, n] : [n]); else setError(t('الملف اترفع، بس نوعه مش مناسب هنا.', 'The file is uploaded, but its kind does not fit here.')) } } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <>
    {q.isLoading ? <Skeleton rows={2} /> : shown.map(n => { const at = value.indexOf(n), on = at >= 0; return <Card key={n} label={n} onPress={() => onChange(on ? value.filter(v => v !== n) : many ? [...value, n] : [n])} style={{ paddingVertical: 12, borderColor: on ? c.accent : c.line }}><Row><Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} color={on ? c.accent : c.dim} /><T w={on ? 700 : 500} lines={1} style={{ flex: 1 }}>{n}</T>{on && many ? <T size={13} w={700} color={c.accent}>{at + 1}</T> : null}</Row></Card> })}
    {list.length > 8 && !all ? <Button kind="soft" title={t(`كل الملفات (${list.length})`, `All files (${list.length})`)} onPress={() => setAll(true)} /> : null}
    {error ? <Note bad text={error} /> : null}
    <Button kind="soft" icon="cloud-upload-outline" busy={busy} disabled={busy} title={t('ملف من الجهاز', 'A file from this device')} onPress={add} />
  </>
}
