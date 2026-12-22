import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Chips, Field, Note, Screen, T } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { pickAndUpload } from '../lib/transfer'

/** Builds a plan as a chat, so every lesson continues in the same talk, and follows the chosen sites as a normal watch task. */
export default function Learn() {
  const client = useQueryClient(), [ids] = useState(() => ({ chat: uuidv7(), message: uuidv7(), watch: uuidv7() }))
  const [topic, setTopic] = useState(''), [level, setLevel] = useState<'new' | 'some' | 'good'>('new'), [hours, setHours] = useState(5), [goal, setGoal] = useState(''), [sites, setSites] = useState(''), [videos, setVideos] = useState(''), [files, setFiles] = useState<string[]>([]), [watch, setWatch] = useState<'no' | 'daily' | 'weekly'>('weekly')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const knows = { new: t('مبتدئ من الصفر', 'a complete beginner'), some: t('عارف الأساسيات', 'know the basics'), good: t('متوسط وعايز أتعمق', 'intermediate and want depth') }[level], x = topic.trim(), s = sites.trim(), v = videos.trim()
  const start = async () => {
    setBusy(true); setError('')
    const text = [t(`عايز أتعلم: ${x}. مستوايا: ${knows}. وقتي ${hours} ساعات في الأسبوع.`, `I want to learn: ${x}. I am ${knows}. I have ${hours} hours a week.`), goal.trim() ? t(`هدفي: ${goal.trim()}`, `My goal: ${goal.trim()}`) : '',
      s ? t(`المواقع والموضوعات اللي عايزك تعتمد عليها، افتحها واقراها:\n${s}`, `Open, read and rely on these sites and topics:\n${s}`) : t('ابحثلي عن أحسن المصادر الموثوقة: مقالات وشروحات، وفيديوهات على يوتيوب (site:youtube.com)، وكورسات على منصات زي Coursera وedX وUdemy وإدراك وKhan Academy وfreeCodeCamp وMIT OpenCourseWare، وجروبات أو صفحات فيسبوك من نتايج البحث. قول لي المجاني من المدفوع، وافتح المصدر قبل ما ترشحه، واللي مقدرتش تفتحه قول عليه.', 'Find the best trusted sources: articles and guides, YouTube videos (site:youtube.com), courses on platforms such as Coursera, edX, Udemy, Edraak, Khan Academy, freeCodeCamp and MIT OpenCourseWare, and Facebook groups or pages from search results. Say what is free and what is paid, open a source before recommending it, and name any you could not open.'),
      v ? t(`فيديوهات الكورسات دي اسمعها واتفرج عليها ولخصها، كل فيديو بأهم نقاطه وتوقيتها:\n${v}`, `Watch and summarize these course videos, each with its key points and times:\n${v}`) : '',
      files.length ? t(`اقرا الملفات دي ولخصها وابني عليها:\n${files.join('\n')}`, `Read and summarize these files and build on them:\n${files.join('\n')}`) : '',
      t('وبعدين ابني لي خطة أسبوع بأسبوع في جدول: الهدف، والدروس بروابطها، وتمرين عملي، وإزاي أعرف إني فهمت. واحفظها ملف Word. وفي الآخر طلّع أهم الحاجات اللي أبدأ بيها النهارده.', 'Then build a week-by-week plan in a table: the aim, lessons with links, a practical exercise, and how I check that I understood. Save it as a Word file. End with the most important things to start with today.')].filter(Boolean).join('\n\n')
    try {
      await api('POST', `/chats/${ids.chat}`, { id: ids.message, title: t(`تعلم: ${x}`, `Learning: ${x}`).slice(0, 200), text })
      const now = new Date()
      if (watch !== 'no') await api('POST', '/tasks', { id: ids.watch, watch: true, cron: `${now.getMinutes()} ${now.getHours()} * * ${watch === 'daily' ? '*' : now.getDay()}`, title: t(`الجديد في: ${x}`, `New in: ${x}`).slice(0, 200),
        prompt: t(`تابع الجديد المفيد لحد بيتعلم "${x}" (${knows})${s ? ` في المواقع والموضوعات دي:\n${s}` : ''}\n\nاكتب أهم 3 لـ 5 حاجات بس، كل واحدة بسطرين ورابطها وليه تهمني.`, `Follow what is new and useful for someone learning "${x}" (${knows})${s ? ` on these sites and topics:\n${s}` : ''}\n\nGive only the top 3 to 5 items, each in two lines with its link and why it matters to me.`) })
      client.invalidateQueries(); router.replace(`/chat/${ids.chat}`)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Screen back title={t('اتعلم حاجة جديدة', 'Learn something new')} footer={<Button icon="school" busy={busy} disabled={!x || busy} title={t('ابني لي الخطة', 'Build my plan')} onPress={start} />}>
    <Field label={t('عايز تتعلم إيه؟ أي مهارة', 'What do you want to learn? Any skill')} placeholder={t('تحليل البيانات بـ Excel', 'Data analysis with Excel')} value={topic} onChangeText={setTopic} maxLength={150} />
    <T w={500} size={14}>{t('مستواك', 'Your level')}</T><Chips value={level} onChange={setLevel} items={[{ v: 'new', label: t('من الصفر', 'From zero') }, { v: 'some', label: t('عارف الأساسيات', 'Know the basics') }, { v: 'good', label: t('عايز أتعمق', 'Going deeper') }]} />
    <T w={500} size={14}>{t('وقتك في الأسبوع', 'Time per week')}</T><Chips value={hours} onChange={setHours} items={[3, 5, 10, 15].map(n => ({ v: n, label: t(`${n} ساعات`, `${n} hours`) }))} />
    <Field label={t('هدفك (اختياري)', 'Your goal (optional)')} placeholder={t('ألاقي شغل خلال 3 شهور', 'Find a job in 3 months')} value={goal} onChangeText={setGoal} maxLength={500} />
    <Field multiline label={t('مواقع وموضوعات أتابعها (اختياري)', 'Sites and topics to follow (optional)')} hint={t('كل واحد في سطر. سيبها فاضية وأنا أختار لك.', 'One per line. Leave empty and I will choose.')} value={sites} onChangeText={setSites} maxLength={4000} />
    <Field multiline label={t('روابط فيديوهات أو قوايم يوتيوب (اختياري)', 'Video or YouTube playlist links (optional)')} hint={t('كل رابط في سطر. تلخيص يوتيوب محتاج مفتاح Gemini المجاني.', 'One link per line. YouTube summaries need the free Gemini key.')} value={videos} onChangeText={setVideos} maxLength={4000} />
    <Button kind="soft" icon="attach" disabled={busy || files.length >= 10} title={files.length ? t(`${files.length} ملفات مرفقة، زوّد`, `${files.length} files attached, add more`) : t('أرفق كتاب أو ملف أو فيديو من جهازك', 'Attach a book, file or video from your device')} onPress={async () => { setError(''); try { const f = await pickAndUpload(); if (f) setFiles(a => [...a, f]) } catch (e) { setError((e as Error).message) } }} />
    {files.length ? <T size={13} dim>{files.join('، ')}</T> : null}
    <T w={500} size={14}>{t('أبعتلك الجديد في الموضوع؟', 'Send you what is new?')}</T><Chips value={watch} onChange={setWatch} items={[{ v: 'weekly', label: t('كل أسبوع', 'Weekly') }, { v: 'daily', label: t('كل يوم', 'Daily') }, { v: 'no', label: t('لا', 'No') }]} />
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
