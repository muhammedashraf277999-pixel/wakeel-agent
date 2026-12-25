import { useState } from 'react'
import { Platform } from 'react-native'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { openFile, shareFile } from '../lib/transfer'
import { Button, Card, Icon, Note, Row, T, useColors } from './ui'

/** A file that was made: opened, shared, or sent to the person's own Telegram. */
export function FileCard({ id, name }: { id: string; name: string }) {
  const c = useColors(), telegram = useApi<{ telegram: { linked: boolean } }>('/me').data?.telegram.linked, [busy, setBusy] = useState(''), [error, setError] = useState(''), [sent, setSent] = useState(false)
  const go = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  return <Card style={{ gap: 12 }}><Row><Icon name="document-text-outline" color={c.accent} /><T w={700} style={{ flex: 1 }}>{name}</T></Row>
    <Row style={{ flexWrap: 'wrap' }}><Button style={{ flexGrow: 1 }} icon={Platform.OS === 'web' ? 'download-outline' : 'open-outline'} busy={busy === 'open'} disabled={!!busy} title={Platform.OS === 'web' ? t('نزّل الملف', 'Download file') : t('افتح الملف', 'Open file')} onPress={go('open', () => openFile(id))} />
      {Platform.OS === 'web' ? null : <Button kind="soft" icon="share-social-outline" busy={busy === 'share'} disabled={!!busy} title={t('شاركه أو احفظه', 'Share or save')} onPress={go('share', () => shareFile(id))} />}
      {telegram ? <Button kind="soft" icon={sent ? 'checkmark' : 'paper-plane-outline'} busy={busy === 'send'} disabled={!!busy || sent} title={sent ? t('وصل تيليجرام', 'Sent to Telegram') : t('ابعته على تيليجرام', 'Send to Telegram')} onPress={go('send', async () => { await api('POST', `/files/${id}/telegram`); setSent(true) })} /> : null}</Row>
    {error ? <Note bad text={error} /> : null}</Card>
}
