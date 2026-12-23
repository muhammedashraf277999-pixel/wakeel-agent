import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { startChat } from '../lib/ask'
import { useDraft } from '../lib/draft'
import { t } from '../lib/i18n'
import { pickAndUpload } from '../lib/transfer'

const TRUE = 'أهم قاعدة: ما تكتبش أي خبرة أو شهادة أو رقم أو تاريخ هو ما قالوش. الناقص اسأل عنه، أو سيب مكانه [كمّل هنا] وقوله عليه.'
const levels = (): { v: string; label: string }[] => [{ v: 'new', label: t('لسه متخرج', 'New graduate') }, { v: 'junior', label: t('أقل من 3 سنين', 'Under 3 years') }, { v: 'mid', label: t('3 لـ 7 سنين', '3 to 7 years') }, { v: 'senior', label: t('أكتر من 7', 'Over 7 years') }]
/** Finding work: the CV, the openings and the interview. */
export default function Job() {
  const c = useColors(), client = useQueryClient(), { f, on, keep } = useDraft('job', { role: '', place: '', level: 'new', cv: '', about: '', lang: 'ar' }), files = (useApi<{ id: string; name: string }[]>('/files').data ?? []).filter(x => /\.(pdf|docx|txt|md|jpe?g|png|webp)$/i.test(x.name)).slice(0, 8)
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [daily] = useState(uuidv7), role = f.role.trim(), place = f.place.trim(), level = levels().find(l => l.v === f.level)?.label ?? ''
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await keep(); await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const me = `الوظيفة اللي عايزها: ${role}${place ? `\nالمكان: ${place}` : ''}\nالخبرة: ${level}${f.cv ? `\nسيرته الذاتية في الملف: ${f.cv} (اقراه بـ read_file)` : ''}${f.about.trim() ? `\nعن نفسه: ${f.about.trim()}` : ''}`
  const find = `دوّر على وظايف مفتوحة دلوقتي ومناسبة. ${me}\nابحث بالعربي والإنجليزي بـ web_search، وجرّب مواقع التوظيف زي wuzzuf.net وbayt.com وforasna.com وindeed.com بـ site:، وصفحات التوظيف في الشركات. افتح كل إعلان قبل ما تكتبه.\nاكتب لحد 10 وظايف في جدول: الوظيفة، الشركة، المكان، المرتب لو مكتوب، تاريخ الإعلان، الرابط. وتحت الجدول لكل وظيفة: ليه تناسبه وإيه اللي ناقصه. ما تكتبش وظيفة من غير رابط، ونبّهه لو إعلان بيطلب فلوس أو بيانات بنك لأنه غالباً نصب.`
  const does: [string, 'document-text' | 'search' | 'mic' | 'mail', string, string, () => Promise<unknown>][] = [
    ['cv', 'document-text', f.cv ? t('حسّن سيرتي الذاتية', 'Improve my CV') : t('اعمل سيرة ذاتية', 'Make a CV'), t('ملف Word مرتب وتقراه برامج التوظيف', 'A tidy Word file that hiring software can read'), () => startChat(t(`${f.cv ? 'راجع سيرتي الذاتية وحسّنها' : 'اعمل لي سيرة ذاتية'} لوظيفة ${role}.`, `${f.cv ? 'Review and improve my CV' : 'Make me a CV'} for the job of ${role}.`), t(`سيرة ذاتية: ${role}`, `CV: ${role}`), { brief: `أنت خبير توظيف بتعمل سيرة ذاتية.\n${me}\n${TRUE}\nلو عندك سيرته: اقراها، وقول أهم 5 عيوب، وبعدها اعمل النسخة المحسنة. لو مفيش: اسأله في رسالة واحدة عن الاسم وبيانات التواصل والتعليم والشغل السابق بتواريخه والمهارات واللغات، ولما يرد اعملها.\nالملف: صفحة أو اتنين، من غير جداول ولا صور ولا أعمدة علشان برامج فرز السير تقراه، نبذة 3 سطور، وكل خبرة بنقط بتبدأ بفعل وفيها نتيجة برقم لو هو قاله، وكلمات إعلان الوظيفة نفسها. اكتبها ${f.lang === 'en' ? 'بالإنجليزي' : 'بالعربي'} واحفظها Word بـ make_document. وفي الآخر اعرض عليه خطاب تقديم.` })],
    ['find', 'search', t('هات وظايف تناسبني', 'Find jobs for me'), t('من مواقع التوظيف والشركات، بالروابط', 'From job sites and companies, with links'), () => startChat(find, t(`وظايف: ${role}`, `Jobs: ${role}`))],
    ['talk', 'mic', t('درّبني على المقابلة', 'Practise the interview'), t('مقابلة بالصوت، سؤال سؤال، وبعدها تقييم', 'By voice, one question at a time, then a rating'), () => startChat(t(`ابدأ معايا مقابلة شغل لوظيفة ${role}.`, `Start a job interview with me for ${role}.`), t(`مقابلة: ${role}`, `Interview: ${role}`), { call: f.lang === 'en' ? 'en-US' : 'ar-EG', brief: `أنت مدير توظيف بتعمل مقابلة ${f.lang === 'en' ? 'بالإنجليزي' : 'بالعربي'}.\n${me}\nاسأل سؤال واحد في كل رد، من جملة لجملتين لأنه بيتسمع. ابدأ بالتعارف، وبعدها 6 أسئلة: عن خبرته، وأسئلة فنية في الوظيفة، وموقف صعب، وسؤال عن المرتب. قبل كل سؤال جديد قول له في جملة إيه الحلو في إجابته وإيه اللي يتحسن. بعد آخر سؤال أو لو قال قيّمني: درجة من 10، وأقوى نقطتين، وأهم 3 تحسينات، وإجابة نموذجية لأضعف سؤال من كلامه هو. ${TRUE}` })],
    ['letter', 'mail', t('اكتب خطاب تقديم', 'Write a cover letter'), t('على قد إعلان وظيفة معين', 'For one job advert'), () => startChat(t('عايز خطاب تقديم. اطلب مني رابط الإعلان أو نصه.', 'I want a cover letter. Ask me for the link or text of the advert.'), t(`خطاب تقديم: ${role}`, `Cover letter: ${role}`), { brief: `بتكتب خطاب تقديم لوظيفة.\n${me}\n${TRUE}\nاطلب رابط الإعلان أو نصه، واقراه، وبعدها اكتب خطاب من 200 لـ 250 كلمة ${f.lang === 'en' ? 'بالإنجليزي' : 'بالعربي'}: ليه الشركة دي بالذات، وأقوى نقطتين عنده تناسب المطلوب، وخاتمة قصيرة. من غير كلام محفوظ. اعرضه، ولما يوافق احفظه Word.` })],
  ]
  return <Screen back title={t('وكيل الشغل', 'Job agent')}>
    <Field label={t('الوظيفة اللي عايزها', 'The job you want')} placeholder={t('محاسب، مندوب مبيعات، مبرمج React', 'Accountant, sales rep, React developer')} value={f.role} onChangeText={on('role')} maxLength={150} />
    <Field label={t('المكان', 'Place')} placeholder={t('القاهرة، أو من البيت', 'Cairo, or remote')} value={f.place} onChangeText={on('place')} maxLength={100} />
    <T w={500} size={14}>{t('سيرتك الحالية (اختياري)', 'Your current CV (optional)')}</T>
    {files.length || f.cv ? <Chips value={f.cv} onChange={v => on('cv')(v === f.cv ? '' : v)} items={[...new Set([...(f.cv ? [f.cv] : []), ...files.map(x => x.name)])].map(n => ({ v: n, label: n }))} /> : null}
    <Button kind="soft" icon="attach" busy={busy === 'up'} disabled={!!busy} title={t('ارفع سيرتي', 'Upload my CV')} onPress={async () => { setBusy('up'); setError(''); try { const n = await pickAndUpload(); if (n) { on('cv')(n); client.invalidateQueries({ queryKey: ['/files'] }) } } catch (e) { setError((e as Error).message) } setBusy('') }} />
    <More>
    <T w={500} size={14}>{t('خبرتك', 'Your experience')}</T><Chips value={f.level} onChange={on('level')} items={levels()} />
    <T w={500} size={14}>{t('لغة السيرة والمقابلة', 'Language of the CV and interview')}</T><Chips value={f.lang} onChange={on('lang')} items={[{ v: 'ar', label: t('عربي', 'Arabic') }, { v: 'en', label: t('إنجليزي', 'English') }]} />
    <Field multiline label={t('أي حاجة مهمة عنك (اختياري)', 'Anything important about you (optional)')} value={f.about} onChangeText={on('about')} maxLength={1500} />
    </More>
    {error ? <Note bad text={error} /> : null}
    {role ? does.map(([k, icon, label, sub, go]) => <Card key={k} label={label} onPress={busy ? undefined : act(k, go)}><Row><Icon name={icon} color={c.accent} /><T style={{ flex: 1 }} w={700}>{busy === k ? t('لحظة...', 'One moment...') : label}</T></Row><T size={13} dim>{sub}</T></Card>) : <Note text={t('اكتب الوظيفة اللي عايزها علشان نبدأ.', 'Write the job you want to begin.')} />}
    {role ? <Button kind="soft" icon="notifications" busy={busy === 'daily'} disabled={!!busy} title={t('ابعتلي الوظايف الجديدة كل يوم 9 الصبح', 'Send me new jobs every day at 9')} onPress={act('daily', async () => { await api('POST', '/tasks', { id: daily, title: t(`وظايف جديدة: ${role}`, `New jobs: ${role}`), prompt: `${find}\nاكتب الوظايف الجديدة بس اللي ما ظهرتش في آخر نتيجة.`, cron: '0 9 * * *', watch: true }); client.invalidateQueries(); router.push(`/task/${daily}`) })} /> : null}
    <Note text={t('التقديم نفسه بإيدك من الرابط. وLinkedIn بيمنع البرامج من قراية صفحاته، فبيظهر منه العنوان والملخص بس.', 'You apply yourself from the link. LinkedIn blocks apps from its pages, so only its titles and summaries show.')} />
  </Screen>
}
