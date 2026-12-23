import { useState } from 'react'
import { Choose } from '../components/free'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

const asks = (): Record<string, { label: string; want: string }> => ({
  health: { label: t('حال الشغل', 'How it is going'), want: 'قول لي الشغل ماشي إزاي: الإجمالي والاتجاه مع الوقت، وأحسن وأضعف 3، والحاجات الغريبة في الأرقام.' },
  why: { label: t('ليه زاد أو قل', 'Why it changed'), want: 'حلل التغيير: حصل إمتى وفين بالظبط (المنتج، المكان، الفترة)، وكل جزء مسؤول عن قد إيه من الفرق، والأسباب المحتملة مرتبة وإزاي أتأكد من كل واحد.' },
  forecast: { label: t('توقع الجاي', 'What comes next'), want: 'توقع الـ 3 شهور الجاية بـ 3 سيناريوهات (متحفظ، عادي، متفائل)، والافتراض ورا كل واحد مكتوب بالأرقام.' },
  profit: { label: t('الربح والتسعير', 'Profit and pricing'), want: 'احسب هامش الربح لكل منتج أو خدمة ونقطة التعادل، وقول أنهي بيخسر، وجرب تغيير السعر أو التكلفة 5% و 10% والأثر.' },
})
/** Findings and decisions from the numbers of a business. */
export default function Analyst() {
  const [file, setFile] = useState<string[]>([]), [job, setJob] = useState('health'), [about, setAbout] = useState(''), [out, setOut] = useState('chat'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const go = async () => { setBusy(true); setError(''); try { await startChat(`أنت محلل بيزنس. ${asks()[job].want}\n\n${file[0] ? `البيانات في الملف "${file[0]}". ` : ''}${about.trim() ? `التفاصيل والأرقام: ${about.trim()}` : ''}\n\nكل رقم من analyze_table أو calculate مش من دماغك. الرد: أهم 3 نتائج بأرقامها في الأول، وبعدها التفاصيل في جدول ورسم بـ make_chart لو بيوضح، وبعدها أعمل إيه: 3 خطوات مرتبة بالأثر المتوقع وإزاي أقيسه. افصل اللي الأرقام بتقوله عن اللي بتخمنه، وقول إيه البيانات الناقصة.${out === 'chat' ? '' : ` واحفظه ملف .${out}.`}`, asks()[job].label) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('محلل البيزنس', 'Business analyst')} footer={<Button icon="analytics" busy={busy} disabled={busy || (!file.length && about.trim().length < 10)} title={t('حلل', 'Analyze')} onPress={go} />}>
    <T w={500} size={14}>{t('عايز تعرف إيه؟', 'What do you want to know?')}</T><Chips value={job} onChange={setJob} items={Object.entries(asks()).map(([v, x]) => ({ v, label: x.label }))} />
    <Choose ends={/\.(xlsx|csv)$/i} value={file} onChange={setFile} />
    <Field multiline label={t('سؤالك أو أرقامك', 'Your question or numbers')} placeholder={t('كافيه: مبيعات أكتوبر 90 ألف ونوفمبر 72 ألف، والإيجار 15 ألف', 'A café: October sales 90k, November 72k, rent 15k')} value={about} onChangeText={setAbout} maxLength={5000} />
    <T w={500} size={14}>{t('النتيجة', 'Result as')}</T><Chips value={out} onChange={setOut} items={[{ v: 'chat', label: t('في الشات', 'In the chat') }, { v: 'pdf', label: 'PDF' }, { v: 'docx', label: 'Word' }, { v: 'pptx', label: 'PowerPoint' }, { v: 'xlsx', label: 'Excel' }]} />
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
