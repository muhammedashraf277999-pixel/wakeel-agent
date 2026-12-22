import { useState } from 'react'
import { Pressable } from 'react-native'
import { Button, Card, Empty, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi } from '../../lib/api'
import { t, when } from '../../lib/i18n'
import { openRemoteFile, pickAndUpload } from '../../lib/transfer'

export default function Files() {
  const c = useColors(), q = useApi<{ id: string; name: string; size: number; created_at: string }[]>('/files')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen title={t('ملفاتك', 'Your files')} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading}
    footer={<Button icon="cloud-upload-outline" busy={busy} title={t('ارفع ملف', 'Upload a file')} onPress={() => act(pickAndUpload)} />}>
    <T dim>{t('الوكيل يقدر يقرأ الملفات دي ويضيف عليها: txt, md, csv, json, html, pdf.', 'The agent can read these and add its own: txt, md, csv, json, html, pdf.')}</T>
    {error ? <Note bad text={error} /> : null}
    {q.isLoading ? <Skeleton /> : q.data?.length ? q.data.map(f => <Card key={f.id} label={f.name} onPress={() => act(() => openRemoteFile(f.id, f.name))}><Row>
      <Icon name="document-text-outline" color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{f.name}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={t('حذف الملف', 'Delete file')} hitSlop={12} onPress={() => act(() => api('DELETE', `/files/${f.id}`))}><Icon name="trash-outline" color={c.bad} /></Pressable></Row>
      <T size={13} dim>{Math.max(1, Math.round(f.size / 1024))} KB · {when(f.created_at)}</T></Card>)
      : <Empty icon="folder-open-outline" title={t('مفيش ملفات', 'No files yet')} text={t('ارفع ملف واطلب من الوكيل يلخصه أو يحلله.', 'Upload a file and ask the agent to summarize or analyze it.')} />}
  </Screen>
}
