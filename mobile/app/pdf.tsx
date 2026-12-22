import { useState } from 'react'
import { Choose, Result, useFree } from '../components/free'
import { Button, Chips, Field, Screen, T } from '../components/ui'
import { t } from '../lib/i18n'

type Do = 'merge' | 'extract' | 'split' | 'convert'
const PDF = /\.pdf$/i, JOIN = /\.(pdf|jpe?g|png)$/i, ANY = /\.(pdf|docx|xlsx|pptx|txt|md|csv|jpe?g|png)$/i
/** PDF work done on the device itself: nothing is uploaded and no model is used. */
export default function Pdf() {
  const [what, setWhat] = useState<Do>('merge'), [files, setFiles] = useState<string[]>([]), [pages, setPages] = useState(''), [to, setTo] = useState('pdf'), free = useFree(), many = what === 'merge'
  const from = files[0]?.split('.').at(-1)?.toLowerCase(), kinds = ['pdf', ...(/^(jpe?g|png)$/.test(from ?? '') ? [] : ['docx', 'txt'])].filter(k => k !== from), kind = kinds.includes(to) ? to : kinds[0]
  const ready = many ? files.length > 1 || (files.length === 1 && !PDF.test(files[0])) : files.length === 1 && (what !== 'extract' || !!pages.trim())
  return <Screen back title={t('أدوات PDF', 'PDF tools')} footer={<Button icon="checkmark" busy={free.busy} disabled={free.busy || !ready} title={{ merge: t('ادمجهم', 'Merge'), extract: t('خد الصفحات دي', 'Take these pages'), split: t('قسّمه', 'Split it'), convert: t('حوّله', 'Convert it') }[what]} onPress={() => free.run('pdf_tools', { action: what, files, ...(what === 'extract' ? { pages } : what === 'convert' ? { to: kind } : {}) })} />}>
    <T dim>{t('كله على جهازك: من غير إنترنت ومن غير نموذج.', 'All on your device: no internet and no model.')}</T>
    <Chips value={what} onChange={v => { setWhat(v); setFiles([]); free.clear() }} items={[{ v: 'merge', label: t('دمج', 'Merge') }, { v: 'extract', label: t('صفحات معينة', 'Some pages') }, { v: 'split', label: t('كل صفحة ملف', 'One file a page') }, { v: 'convert', label: t('تحويل', 'Convert') }]} />
    <T w={500} size={14}>{many ? t('اختار الملفات والصور بالترتيب', 'Choose files and pictures in order') : t('اختار الملف', 'Choose the file')}</T>
    <Choose key={what} many={many} ends={many ? JOIN : what === 'convert' ? ANY : PDF} value={files} onChange={v => { setFiles(v); free.clear() }} />
    {what === 'extract' ? <Field ltr label={t('الصفحات', 'Pages')} hint={t('الترتيب اللي تكتبه هو اللي هيطلع', 'They come out in the order you write')} placeholder="1-3,7" value={pages} onChangeText={setPages} maxLength={200} /> : null}
    {what === 'convert' && files.length ? <><T w={500} size={14}>{t('حوّله لنوع', 'Convert to')}</T><Chips value={kind} onChange={setTo} items={kinds.map(v => ({ v, label: { pdf: 'PDF', docx: 'Word', txt: t('نص', 'Text') }[v]! }))} /></> : null}
    <Result of={free} />
  </Screen>
}
