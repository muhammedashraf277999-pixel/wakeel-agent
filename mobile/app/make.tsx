import { useState } from 'react'
import { Choose, Result, useFree } from '../components/free'
import { Looks, type Look } from '../components/looks'
import { Button, Card, Chips, Field, Icon, More, Note, Row, Screen, T, useColors } from '../components/ui'
import { router } from 'expo-router'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

type Kind = 'docx' | 'pdf' | 'pptx' | 'xlsx' | 'design' | 'chart'
const kinds = (): { v: Kind; label: string; hint: string; about: string; want: string }[] => [
  { v: 'pdf', label: 'PDF', hint: t('خطة إطلاق المتجر\n\nالخطوات\n- نختار المورد\n- نجهز الصور', 'Shop launch plan\n\nSteps\n- Choose a supplier\n- Prepare the pictures'), about: t('أول سطر عنوان، والسطر القصير لوحده عنوان فرعي، والشرطة نقطة.', 'The first line is the title, a short line by itself is a heading, a dash is a point.'), want: 'ملف PDF احترافي' },
  { v: 'docx', label: 'Word', hint: '', about: '', want: 'ملف Word احترافي' },
  { v: 'pptx', label: t('عرض', 'Slides'), hint: t('متجر القهوة\n\nليه دلوقتي\n- الطلب زاد\n- المنافسة قليلة', 'The coffee shop\n\nWhy now\n- Demand grew\n- Few competitors'), about: t('كل عنوان قصير يبدأ شريحة، واللي تحته نقطها.', 'Each short heading starts a slide, with its points under it.'), want: 'عرض PowerPoint احترافي' },
  { v: 'xlsx', label: 'Excel', hint: t('البند، المبلغ\nإيجار، 3000\nنور، 450', 'Item, Amount\nRent, 3000\nPower, 450'), about: t('كل صف في سطر وبين الخانات فاصلة. الإجمالي بيتحسب بمعادلة لوحده.', 'One row on each line with commas between cells. The total is added as a formula.'), want: 'ملف Excel بمعادلات' },
  { v: 'design', label: t('بوستر أو بوست', 'Poster or post'), hint: t('عرض الجمعة على القهوة\nخصم 20% طول اليوم\n- توصيل مجاني\n- واي فاي', 'Friday coffee offer\n20% off all day\n- Free delivery\n- Wi-Fi'), about: t('أول سطر العنوان، والتاني جملة تحته، والباقي نقط.', 'The first line is the title, the second goes under it, the rest are points.'), want: 'تصميم' },
  { v: 'chart', label: t('رسم بياني', 'Chart'), hint: t('المبيعات بالشهر\nيناير، 12\nفبراير، 19\nمارس، 27', 'Sales by month\nJanuary, 12\nFebruary, 19\nMarch, 27'), about: t('أول سطر عنوان الرسم، وبعده كل سطر اسم ورقم.', 'The first line is the title, then a name and a number on each line.'), want: 'رسم بياني' },
]
const bare = (s: string) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim(), digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d)[,٬](?=\d{3}\b)/g, '$1')
/** Files and designs. The person's own words are laid out on the device with no model; writing new ones needs a model. */
export default function Make() {
  const c = useColors(), free = useFree(), [kind, setKind] = useState<Kind>('pdf'), [text, setText] = useState(''), [theme, setTheme] = useState<Look>('brand'), [shape, setShape] = useState('post'), [line, setLine] = useState(0), [photo, setPhoto] = useState<string[]>([]), [foot, setFoot] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const all = kinds(), k = all.find(x => x.v === kind)!, how = kind === 'docx' ? all[0] : k, lines = text.split('\n').map(s => s.trim()).filter(Boolean), title = bare(lines[0] ?? '').replace(/^#+\s*/, '').slice(0, 60)
  const lay = () => {
    if (kind === 'design') return free.run('make_design', { shape, theme, title: title || bare(lines[0]), subtitle: lines[1] && !/^[-*•]/.test(lines[1]) ? lines[1] : '', points: lines.slice(lines[1] && !/^[-*•]/.test(lines[1]) ? 2 : 1).map(bare), footer: foot.trim(), ...(photo[0] ? { photo: photo[0] } : {}) })
    if (kind === 'chart') return free.run('make_chart', { title, chart: line ? 'line' : 'bar', data: lines.slice(1).map(l => { const m = digits(bare(l)).match(/^(.*?)[\s,،:：|\t]*(-?\d+(?:\.\d+)?)\s*%?$/); return { name: m?.[1].trim() || l, value: m ? Number(m[2]) : NaN } }) })
    return free.run('make_document', { name: `${title.replace(/[\\/:*?"<>|]/g, ' ').trim() || t('ملف', 'File')}.${kind}`, theme, ...(kind === 'xlsx' ? { table: text } : { content: text, plain: true }) })
  }
  const write = async () => { setBusy(true); setError(''); try { await startChat(`اعمل لي ${k.want} عن: ${text.trim()}\n${kind === 'design' ? `بـ make_design مقاس ${shape}` : kind === 'chart' ? 'بـ make_chart' : `اكتب المحتوى كامل واحفظه بـ make_document بنوع ${kind}`}${theme === 'brand' ? '' : `، والألوان theme=${theme}`}.${photo[0] ? ` استخدم الصورة ${photo[0]} خلفية.` : ''}`, `${k.label}: ${title}`) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('اعمل ملف أو صورة', 'Make a file or picture')} footer={<Row><Button style={{ flex: 1 }} icon="color-wand" busy={free.busy} disabled={free.busy || busy || text.trim().length < 3} title={t('نسّق كلامي', 'Design my words')} onPress={lay} /><Button style={{ flex: 1 }} kind="soft" icon="sparkles" busy={busy} disabled={free.busy || busy || text.trim().length < 3} title={t('اكتبه لي', 'Write it for me')} onPress={write} /></Row>}>
    <Chips value={kind} onChange={v => { setKind(v); free.clear() }} items={all.map(x => ({ v: x.v, label: x.label }))} />
    <Field multiline label={t('كلامك أو الموضوع', 'Your words or the subject')} hint={how.about} placeholder={how.hint} value={text} onChangeText={setText} maxLength={18_000} style={{ minHeight: 150 }} />
    {kind === 'chart' ? <Chips value={line} onChange={setLine} items={[{ v: 0, label: t('أعمدة', 'Bars') }, { v: 1, label: t('خط مع الوقت', 'Line over time') }]} /> : <Looks value={theme} onChange={setTheme} />}
    {kind === 'design' ? <><Chips value={shape} onChange={setShape} items={[{ v: 'post', label: t('بوست طولي', 'Tall post') }, { v: 'square', label: t('مربع', 'Square') }, { v: 'story', label: t('ستوري', 'Story') }, { v: 'wide', label: t('غلاف عريض', 'Wide cover') }]} />
      <More title={t('خلفية وسطر أخير', 'Background and last line')}><Field label={t('السطر الأخير (تليفون أو عنوان)', 'Last line (phone or address)')} value={foot} onChangeText={setFoot} maxLength={160} /><T w={500} size={14}>{t('صورة خلفية', 'Background picture')}</T><Choose ends={/\.(png|jpe?g|webp)$/i} value={photo} onChange={setPhoto} /></More></> : null}
    <Result of={free} />{error ? <Note bad text={error} /> : null}
    <Note text={t('"نسّق كلامي" بيشتغل على جهازك من غير نت ولا موديل: بيرتب كلامك زي ما هو في تصميم جاهز. "اكتبه لي" بيكتب محتوى جديد، ومحتاج نت ومفتاح، أو موديل على الكمبيوتر.', '"Design my words" works on your device with no internet or model: your own words in a finished design. "Write it for me" writes new content and needs the internet and a key, or a model on your computer.')} />
    <Card label={t('قوالب ملفات', 'File templates')} onPress={() => router.push('/templates')}><Row><Icon name="documents" color={c.accent} /><T w={500} style={{ flex: 1 }}>{t('قوالب جاهزة: فاتورة، عرض سعر، سيرة ذاتية، شهادة', 'Ready templates: invoice, quote, CV, certificate')}</T></Row></Card>
  </Screen>
}
