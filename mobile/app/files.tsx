import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'
import { router } from 'expo-router'
import { startChat } from '../lib/ask'
import { openFile, pickAndUpload } from '../lib/transfer'

/** What makes sense for this kind of file, as the message that asks for it. */
const doable = (f: { name: string; mime: string }): [string, string][] => {
  const media = /^(video|audio)\//.test(f.mime), image = f.mime.startsWith('image/'), table = f.mime.includes('spreadsheet') || /\.csv$/i.test(f.name), n = f.name
  if (f.mime === 'application/zip') return [[t('إيه اللي جواه؟', 'What is inside?'), t(`افتح الملف ${n} وقول لي جواه إيه.`, `Open ${n} and tell me what is inside.`)]]
  return [
    ...(table ? [[t('حلله وارسمه', 'Analyze and chart'), t(`حلل الجدول ${n}: احسب أهم الأرقام وارسم أوضح رسم ليها، وقول لي أهم 3 ملاحظات.`, `Analyze the table ${n}: compute the main numbers, draw the clearest chart, and give the 3 main findings.`)] as [string, string]] : []),
    ...(image ? [[t('بياناتها إكسل', 'Data to Excel'), t(`طلّع كل البيانات اللي في الصورة ${n} في جدول، وهاتها ملف Excel.`, `Take all the data in the picture ${n} into a table and give it to me as an Excel file.`)], [t('حسّنها', 'Enhance'), t(`حسّن الصورة ${n} ووضّحها وهاتهالي.`, `Make the picture ${n} clearer and give it back to me.`)], [t('ابحث عنها', 'Search it'), t(`شوف إيه اللي في الصورة ${n} وابحث عنه على النت، وهات أهم المعلومات بالروابط.`, `See what is in the picture ${n}, search the web for it and give me the main facts with links.`)], [t('طلع النص اللي فيه', 'Get its text'), t(`اقرا النص اللي في الصورة ${n} واكتبهولي زي ما هو.`, `Read the text in the picture ${n} and write it out as it is.`)]] as [string, string][] : []),
    [t('لخصه', 'Summarize'), t(`لخص لي الملف ${n} بأهم نقاطه وأرقامه.`, `Summarize the file ${n} with its key points and numbers.`)],
    ...(media ? [] : [[t('ترجمه عربي', 'To Arabic'), t(`ترجم الملف ${n} كله للعربي وهاته ملف.`, `Translate the whole file ${n} to Arabic and give me the file.`)], [t('ترجمه إنجليزي', 'To English'), t(`ترجم الملف ${n} كله للإنجليزي وهاته ملف.`, `Translate the whole file ${n} to English and give me the file.`)]] as [string, string][]),
  ]
}

export default function Files() {
  const c = useColors(), q = useApi<{ id: string; name: string; mime: string; size: number; created_at: number }[]>('/files')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [ask, setAsk] = useState(''), [open, setOpen] = useState('')
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await q.refetch() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('ملفاتك', 'Your files')} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading}
    footer={<Button icon="cloud-upload-outline" busy={busy} title={t('ارفع ملف', 'Upload a file')} onPress={() => act(() => pickAndUpload())} />}>
    <T dim>{t('الوكيل يقدر يقرأ الملفات دي ويضيف عليها: نصوص وأكواد، Word وExcel وPowerPoint وPDF، وصور وفيديو وصوت وzip.', 'The agent can read these and add its own: text, code, Word, Excel, PowerPoint, PDF, pictures, video, sound, zip.')}</T>
    {q.data?.length ? <Card style={{ gap: 12 }}><Field label={t('اسأل ملفاتك', 'Ask your files')} placeholder={t('مثال: مدة العقد كام سنة؟', 'Example: how long is the contract?')} value={ask} onChangeText={setAsk} maxLength={1000} />
      <Button icon="search" disabled={busy || !ask.trim()} title={t('هات الإجابة بمكانها', 'Find the answer and its page')} onPress={() => act(async () => { await startChat(t(`دوّر في ملفاتي وجاوبني، وقول اسم الملف ورقم الصفحة: ${ask.trim()}`, `Search my files and answer, with the file name and page: ${ask.trim()}`), ask.trim()); setAsk('') })} /></Card> : null}
    <Card label={t('فولدر على الجهاز', 'A folder on this device')} onPress={() => router.push('/folder')} style={{ paddingVertical: 12 }}><Row><Icon name="folder-open" color={c.accent} /><View style={{ flex: 1 }}><T w={500}>{t('فولدر على الجهاز', 'A folder on this device')}</T><T size={13} dim>{t('خلّي الوكيل يشتغل على ملفاتك الأصلية، بموافقتك ومع تراجع', 'Let the agent work on your own files, with your OK and undo')}</T></View></Row></Card>
    {error ? <Note bad text={error} /> : null}
    {q.isLoading ? <Skeleton /> : q.data?.length ? q.data.map(f => <Card key={f.id} label={f.name} onPress={() => act(() => openFile(f.id))}><Row>
      <Icon name="document-text-outline" color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{f.name}</T>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === f.id }} accessibilityLabel={t(`اعمل حاجة بـ ${f.name}`, `Do something with ${f.name}`)} hitSlop={8} onPress={() => setOpen(open === f.id ? '' : f.id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" color={c.accent} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('حذف الملف', 'Delete file')} hitSlop={12} onPress={() => act(() => api('DELETE', `/files/${f.id}`))}><Icon name="trash-outline" color={c.bad} /></Pressable></Row>
      <T size={13} dim>{Math.max(1, Math.round(f.size / 1024))} KB · {when(f.created_at)}</T>
      {open === f.id ? <Row style={{ flexWrap: 'wrap' }}>{doable(f).map(([label, text]) => <Button key={label} kind="soft" title={label} disabled={busy} onPress={() => act(() => startChat(text, `${label}: ${f.name}`))} />)}</Row> : null}</Card>)
      : <Empty icon="folder-open-outline" title={t('مفيش ملفات', 'No files yet')} text={t('ارفع ملف واطلب من الوكيل يلخصه أو يحلله.', 'Upload a file and ask the agent to summarize or analyze it.')} />}
  </Screen>
}
