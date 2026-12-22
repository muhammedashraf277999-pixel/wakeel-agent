import { useState } from 'react'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, T, useColors } from '../components/ui'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

/** A long report from many sources, handed over as a file. */
export default function Research() {
  const c = useColors(), [topic, setTopic] = useState(''), [focus, setFocus] = useState(''), [deep, setDeep] = useState(0), [format, setFormat] = useState<'docx' | 'pdf'>('docx'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const start = async () => {
    setBusy(true); setError('')
    try { await startChat(t(`اعمل بحث عميق وتقرير ${format === 'pdf' ? 'PDF' : 'Word'} بـ deep_research${deep ? ' بأوسع نطاق (deep)' : ''} عن: ${topic.trim()}${focus.trim() ? `\nالمهم بالنسبة لي: ${focus.trim()}` : ''}`, `Do a deep research and a ${format === 'pdf' ? 'PDF' : 'Word'} report with deep_research${deep ? ' at the widest range (deep)' : ''} on: ${topic.trim()}${focus.trim() ? `\nWhat matters to me: ${focus.trim()}` : ''}`), t(`بحث: ${topic.trim()}`, `Research: ${topic.trim()}`)) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return <Screen back title={t('بحث عميق', 'Deep research')} footer={<Button icon="telescope" busy={busy} disabled={busy || topic.trim().length < 3} title={t('ابدأ البحث', 'Start the research')} onPress={start} />}>
    <Card><Row><Icon name="telescope" color={c.accent} /><T style={{ flex: 1 }}>{t('بيقسم الموضوع لأسئلة، ويقرا لكل سؤال من كذا مصدر، ويكمل الناقص، ويطلعلك تقرير في ملف: خلاصة، ومقارنة، والمؤكد والمختلف عليه، وكل معلومة برقم مصدرها.', 'It splits the topic into questions, reads several sources for each, fills the gaps and gives you a report file: summary, comparison, what is certain and what is disputed, each fact with its source number.')}</T></Row></Card>
    <Field multiline label={t('الموضوع', 'Topic')} placeholder={t('أفضل طريقة لبدء مشروع قهوة صغير في مصر بميزانية 200 ألف', 'The best way to start a small coffee business with a $5,000 budget')} value={topic} onChangeText={setTopic} maxLength={300} />
    <Field label={t('إيه المهم بالنسبة لك؟ (اختياري)', 'What matters to you? (optional)')} placeholder={t('التكلفة، والمخاطر، والتراخيص', 'Cost, risks and permits')} value={focus} onChangeText={setFocus} maxLength={500} />
    <T w={500} size={14}>{t('العمق', 'Depth')}</T><Chips value={deep} onChange={setDeep} items={[{ v: 0, label: t('عادي: 4 أسئلة', 'Normal: 4 questions') }, { v: 1, label: t('واسع: 7 أسئلة', 'Wide: 7 questions') }]} />
    <T w={500} size={14}>{t('الملف', 'File')}</T><Chips value={format} onChange={setFormat} items={[{ v: 'docx', label: 'Word' }, { v: 'pdf', label: 'PDF' }]} />
    <Note text={t('بياخد كذا دقيقة، ومن 7 لـ 12 طلب من حصتك المجانية. لو الحصة خلصت بيقف ويكمل من مكانه لوحده.', 'It takes several minutes and 7 to 12 requests of your free quota. If the quota runs out it pauses and goes on by itself from where it stopped.')} />
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
