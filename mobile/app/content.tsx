import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Chips, Field, More, Note, Screen, T } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { startChat } from '../lib/ask'
import { useDraft } from '../lib/draft'
import { t } from '../lib/i18n'

const RULES = 'اكتب زي بني آدم بيكلم جمهوره: جمل قصيرة، من غير كلام محفوظ ولا مبالغة ولا وعود. ما تخترعش أرقام ولا آراء عملاء ولا عروض؛ لو محتاج معلومة اسأل، أو ابحث واذكر المصدر في رسالتك مش جوه البوست.'
const places = (): { v: string; label: string; rule: string; size: string; video?: boolean }[] => [
  { v: 'fb', label: t('فيسبوك', 'Facebook'), rule: 'بوست فيسبوك من 60 لـ 150 كلمة، أول سطر يوقف القارئ، وآخره سؤال أو دعوة لفعل واحد، ومن 0 لـ 3 هاشتاج.', size: 'مربع 1:1' },
  { v: 'ig', label: t('إنستجرام', 'Instagram'), rule: 'كابشن إنستجرام: أول 100 حرف فيهم الفكرة، وبعدها تفاصيل قصيرة، ومن 5 لـ 10 هاشتاج.', size: 'طولي 4:5' },
  { v: 'in', label: t('لينكدإن', 'LinkedIn'), rule: 'بوست لينكدإن من 120 لـ 220 كلمة: تجربة أو درس عملي بسطور قصيرة، ولحد 3 هاشتاج.', size: 'مربع 1:1' },
  { v: 'x', label: 'X', rule: 'تغريدة لحد 260 حرف، ولو الفكرة أكبر سلسلة من 3 لـ 6 تغريدات مرقمة.', size: 'عرضي 16:9' },
  { v: 'short', label: t('فيديو قصير', 'Short video'), video: true, rule: 'سكريبت فيديو طولي من 30 لـ 60 ثانية: أول 3 ثواني جملة تشد، وبعدها جدول Markdown بأعمدة: الثواني، اللي بيتقال، اللي بيظهر، المكتوب على الشاشة. وبعده عنوان ووصف وهاشتاجات.', size: 'طولي 9:16 (صورة غلاف)' },
  { v: 'yt', label: t('فيديو يوتيوب', 'YouTube video'), video: true, rule: 'سكريبت فيديو من 6 لـ 10 دقايق: مقدمة 20 ثانية، وأجزاء بعناوين وتوقيت تقريبي، والكلام كامل زي ما هيتقال، واللي بيظهر على الشاشة. وبعده 3 عناوين ووصف وفصول وكلمات بحث.', size: 'عرضي 16:9 (صورة غلاف)' },
]
/** Posts and scripts with their pictures. Publishing stays in the person's hands. */
export default function Content() {
  const client = useQueryClient(), { f, on, keep } = useDraft('content', { where: 'fb', brand: '', topic: '', tone: 'easy', count: 1, picture: 1 }), [busy, setBusy] = useState(''), [error, setError] = useState(''), [daily] = useState(uuidv7)
  const p = places().find(x => x.v === f.where) ?? places()[0], tones: Record<string, [string, string]> = { easy: [t('مصري خفيف', 'Light and friendly'), t('عامية مصرية خفيفة وقريبة', 'light, friendly everyday language')], pro: [t('مهني', 'Professional'), t('مهني واضح وبسيط', 'clear and professional')], fun: [t('كوميدي', 'Funny'), t('خفيف الدم من غير إساءة لحد', 'funny without mocking anyone')], teach: [t('تعليمي', 'Teaching'), t('تعليمي بأمثلة عملية', 'teaching, with practical examples')] }
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await keep(); await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const job = (n: number) => `اكتب ${n > 1 ? `${n} مرات من ده، كل واحد بفكرة وزاوية مختلفة` : 'واحد'}: ${p.rule}\nالموضوع: ${f.topic.trim()}${f.brand.trim() ? `\nالنشاط والجمهور: ${f.brand.trim()}` : ''}\nالأسلوب: ${(tones[f.tone] ?? tones.easy)[1]}.${f.picture ? `\nلكل واحد اعمل صورة بـ make_image مقاس ${p.size}، من غير كلام مكتوب جوه الصورة.` : ''}${n > 1 ? '\nواحفظهم كلهم في ملف Word، ومعاهم جدول Excel فيه: اليوم، والساعة المقترحة، والعنوان، والنص، والهاشتاجات.' : ''}\n${RULES}`
  return <Screen back title={t('وكيل المحتوى', 'Content agent')} footer={<Button icon="create" busy={busy === 'go'} disabled={!!busy || f.topic.trim().length < 3} title={f.count > 1 ? t(`اكتب ${f.count}`, `Write ${f.count}`) : t('اكتب', 'Write')} onPress={act('go', () => startChat(job(f.count), `${p.label}: ${f.topic.trim()}`, { brief: `أنت كاتب محتوى لصاحبك. ${RULES} لما يطلب تعديل، غيّر اللي طلبه بس وابعت النص كامل جاهز للنسخ.` }))} />}>
    <T w={500} size={14}>{t('فين؟', 'Where?')}</T><Chips value={f.where} onChange={on('where')} items={places().map(x => ({ v: x.v, label: x.label }))} />
    <Field multiline label={t('الموضوع', 'Topic')} placeholder={t('عرض الجمعة على القهوة المختصة', 'Friday offer on specialty coffee')} value={f.topic} onChangeText={on('topic')} maxLength={1500} />
    <More>
    <Field multiline label={t('نشاطك وجمهورك (اختياري، وبيتحفظ)', 'Your business and audience (optional, kept)')} placeholder={t('كافيه في طنطا، والجمهور طلبة جامعة', 'A café in a university town, mostly students')} value={f.brand} onChangeText={on('brand')} maxLength={1000} />
    <T w={500} size={14}>{t('الأسلوب', 'Style')}</T><Chips value={f.tone} onChange={on('tone')} items={Object.entries(tones).map(([v, [label]]) => ({ v, label }))} />
    <T w={500} size={14}>{t('كام واحد؟', 'How many?')}</T><Chips value={f.count} onChange={on('count')} items={[{ v: 1, label: '1' }, { v: 3, label: '3' }, { v: 7, label: t('7: أسبوع كامل', '7: a full week') }]} />
    <T w={500} size={14}>{p.video ? t('صورة غلاف؟', 'A cover picture?') : t('بصورة؟', 'With a picture?')}</T><Chips value={f.picture} onChange={on('picture')} items={[{ v: 1, label: t('آه', 'Yes') }, { v: 0, label: t('لا', 'No') }]} />
    <Button kind="soft" icon="notifications" busy={busy === 'daily'} disabled={!!busy || f.topic.trim().length < 3} title={t('ابعتلي واحد جديد كل يوم 10 الصبح', 'Send me a new one every day at 10')} onPress={act('daily', async () => { await api('POST', '/tasks', { id: daily, title: t(`محتوى يومي: ${f.topic.trim()}`, `Daily content: ${f.topic.trim()}`).slice(0, 200), prompt: `${job(1)}\nدي مهمة يومية: كل مرة فكرة جديدة غير اللي فاتت.`, cron: '0 10 * * *' }); client.invalidateQueries(); router.push(`/task/${daily}`) })} />
    </More>
    {error ? <Note bad text={error} /> : null}
    <Button kind="soft" icon="calendar-number" title={t('تقويم المنشورات', 'Posts calendar')} onPress={() => router.push('/posts')} />
    <Note text={t('النشر بإيدك: انسخ النص وشارك الصورة. البرنامج مش بيدخل على حساباتك.', 'You publish it: copy the text and share the picture. The app does not enter your accounts.')} />
  </Screen>
}
