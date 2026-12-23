import { useState } from 'react'
import { Choose, Result, useFree } from '../components/free'
import { Button, Card, Note, Screen, Skeleton, T } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'

/** The words of a picture, read on the device once its reader has been downloaded. */
export default function Scan() {
  const q = useApi<{ can: boolean; ready: boolean; size: number }>('/ocr'), d = q.data, [file, setFile] = useState<string[]>([]), free = useFree(), mb = ((d?.size ?? 0) / 1e6).toFixed(1)
  const change = (method: 'POST' | 'DELETE') => free.act(async () => { await api(method, '/ocr', method === 'POST' ? {} : undefined); await q.refetch() })
  return <Screen back title={t('نص من صورة', 'Text from a picture')} footer={d?.ready ? <Button icon="scan" busy={free.busy} disabled={free.busy || !file.length} title={t('اقرا الكلام', 'Read the words')} onPress={() => free.run('read_file', { name: file[0] })} /> : undefined}>
    <T dim>{t('بيقرا العربي والإنجليزي من الفواتير والورق المطبوع، على جهازك ومن غير إنترنت ولا نموذج. خط الإيد والصور المهزوزة محتاجين نموذج بيشوف زي Gemini.', 'It reads Arabic and English from receipts and printed paper, on your device with no internet and no model. Handwriting and blurred pictures need a model that sees, such as Gemini.')}</T>
    {q.error ? <Note bad text={q.error.message} /> : null}
    {!d ? q.error ? null : <Skeleton rows={2} /> : !d.can ? <Note bad text={t('مش متاحة على الجهاز ده', 'Not available on this device')} /> : !d.ready ? <Card style={{ gap: 12 }}>
      <T w={700}>{t('تتحمل مرة واحدة', 'Downloaded once')}</T><T size={14}>{t(`حجمها ${mb} ميجا، مجانية، وبعدها تشتغل من غير نت.`, `${mb} MB, free, and works without internet afterwards.`)}</T>
      <Button icon="cloud-download-outline" busy={free.busy} disabled={free.busy} title={t(`حمّل (${mb} ميجا)`, `Download (${mb} MB)`)} onPress={() => change('POST')} /></Card> : <>
      <Choose ends={/\.(jpe?g|png|webp)$/i} value={file} onChange={v => { setFile(v); free.clear() }} />
    </>}
    <Result of={free} />
    {d?.ready ? <Button kind="soft" icon="trash-outline" disabled={free.busy} title={t(`امسح ملفات القراءة (${mb} ميجا)`, `Remove the reader (${mb} MB)`)} onPress={() => change('DELETE')} /> : null}
  </Screen>
}
