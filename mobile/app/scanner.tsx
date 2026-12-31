import { useState } from 'react'
import { Image, ScrollView, View } from 'react-native'
import { Head } from '../components/care'
import { Words } from '../components/words'
import { base64 } from '../components/picture'
import { Button, Card, Chips, Empty, Field, Icon, Note, Press, Row, Screen, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { hasCamera, openFile, pickMedia, takePhoto } from '../lib/transfer'

type Page = { id: string; raw: Uint8Array; data: Uint8Array; uri: string }
const clean = async (id: string, raw: Uint8Array, mono: boolean): Promise<Page> => { const { data } = await api<{ data: Uint8Array }>('POST', '/scan/page', { data: raw, mono }); return { id, raw, data, uri: `data:image/jpeg;base64,${base64(data)}` } }
/** Paper photographed page by page, then one PDF or an Excel sheet. */
export default function Scanner() {
  const c = useColors(), ocr = useApi<{ can: boolean; ready: boolean }>('/ocr'), [pages, setPages] = useState<Page[]>([]), [mono, setMono] = useState(1), [name, setName] = useState(''), [by, setBy] = useState<'device' | 'model'>('device'), [busy, setBusy] = useState(''), [error, setError] = useState(''), [made, setMade] = useState<{ id: string; name: string; rows?: string[][] } | null>(null)
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const add = async (raw: Uint8Array) => { const p = await clean(uuidv7(), raw, !!mono); setMade(null); setPages(l => [...l, p].slice(0, 40)) }
  const move = (i: number) => setPages(l => l.map((p, j) => (j === i - 1 ? l[i] : j === i ? l[i - 1] : p)))
  const title = name.trim() || t(`مستند ${new Date().toISOString().slice(0, 10)}`, `Scan ${new Date().toISOString().slice(0, 10)}`)
  const save = (kind: 'pdf' | 'excel') => act(kind, async () => { setMade(null); setMade(await api('POST', `/scan/${kind}`, { id: uuidv7(), name: title, pages: pages.map(p => p.data), ...(kind === 'excel' ? { model: by === 'model' } : {}) })) })
  return <Screen back title={t('ماسح الورق', 'Document scanner')} footer={<Row>{hasCamera ? <Button style={{ flex: 1 }} icon="camera" busy={busy === 'cam'} disabled={!!busy || pages.length >= 40} title={pages.length ? t('صفحة كمان', 'Another page') : t('صوّر الورقة', 'Photograph the page')} onPress={act('cam', async () => { const d = await takePhoto(); if (d) await add(d) })} /> : null}
    <Button style={{ flex: 1 }} kind={hasCamera ? 'soft' : 'main'} icon="images" busy={busy === 'pick'} disabled={!!busy || pages.length >= 40} title={t('اختار صور', 'Choose pictures')} onPress={act('pick', async () => { const bad = await pickMedia(true, f => (/\.jpg$/.test(f.name) ? add(f.data) : Promise.reject(new Error(t('مش صورة', 'Not a picture'))))); if (bad.length) setError(bad.join('\n')) })} /></Row>}>
    <T dim>{t('صوّر الورق صفحة صفحة، وخد الكلام اللي فيه، أو PDF واحد متنضّف، أو جدول إكسل.', 'Photograph paper page by page, then take its text, one clean PDF, or an Excel sheet.')}</T>
    {error ? <Note bad text={error} /> : null}
    {made ? <Card style={{ gap: 12 }}><Row><Icon name="checkmark-circle" color={c.accent} /><T w={700} style={{ flex: 1 }}>{made.name}</T></Row>
      {made.rows ? <><View style={{ gap: 4 }}>{made.rows.map((r, i) => <T key={i} size={13} lines={1}>{r.join('  |  ')}</T>)}</View><T size={13} dim>{t('راجع الأرقام على الورقة قبل ما تعتمد عليها.', 'Check the numbers against the paper before you rely on them.')}</T></> : null}
      <Button kind="soft" icon="open-outline" title={t('افتح الملف', 'Open the file')} onPress={act('open', () => openFile(made.id))} /></Card> : null}
    <Chips value={mono} onChange={v => { if (!busy) { setMono(v); void act('mono', async () => setPages(await Promise.all(pages.map(p => clean(p.id, p.raw, !!v)))))() } }} items={[{ v: 1, label: t('أبيض وأسود', 'Black and white') }, { v: 0, label: t('بالألوان', 'In color') }]} />
    {pages.length ? <><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>{pages.map((p, i) => <Card key={p.id} style={{ padding: 8, width: 168 }}><Image accessibilityLabel={t(`صفحة ${i + 1}`, `Page ${i + 1}`)} source={{ uri: p.uri }} resizeMode="contain" style={{ width: '100%', height: 200, borderRadius: 12, backgroundColor: '#FFFFFF' }} />
      <Row style={{ justifyContent: 'space-between' }}><T size={13} w={700}>{i + 1}</T>{i ? <Press accessibilityRole="button" accessibilityLabel={t(`قدّم صفحة ${i + 1}`, `Move page ${i + 1} earlier`)} disabled={!!busy} onPress={() => move(i)} style={{ padding: 8 }}><Icon name="swap-horizontal" color={c.accent} /></Press> : null}<Press accessibilityRole="button" accessibilityLabel={t(`شيل صفحة ${i + 1}`, `Remove page ${i + 1}`)} disabled={!!busy} onPress={() => setPages(l => l.filter(x => x.id !== p.id))} style={{ padding: 8 }}><Icon name="trash-outline" color={c.bad} /></Press></Row></Card>)}</ScrollView>
      <Words key={pages.map(p => p.id).join()} pages={pages.map(p => p.raw)} title={title} />
      <Card style={{ gap: 12 }}><Head icon="document" title={t('أو ملف بالصور نفسها', 'Or a file of the pictures')} sub={t('PDF فيه الصفحات صور، مش كلام.', 'A PDF that holds the pages as pictures, not text.')} />
        <Field label={t('اسم الملف', 'File name')} placeholder={title} value={name} onChangeText={setName} maxLength={80} />
        <Button icon="document" busy={busy === 'pdf'} disabled={!!busy} kind="soft" title={t('اعمل PDF', 'Make a PDF')} onPress={save('pdf')} />
        <T w={500} size={14}>{t('أو طلّع الجدول إكسل، والقراءة تكون:', 'Or take the table to Excel, read:')}</T>
        <Chips value={by} onChange={setBy} items={[{ v: 'device', label: t('على الجهاز (مطبوع بس)', 'On the device (print only)') }, { v: 'model', label: t('بالمساعد (أدق)', 'By the assistant (better)') }]} />
        {by === 'model' ? <T size={13} dim>{t('الصور بتتبعت للخدمة اللي موصّلها عندك.', 'The pictures go to the service you connected.')}</T> : null}
        {by === 'device' && ocr.data && !ocr.data.ready ? <Button kind="soft" icon="cloud-download-outline" title={t('حمّل قارئ الكلام الأول', 'Download the reader first')} busy={busy === 'get'} disabled={!!busy} onPress={act('get', async () => { await api('POST', '/ocr', {}); await ocr.refetch() })} />
          : <Button kind="soft" icon="grid" busy={busy === 'excel'} disabled={!!busy || pages.length > 20} title={pages.length > 20 ? t('إكسل لحد 20 صفحة', 'Excel takes up to 20 pages') : t('اعمل إكسل', 'Make an Excel file')} onPress={save('excel')} />}</Card></>
      : busy ? null : <Empty icon="scan-outline" title={t('لسه مفيش صفحات', 'No pages yet')} text={t('حط الورقة على سطح غامق ونوره كويس، وخليها مالية الصورة.', 'Lay the page on a dark, well-lit surface and let it fill the picture.')} />}
  </Screen>
}
