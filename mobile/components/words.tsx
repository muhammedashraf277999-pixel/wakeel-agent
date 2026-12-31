import { useState } from 'react'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { copyText } from '../lib/transfer'
import { Head, useAct } from './care'
import { SaveAs } from './saveas'
import { Act, Acts, Button, Card, Chips, Field, Note, T } from './ui'

/** The words in pictures: read in one press, then corrected, copied or kept as a file. */
export function Words({ pages, title }: { pages: Uint8Array[]; title: string }) {
  const ocr = useApi<{ can: boolean; ready: boolean; size: number }>('/ocr').data, ready = useApi<{ ready: boolean }>('/me').data?.ready, { busy, error, ok, act } = useAct(), [pick, setPick] = useState<'model' | 'device' | null>(null), [text, setText] = useState('')
  const by = pick ?? (ready ? 'model' : 'device'), mb = ((ocr?.size ?? 0) / 1e6).toFixed(1), first = by === 'device' && !!ocr && !ocr.ready
  const read = () => act('read', async () => { if (first) await api('POST', '/ocr', {}); setText((await api<{ text: string }>('POST', '/scan/text', { pages, model: by === 'model' })).text) })
  return <Card style={{ gap: 12 }}><Head icon="text" title={t('الكلام اللي في الصورة', 'The words in the picture')} sub={t('كلام تقدر تعدّله وتنسخه، مش صورة.', 'Text you can edit and copy, not a picture.')} />
    <Chips value={by} onChange={setPick} items={[{ v: 'model', label: t('بالمساعد (أدق)', 'By the assistant (better)') }, { v: 'device', label: t('على الجهاز (مطبوع بس)', 'On the device (print only)') }]} />
    <T size={13} dim>{by === 'model' ? t('الصورة بتتبعت للخدمة اللي موصّلها عندك.', 'The picture goes to the service you connected.') : first ? t(`القارئ بيتحمل مرة واحدة (${mb} ميجا)، وبعدها من غير نت.`, `The reader is downloaded once (${mb} MB), then works offline.`) : t('الصورة ما بتخرجش من جهازك.', 'The picture stays on your device.')}</T>
    {error ? <Note bad text={error} /> : ok ? <Note good text={ok} /> : null}
    <Button icon="scan" busy={busy === 'read'} disabled={!!busy || !pages.length || (by === 'device' && ocr?.can === false)} title={text ? t('اقراها تاني', 'Read it again') : t('حوّلها لكلام', 'Turn it into text')} onPress={read} />
    {text ? <><Field multiline label={t('الكلام', 'The text')} value={text} onChangeText={setText} maxLength={200000} style={{ maxHeight: 420 }} />
      <Acts><Act icon="copy-outline" title={t('انسخ', 'Copy')} onPress={() => act('copy', async () => { await copyText(text); return { text: t('اتنسخ.', 'Copied.') } })} /><SaveAs title={title} text={text} /></Acts></> : null}
  </Card>
}
