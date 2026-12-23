import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Chips, Field, More, Note, Screen, T } from '../components/ui'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

/** A long report from many sources, handed over as a file. */
export default function Research() {
  const [topic, setTopic] = useState(useLocalSearchParams<{ about?: string }>().about ?? ''), [focus, setFocus] = useState(''), [kind, setKind] = useState<'read' | 'report'>('read'), [deep, setDeep] = useState(0), [format, setFormat] = useState<'docx' | 'pdf'>('docx'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const start = async () => {
    setBusy(true); setError('')
    const matters = focus.trim() ? t(`\nالمهم بالنسبة لي: ${focus.trim()}`, `\nWhat matters to me: ${focus.trim()}`) : ''
    try { await startChat(kind === 'read' ? t(`ابحث في النت كله عن: ${topic.trim()}${matters}\nاستخدم read_web بكذا صيغة بالعربي والإنجليزي، ولو ناقص حاجة ناديها تاني بزاوية تانية، واكتب لي نتيجة وافية بكل اللي الصفحات قالته، وكل معلومة برابطها.`, `Search the whole web for: ${topic.trim()}${matters}\nUse read_web in several wordings, in English and Arabic. If something is missing call it again from another angle. Then write a full answer with everything the pages say, each fact with its link.`) : t(`اعمل بحث عميق وتقرير ${format === 'pdf' ? 'PDF' : 'Word'} بـ deep_research${deep ? ' بأوسع نطاق (deep)' : ''} عن: ${topic.trim()}${focus.trim() ? `\nالمهم بالنسبة لي: ${focus.trim()}` : ''}`, `Do a deep research and a ${format === 'pdf' ? 'PDF' : 'Word'} report with deep_research${deep ? ' at the widest range (deep)' : ''} on: ${topic.trim()}${focus.trim() ? `\nWhat matters to me: ${focus.trim()}` : ''}`), t(`بحث: ${topic.trim()}`, `Research: ${topic.trim()}`)) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return <Screen back title={t('ابحث في النت', 'Search the web')} footer={<Button icon="telescope" busy={busy} disabled={busy || topic.trim().length < 3} title={t('ابدأ البحث', 'Start')} onPress={start} />}>
    <Field multiline label={t('الموضوع', 'Topic')} placeholder={t('أفضل طريقة لبدء مشروع قهوة صغير في مصر بميزانية 200 ألف', 'The best way to start a small coffee business with a $5,000 budget')} value={topic} onChangeText={setTopic} maxLength={300} />
    <Chips value={kind} onChange={setKind} items={[{ v: 'read', label: t('رد وافي هنا', 'A full answer here') }, { v: 'report', label: t('تقرير كامل في ملف', 'A full report file') }]} />
    <T size={13} dim>{kind === 'read' ? t('بيفتح ويقرا لحد 30 صفحة مذكور فيها موضوعك، ويجمع لك اللي فيها بروابطها. دقيقة أو اتنين، ومن 2 لـ 4 طلبات من حصتك المجانية.', 'Opens and reads up to 30 pages that mention your topic and brings together what they say, with links. A minute or two, and 2 to 4 requests of your free quota.') : t('بيقسم الموضوع لأسئلة ويقرا لكل سؤال من 10 لـ 14 صفحة، ويطلعلك ملف بخلاصة ومقارنة ومصادر مرقمة. كذا دقيقة، ومن 7 لـ 12 طلب. لو الحصة خلصت بيكمل من مكانه لوحده.', 'Splits the topic into questions, reads 10 to 14 pages for each, and makes a file with a summary, a comparison and numbered sources. Several minutes and 7 to 12 requests. If the quota runs out it goes on by itself from where it stopped.')}</T>
    <More>
      <Field label={t('إيه المهم بالنسبة لك؟ (اختياري)', 'What matters to you? (optional)')} placeholder={t('التكلفة، والمخاطر، والتراخيص', 'Cost, risks and permits')} value={focus} onChangeText={setFocus} maxLength={500} />
      {kind === 'report' ? <><T w={500} size={14}>{t('العمق', 'Depth')}</T><Chips value={deep} onChange={setDeep} items={[{ v: 0, label: t('عادي: 4 أسئلة', 'Normal: 4 questions') }, { v: 1, label: t('واسع: 7 أسئلة', 'Wide: 7 questions') }]} />
      <T w={500} size={14}>{t('الملف', 'File')}</T><Chips value={format} onChange={setFormat} items={[{ v: 'docx', label: 'Word' }, { v: 'pdf', label: 'PDF' }]} /></> : null}
    </More>
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
