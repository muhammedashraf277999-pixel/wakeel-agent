import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { TimeField } from '../components/time'
import { Button, Card, Chips, Field, Note, Row, Screen, T } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { clock, dayName, t } from '../lib/i18n'

const ready = (): { name: string; steps: string[] }[] => [
  { name: t('أخبار وملف PDF', 'News to PDF'), steps: [t('هات أهم أخبار النهارده عن الذكاء الاصطناعي من كذا مصدر، بالروابط والتواريخ.', 'Get the main news of today on artificial intelligence from several sources, with links and dates.'), t('لخص الأخبار دي في 10 نقاط بأهم الأرقام، وسيب الروابط.', 'Sum these up in 10 points with the main figures. Keep the links.'), t('اعمل من الملخص ملف PDF مرتب باسم فيه تاريخ النهارده.', 'Make a tidy PDF of the summary, with the date in its name.')] },
  { name: t('متابعة منافس', 'Watch a competitor'), steps: [t('دوّر على جديد شركة ... الأسبوع ده: منتجات وأسعار وعروض، بالروابط.', 'Find what is new this week at the company ...: products, prices and offers, with links.'), t('قارن الجديد بمنتجاتي واكتب 3 فرص و3 مخاطر.', 'Compare it with my products and write 3 openings and 3 risks.'), t('اكتب خطة من 5 خطوات للأسبوع الجاي في ملف Word.', 'Write a plan of 5 steps for next week in a Word file.')] },
  { name: t('مقال كامل', 'Full article'), steps: [t('ابحث عن موضوع ... واجمع المعلومات المهمة بمصادرها.', 'Research the topic ... and collect what matters with sources.'), t('اكتب من المعلومات دي مقال من 800 كلمة بأسلوب بسيط.', 'Write an article of 800 words from it in a simple style.'), t('راجع المقال: صلّح الأخطاء، وراجع الأرقام بـ check_facts، واحفظ النسخة النهائية Word.', 'Review it: fix mistakes, check figures with check_facts, and save the final version as Word.')] },
]
/** Tasks that run one after another, each with the result of the one before. */
export default function Flow() {
  const client = useQueryClient(), [id] = useState(uuidv7), [title, setTitle] = useState(''), [steps, setSteps] = useState(['', '']), [mode, setMode] = useState<'now' | 'daily' | 'weekly'>('daily'), [time, setTime] = useState('08:00'), [day, setDay] = useState(new Date().getDay()), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const good = steps.map(s => s.trim()).filter(Boolean)
  const start = async () => {
    const at = clock(time); if (mode !== 'now' && !at) return setError(t('اكتب الوقت بالشكل 08:30', 'Write the time as 08:30'))
    if (good.some(s => s.includes(' ... '))) return setError(t('كمّل مكان النقط (...) في الخطوات الأول.', 'Fill in the dots (...) in the steps first.'))
    setBusy(true); setError('')
    try { await api('POST', '/flows', { id, title: title.trim() || good[0].slice(0, 60), steps: good, ...(mode === 'now' ? {} : { cron: `${at![1]} ${at![0]} * * ${mode === 'weekly' ? day : '*'}` }) }); client.invalidateQueries(); router.replace(`/task/${id}`) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Screen back title={t('مهام متسلسلة', 'Task chain')} footer={<Button icon="git-network" busy={busy} disabled={busy || good.length < 2} title={mode === 'now' ? t('شغّل السلسلة', 'Run the chain') : t('احفظ السلسلة', 'Save the chain')} onPress={start} />}>
    <T dim>{t('كل خطوة بتبدأ لوحدها لما اللي قبلها تخلص، وبتاخد نتيجتها وملفاتها. بتوصلك آخر نتيجة بس.', 'Each step starts by itself when the one before it ends, and gets its result and files. Only the last result is sent to you.')}</T>
    <T w={500} size={14}>{t('ابدأ من جاهز', 'Start from a ready one')}</T><Chips value={ready().find(r => r.name === title)?.name ?? ''} onChange={v => { const r = ready().find(x => x.name === v)!; setTitle(r.name); setSteps(r.steps); setError('') }} items={ready().map(r => ({ v: r.name, label: r.name }))} />
    <Field label={t('اسم السلسلة', 'Name')} value={title} onChangeText={setTitle} maxLength={150} />
    {steps.map((s, i) => <Card key={i} style={{ gap: 8 }}><Field multiline label={t(`الخطوة ${i + 1}`, `Step ${i + 1}`)} value={s} onChangeText={v => setSteps(l => l.map((x, n) => (n === i ? v : x)))} maxLength={10000} />
      {steps.length > 2 ? <Button kind="bad" icon="trash" title={t(`امسح الخطوة ${i + 1}`, `Remove step ${i + 1}`)} onPress={() => setSteps(l => l.filter((_, n) => n !== i))} /> : null}</Card>)}
    {steps.length < 8 ? <Button kind="soft" icon="add" title={t('ضيف خطوة', 'Add a step')} onPress={() => setSteps(l => [...l, ''])} /> : null}
    <T w={500} size={14}>{t('إمتى؟', 'When?')}</T><Chips value={mode} onChange={setMode} items={[{ v: 'now', label: t('مرة دلوقتي', 'Once, now') }, { v: 'daily', label: t('كل يوم', 'Every day') }, { v: 'weekly', label: t('كل أسبوع', 'Every week') }]} />
    {mode === 'weekly' ? <Chips value={day} onChange={setDay} items={Array.from({ length: 7 }, (_, i) => ({ v: i, label: dayName(i) }))} /> : null}
    {mode === 'now' ? null : <Row><View style={{ flex: 1 }}><TimeField label={t('الساعة', 'Time')} value={time} onChange={setTime} /></View></Row>}
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
