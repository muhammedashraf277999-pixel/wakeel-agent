import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Field, Note, Screen, T } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

type Seen = { title: string; description?: string; body?: string; tools?: { name: string; description: string }[]; hash: string }
export default function Install() {
  const p = JSON.parse(useLocalSearchParams<{ item: string }>().item ?? '{}'), client = useQueryClient()
  const [keys, setKeys] = useState<Record<string, string>>({}), [seen, setSeen] = useState<Seen | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [id] = useState(uuidv7)
  const headers = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
  const item = p.kind === 'own' ? { source: 'own', title: p.title, description: p.description, body: p.body } : p.kind === 'skill' ? { source: 'skill', repo: p.repo, sha: p.sha, path: p.path } : { source: 'mcp', ref: p.ref, title: p.title, version: p.version, url: p.url, headers }
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen copy back title={p.title ?? ''} footer={seen
    ? <Button icon="download-outline" busy={busy} title={t('ثبّت', 'Install')} onPress={() => run(async () => { await api('POST', '/tools', { id, hash: seen.hash, item }); client.invalidateQueries({ queryKey: ['/tools'] }); router.back() })} />
    : <Button busy={busy} disabled={p.headers?.some((h: { name: string; required: boolean }) => h.required && !headers[h.name])} title={t('اعرض ما ستفعله', 'Show what it does')} onPress={() => run(async () => setSeen(await api('POST', '/tools/inspect', item)))} />}>
    {p.description ? <T>{p.description}</T> : null}
    <T size={13} dim style={{ textAlign: 'left', writingDirection: 'ltr' }}>{p.kind === 'own' ? '' : p.url ?? `${p.repo}/${p.path}`}</T>
    {!seen ? p.headers?.map((h: { name: string; description: string }) => <Field key={h.name} ltr secureTextEntry autoCapitalize="none" label={h.name} hint={h.description} value={keys[h.name] ?? ''} onChangeText={v => setKeys(k => ({ ...k, [h.name]: v }))} />) : null}
    {error ? <Note bad text={error} /> : null}
    {seen ? <>
      {seen.tools ? <Note text={t('الأداة هتستأذنك قبل كل استخدام. تقدر تغيّر ده من "أدواتي".', 'It will ask before every use. You can change that under "Mine".')} /> : <T dim>{seen.description}</T>}
      {seen.tools?.map(x => <Card key={x.name}><T w={700}>{x.name}</T><T size={13} dim>{x.description}</T></Card>)}
      {seen.body ? <Card><T size={13} selectable>{seen.body}</T></Card> : null}
    </> : null}
  </Screen>
}
