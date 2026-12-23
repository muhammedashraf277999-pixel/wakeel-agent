import { useState } from 'react'
import Native from '../modules/wakeel-native'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { openFile } from '../lib/transfer'
import { Button, Note } from './ui'

/** Plays a finished video in the phone's own player. */
export function Watch({ id }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  return <><Button icon="play" busy={busy} disabled={busy} title={t('شغّل الفيديو', 'Play the video')} onPress={async () => { setBusy(true); setError(''); try { if (!await Native.watch((await api<{ data: Uint8Array }>('GET', `/files/${id}`)).data)) await openFile(id) } catch (e) { setError((e as Error).message) } setBusy(false) }} />{error ? <Note bad text={error} /> : null}</>
}
