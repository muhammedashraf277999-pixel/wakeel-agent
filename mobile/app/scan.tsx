import { useState } from 'react'
import { Image } from 'react-native'
import { useAct } from '../components/care'
import { Choose, Result, useFree } from '../components/free'
import { base64 } from '../components/picture'
import { Button, Card, More, Note, Row, Screen, T } from '../components/ui'
import { Words } from '../components/words'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { hasCamera, pickMedia, takePhoto } from '../lib/transfer'

/** A picture in, its words out. */
export default function Scan() {
  const q = useApi<{ can: boolean; ready: boolean; size: number }>('/ocr'), d = q.data, { busy, error, act } = useAct(), [pic, setPic] = useState<Uint8Array | null>(null), [n, setN] = useState(0), [file, setFile] = useState<string[]>([]), free = useFree()
  const take = (data: Uint8Array) => { setPic(data); setN(v => v + 1) }
  const choose = () => act('pick', async () => { const bad = await pickMedia(false, async f => { if (!/\.jpg$/.test(f.name)) throw new Error(t('مش صورة', 'Not a picture')); take(f.data) }); if (bad.length) throw new Error(bad.join('\n')) })
  return <Screen back title={t('نص من صورة', 'Text from a picture')}>
    <T dim>{t('اختار الصورة، ودوس "حوّلها لكلام". لقطة شاشة أو فاتورة أو ورقة، عربي أو إنجليزي.', 'Choose the picture and press "Turn it into text". A screenshot, a receipt or a page, in Arabic or English.')}</T>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    <Row>{hasCamera ? <Button style={{ flex: 1 }} kind={pic ? 'soft' : 'main'} icon="camera" busy={busy === 'cam'} disabled={!!busy} title={t('صوّر', 'Camera')} onPress={() => act('cam', async () => { const p = await takePhoto(); if (p) take(p) })} /> : null}<Button style={{ flex: 1 }} kind={hasCamera || pic ? 'soft' : 'main'} icon="image" busy={busy === 'pick'} disabled={!!busy} title={t('اختار صورة', 'Choose a picture')} onPress={choose} /></Row>
    {pic ? <><Card style={{ padding: 8 }}><Image accessibilityLabel={t('الصورة المختارة', 'The chosen picture')} source={{ uri: `data:image/jpeg;base64,${base64(pic)}` }} resizeMode="contain" style={{ width: '100%', height: 220, borderRadius: 12 }} /></Card>
      <Words key={n} pages={[pic]} title={t('نص من صورة', 'Text from a picture')} /></> : null}
    {d?.ready ? <More title={t('صورة من ملفاتي، أو مسح القارئ', 'A picture from my files, or remove the reader')}>
      <Choose ends={/\.(jpe?g|png|webp)$/i} value={file} onChange={v => { setFile(v); free.clear() }} />
      <Button kind="soft" icon="scan" busy={free.busy} disabled={free.busy || !file.length} title={t('اقرا الكلام', 'Read the words')} onPress={() => free.run('read_file', { name: file[0] })} /><Result of={free} />
      <Button kind="soft" icon="trash-outline" disabled={free.busy} title={t(`امسح ملفات القراءة (${((d.size ?? 0) / 1e6).toFixed(1)} ميجا)`, `Remove the reader (${((d.size ?? 0) / 1e6).toFixed(1)} MB)`)} onPress={() => free.act(async () => { await api('DELETE', '/ocr', undefined); await q.refetch() })} /></More> : null}
  </Screen>
}
