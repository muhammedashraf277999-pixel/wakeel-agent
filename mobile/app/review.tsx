import { useState } from 'react'
import { Choose } from '../components/free'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

const jobs = (): Record<string, { label: string; most: number; want: string }> => ({
  risk: { label: t('راجعه وطلع المخاطر', 'Review and find risks'), most: 1, want: 'راجع المستند بند بند من ناحيتي. الأول: خلاصة في 4 سطور (أمضي، أمضي بتعديلات، ولا لأ، وليه). بعدها جدول: البند ورقم الصفحة، النص زي ما هو بين علامتين، المشكلة عليّا، الخطورة (عالية، متوسطة، بسيطة)، والصيغة البديلة اللي أطلبها. بعدها الحاجات الناقصة اللي المفروض تكون موجودة، والتواريخ والمبالغ والغرامات وشروط الإنهاء والتجديد في جدول، والأسئلة اللي أسألها قبل ما أمضي.' },
  plain: { label: t('اشرحه ببساطة', 'Explain it simply'), most: 1, want: 'اشرح لي المستند بالعامية كأني أول مرة أشوف واحد زيه: هو إيه، عليّا إيه، ليّا إيه، بكام وإمتى، وإزاي أخرج منه، ومع كل نقطة رقم البند والصفحة.' },
  compare: { label: t('قارن نسختين', 'Compare two versions'), most: 2, want: 'قارن الملفين: جدول بكل فرق في المعنى (البند، في الأول، في التاني، ده في صالح مين)، وبعده أهم 3 فروق لازم آخد بالي منهم. الفروق اللي في الشكل بس اذكرها في سطر.' },
  reply: { label: t('اكتب رد بالتعديلات', 'Write a reply with changes'), most: 1, want: 'حضّر رد مهذب وواضح على الطرف التاني بالتعديلات اللي أطلبها: كل تعديل ببنده ونصه الحالي والنص المقترح وسببه في سطر. اعمله ملف Word جاهز، وماتبعتهوش لحد.' },
})
/** Contracts and other documents, read clause by clause from the person's side. */
export default function Review() {
  const [file, setFile] = useState<string[]>([]), [job, setJob] = useState('risk'), [side, setSide] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), j = jobs()[job]
  const go = async () => { setBusy(true); setError(''); try { await startChat(`${j.want}\n\n${file.length > 1 ? `الملفات: الأول "${file[0]}" والتاني "${file[1]}"` : `الملف: "${file[0]}"`}. اقراه كله بـ read_file لحد آخر صفحة قبل ما تحكم.${side.trim() ? `\nأنا في المستند ده: ${side.trim()}` : '\nلو مش واضح أنا مين فيه، اسألني سؤال واحد الأول.'}\nانقل النصوص زي ما هي وماتخترعش بنود ولا أرقام مواد قانون. لو ذكرت قانون يبقى بمصدر رسمي من read_web، وقول إن ده مساعدة في القراءة ومش بديل عن محامي.`, `${j.label}: ${file[0]}`) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('مراجعة عقد أو مستند', 'Contract and document review')} footer={<Button icon="search" busy={busy} disabled={busy || file.length !== j.most} title={file.length < j.most && j.most === 2 ? t('اختار ملفين', 'Choose two files') : j.label} onPress={go} />}>
    <Chips value={job} onChange={v => { setJob(v); setFile(file.slice(0, jobs()[v].most)) }} items={Object.entries(jobs()).map(([v, x]) => ({ v, label: x.label }))} />
    <Choose many={j.most > 1} ends={/\.(pdf|docx|txt|md|jpe?g|png|webp)$/i} value={file} onChange={v => setFile(v.slice(-j.most))} />
    <Field label={t('أنت مين في المستند؟', 'Who are you in it?')} placeholder={t('المستأجر، الموظف، المشتري...', 'Tenant, employee, buyer...')} value={side} onChangeText={setSide} maxLength={200} />
    {error ? <Note bad text={error} /> : null}
    <T size={13} dim>{t('بيساعدك تقرا وتفهم وتسأل صح، ومش بديل عن محامي. نص المستند بيتبعت لموديل الذكاء الاصطناعي اللي رابطه.', 'It helps you read, understand and ask the right questions. It does not replace a lawyer. The words of the document go to the AI model you connected.')}</T>
  </Screen>
}
