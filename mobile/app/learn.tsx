import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { TimeField } from '../components/time'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, T, Tile, Tiles, useColors } from '../components/ui'
import { Today, type Progress } from './progress'
import { api, useApi, uuidv7 } from '../lib/api'
import { clock, t } from '../lib/i18n'
import { pickAndUpload, pickPhotos } from '../lib/transfer'

/** Starts a course as a chat, so every lesson continues in the same talk, and follows the chosen sites as a normal watch task. */
export default function Learn() {
  const client = useQueryClient(), [ids] = useState(() => ({ chat: uuidv7(), message: uuidv7(), watch: uuidv7(), study: uuidv7() })), c = useColors(), courses = useApi<{ id: string; title: string; lessons: number; passed: number; due: number }[]>('/courses').data ?? [], day = useApi<Progress>('/progress').data
  const [topic, setTopic] = useState(useLocalSearchParams<{ about?: string }>().about ?? ''), [level, setLevel] = useState<'new' | 'some' | 'good' | 'test'>('new'), [hours, setHours] = useState(5), [goal, setGoal] = useState(''), [sites, setSites] = useState(''), [videos, setVideos] = useState(''), [files, setFiles] = useState<string[]>([]), [watch, setWatch] = useState<'no' | 'daily' | 'weekly'>('no'), [remind, setRemind] = useState<'no' | 'yes'>('no'), [time, setTime] = useState('20:00')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const knows = { new: t('مبتدئ من الصفر', 'a complete beginner'), some: t('عارف الأساسيات', 'know the basics'), good: t('متوسط وعايز أتعمق', 'intermediate and want depth'), test: t('مستواه بيتحدد باختبار', 'level set by a test') }[level], x = topic.trim(), s = sites.trim(), v = videos.trim()
  const start = async () => {
    const at = clock(time)
    if (remind === 'yes' && !at) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
    setBusy(true); setError('')
    const text = [level === 'test' ? t(`عايز أتعلم: ${x}. وقتي ${hours} ساعات في الأسبوع. مش عارف مستوايا، فقبل الكورس اعمل لي اختبار تحديد مستوى بـ make_quiz (of=level) من السهل للصعب، واستنى نتيجته.`, `I want to learn: ${x}. I have ${hours} hours a week. I do not know my level, so before the course make me a level test with make_quiz (of=level), from easy to hard, and wait for its result.`) : t(`عايز أتعلم: ${x}. مستوايا: ${knows}. وقتي ${hours} ساعات في الأسبوع.`, `I want to learn: ${x}. I am ${knows}. I have ${hours} hours a week.`), goal.trim() ? t(`هدفي: ${goal.trim()}`, `My goal: ${goal.trim()}`) : '',
      s ? t(`المواقع والموضوعات اللي عايزك تعتمد عليها، افتحها واقراها:\n${s}`, `Open, read and rely on these sites and topics:\n${s}`) : t('ابحثلي عن أحسن المصادر الموثوقة: مقالات وشروحات، وفيديوهات على يوتيوب (site:youtube.com)، وكورسات على منصات زي Coursera وedX وUdemy وإدراك وKhan Academy وfreeCodeCamp وMIT OpenCourseWare، وجروبات أو صفحات فيسبوك من نتايج البحث. قول لي المجاني من المدفوع، وافتح المصدر قبل ما ترشحه، واللي مقدرتش تفتحه قول عليه.', 'Find the best trusted sources: articles and guides, YouTube videos (site:youtube.com), courses on platforms such as Coursera, edX, Udemy, Edraak, Khan Academy, freeCodeCamp and MIT OpenCourseWare, and Facebook groups or pages from search results. Say what is free and what is paid, open a source before recommending it, and name any you could not open.'),
      v ? t(`فيديوهات الكورسات دي اسمعها واتفرج عليها ولخصها، كل فيديو بأهم نقاطه وتوقيتها:\n${v}`, `Watch and summarize these course videos, each with its key points and times:\n${v}`) : '',
      files.length ? t(`اقرا الملفات دي ولخصها وابني عليها:\n${files.join('\n')}`, `Read and summarize these files and build on them:\n${files.join('\n')}`) : '',
(level === 'test' ? t('لما أبعت النتيجة: ', 'Once I send the result: ') : '') + t('وبعدين اعمل لي كورس من دروس مرتبة في وحدات، كل درس في قعدة واحدة وبمصادره، واحفظ الدروس في صفحة الكورس. وقول لي في كام سطر إحنا رايحين فين وهنبدأ بإيه.', 'Then make me a course of ordered lessons in units, each for one sitting with its sources, and save the lessons on the course page. Tell me in a few lines where we are going and what comes first.')].filter(Boolean).join('\n\n')
    try {
      await api('POST', `/chats/${ids.chat}`, { id: ids.message, title: t(`تعلم: ${x}`, `Learning: ${x}`).slice(0, 200), text })
      const now = new Date(), first = new Date()
      if (remind === 'yes') { first.setHours(at![0], at![1], 0, 0); if (first <= now) first.setDate(first.getDate() + 1); await api('POST', '/events', { id: ids.study, title: t(`وقت المذاكرة: ${x}`, `Study time: ${x}`).slice(0, 200), at: +first, before: 0, repeat: 'daily' }) }
      if (watch !== 'no') await api('POST', '/tasks', { id: ids.watch, watch: true, cron: `${now.getMinutes()} ${now.getHours()} * * ${watch === 'daily' ? '*' : now.getDay()}`, title: t(`الجديد في: ${x}`, `New in: ${x}`).slice(0, 200),
        prompt: t(`تابع الجديد المفيد لحد بيتعلم "${x}" (${knows})${s ? ` في المواقع والموضوعات دي:\n${s}` : ''}\n\nاكتب أهم 3 لـ 5 حاجات بس، كل واحدة بسطرين ورابطها وليه تهمني.`, `Follow what is new and useful for someone learning "${x}" (${knows})${s ? ` on these sites and topics:\n${s}` : ''}\n\nGive only the top 3 to 5 items, each in two lines with its link and why it matters to me.`) })
      client.invalidateQueries(); router.replace(`/chat/${ids.chat}`)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  const review = (id: string) => act(async () => { router.push(`/quiz/${(await api<{ id: string }>('POST', `/courses/${id}/review`)).id}`) })
  const talk = async (title: string, text: string, images?: string[]) => { const chat = uuidv7(); await api('POST', `/chats/${chat}`, { id: uuidv7(), title, text, ...(images ? { images } : {}) }); client.invalidateQueries(); router.push(`/chat/${chat}`) }
  const solve = () => act(async () => { const [p] = await pickPhotos(Platform.OS !== 'web', false); if (p) await talk(t('شرح مسألة', 'A problem explained'), t('اشرحلي اللي في الصورة. لو مسألة أو سؤال: اكتب نصه زي ما هو، وبعدين حله خطوة خطوة وليه كل خطوة، وراجع الناتج، وفي الآخر اديني سؤال شبهه أحله أنا. ولو صفحة من كتاب: لخصها واشرح الصعب فيها. لو جزء مش واضح في الصورة قول إيه هو وما تخمنش.', 'Explain what is in the picture. If it is a problem: write its text as it is, solve it step by step with the reason for each step, check the result, then give me a similar one to solve. If it is a page of a book: summarize it and explain the hard parts. If something is not clear in the picture, say what and do not guess.'), [p.id]) })
  const compare = () => act(() => talk(t(`مقارنة كورسات: ${x}`, `Courses compared: ${x}`).slice(0, 200), t(`قارن لي أحسن كورسات ${x} لحد ${knows}. ابحث بالعربي والإنجليزي عن 6 لـ 8 كورسات من منصات مختلفة، وافتح صفحة كل واحد لو مسموح. المنصات اللي بتمنع القراءة خد منها اللي في نتايج البحث بس واكتب جنبها (من نتايج البحث).
اعمل جدول: الكورس، المنصة، السعر، المدة، اللغة، المستوى، شهادة ولا لأ، التقييم، الرابط. أي بيان مش مذكور اكتب "مش مذكور" وما تخمنش. وبعد الجدول قول الأنسب ليا وليه، وأحسن مجاني.`, `Compare the best ${x} courses for someone who is ${knows}. Search in Arabic and English for 6 to 8 courses from different platforms and open each page where that is allowed. For platforms that forbid reading, use only the search results and mark them (from search results).
Make a table: course, platform, price, length, language, level, certificate, rating, link. Write "not stated" for anything missing and never guess. After the table say which suits me best and why, and the best free one.`)))
  return <Screen back title={t('اتعلم حاجة جديدة', 'Learn something new')} footer={<Button icon="school" busy={busy} disabled={!x || busy} title={t('ابدأ الكورس', 'Start the course')} onPress={start} />}>
    {day ? <Card label={t('تقدمك', 'Your progress')} onPress={() => router.push('/progress')}><Today d={day} /></Card> : null}
    {error ? <Note bad text={error} /> : null}
    {day?.reviews.map(r => <Card key={r.id} label={t(`راجع ${r.title}`, `Review ${r.title}`)} onPress={() => review(r.id)} style={{ borderColor: c.accent }}><Row><Icon name="refresh-circle" color={c.accent} /><View style={{ flex: 1 }}><T w={700}>{t('وقت المراجعة', 'Time to review')}</T><T size={13} dim>{t(`${r.title}: أسئلة سريعة علشان ما تنساش`, `${r.title}: a few quick questions so it stays`)}</T></View></Row></Card>)}
    <Tiles><Tile icon="bulb" label={t('اتعلم أسرع وأذكى', 'Learn smarter')} onPress={() => router.push('/howto')} /><Tile icon="camera" label={t('صوّر مسألة', 'Photo of a problem')} onPress={solve} /><Tile icon="albums" label={day?.cards ? t(`الكروت (${day.cards})`, `Cards (${day.cards})`) : t('كروت المراجعة', 'Study cards')} onPress={() => router.push('/cards')} /><Tile icon="language" label={t('مدرس لغات', 'Language tutor')} onPress={() => router.push('/tutor')} /><Tile icon="library" label={t('مكتبتي', 'My library')} onPress={() => router.push('/library')} /></Tiles>
    {courses.length ? <><T w={700}>{t('كورساتك', 'Your courses')}</T>{courses.map(k => <Card key={k.id} label={k.title} onPress={() => router.push(`/course/${k.id}`)}><Row><Icon name="school" color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{k.title}</T><T size={13} dim>{k.lessons && k.passed === k.lessons ? '✓ ' : ''}{t(`${k.passed} من ${k.lessons}`, `${k.passed} of ${k.lessons}`)}</T></Row></Card>)}<T w={700}>{t('كورس جديد', 'New course')}</T></> : null}
    <Field label={t('عايز تتعلم إيه؟ أي مهارة', 'What do you want to learn? Any skill')} placeholder={t('تحليل البيانات بـ Excel', 'Data analysis with Excel')} value={topic} onChangeText={setTopic} maxLength={150} />
    <T w={500} size={14}>{t('مستواك', 'Your level')}</T><Chips value={level} onChange={setLevel} items={[{ v: 'new', label: t('من الصفر', 'From zero') }, { v: 'some', label: t('عارف الأساسيات', 'Know the basics') }, { v: 'good', label: t('عايز أتعمق', 'Going deeper') }, { v: 'test', label: t('اختبرني', 'Test me') }]} />
    <More>
    <T w={500} size={14}>{t('وقتك في الأسبوع', 'Time per week')}</T><Chips value={hours} onChange={setHours} items={[3, 5, 10, 15].map(n => ({ v: n, label: t(`${n} ساعات`, `${n} hours`) }))} />
    <Field label={t('هدفك (اختياري)', 'Your goal (optional)')} placeholder={t('ألاقي شغل خلال 3 شهور', 'Find a job in 3 months')} value={goal} onChangeText={setGoal} maxLength={500} />
    <Field multiline label={t('مواقع وموضوعات أتابعها (اختياري)', 'Sites and topics to follow (optional)')} hint={t('كل واحد في سطر. سيبها فاضية وأنا أختار لك.', 'One per line. Leave empty and I will choose.')} value={sites} onChangeText={setSites} maxLength={4000} />
    <Field multiline label={t('روابط فيديوهات أو قوايم يوتيوب (اختياري)', 'Video or YouTube playlist links (optional)')} hint={t('كل رابط في سطر. تلخيص يوتيوب محتاج مفتاح Gemini المجاني.', 'One link per line. YouTube summaries need the free Gemini key.')} value={videos} onChangeText={setVideos} maxLength={4000} />
    <Button kind="soft" icon="attach" disabled={busy || files.length >= 10} title={files.length ? t(`${files.length} ملفات مرفقة، زوّد`, `${files.length} files attached, add more`) : t('أرفق كتاب أو ملف أو فيديو من جهازك', 'Attach a book, file or video from your device')} onPress={async () => { setError(''); try { const f = await pickAndUpload(); if (f) setFiles(a => [...a, f]) } catch (e) { setError((e as Error).message) } }} />
    {files.length ? <T size={13} dim>{files.join('، ')}</T> : null}
    <T w={500} size={14}>{t('أفكرك تذاكر كل يوم؟', 'Remind you to study every day?')}</T><Chips value={remind} onChange={setRemind} items={[{ v: 'no', label: t('لا', 'No') }, { v: 'yes', label: t('آه', 'Yes') }]} />{remind === 'yes' ? <TimeField label={t('الساعة', 'Time')} value={time} onChange={setTime} /> : null}
    <T w={500} size={14}>{t('أبعتلك الجديد في الموضوع؟', 'Send you what is new?')}</T><Chips value={watch} onChange={setWatch} items={[{ v: 'weekly', label: t('كل أسبوع', 'Weekly') }, { v: 'daily', label: t('كل يوم', 'Daily') }, { v: 'no', label: t('لا', 'No') }]} />
    <Button kind="soft" icon="git-compare" disabled={!x || busy} title={t('قارن لي الكورسات الأول', 'Compare the courses first')} onPress={compare} />
    </More>
  </Screen>
}
