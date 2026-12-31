import { useState } from 'react'
import { View } from 'react-native'
import { away, Bin, dateText, isDate, digits, Head, inDays, useKeep } from '../components/care'
import { Say } from '../components/say'
import { Act, Acts, Button, Card, Chips, Empty, Field, More, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { startChat } from '../lib/ask'
import { DateField } from '../components/time'
import { t } from '../lib/i18n'

type Day = { id: string; name: string; what: string; year: number | null; before: number; budget: number | null; on: string }
const whats = () => ['عيد ميلاد', 'عيد جواز', 'ذكرى'].map((v, i) => ({ v, label: [t('عيد ميلاد', 'Birthday'), t('عيد جواز', 'Anniversary'), t('ذكرى', 'Memory')][i] })), blank = { name: '', what: 'عيد ميلاد', date: '', budget: '', before: 7 }
/** The days of the people one cares about, told in time for a gift. */
export default function Occasions() {
  const c = useColors(), { q, d, busy, ok, wrong, send, act } = useKeep<{ occasions: Day[] }>(), [f, setF] = useState(blank), set = (v: Partial<typeof blank>) => setF(o => ({ ...o, ...v })), typed = dateText(f.date), date = isDate(typed) && +typed.slice(0, 4) >= new Date().getFullYear() ? typed.slice(5) : typed.replace(/^(\d{1,2})-(\d{1,2})$/, (_, m, k) => `${m.padStart(2, '0')}-${k.padStart(2, '0')}`), budget = Number(digits(f.budget))
  const who = (x: Day) => `${x.what} ${x.name}`
  return <Screen back title={t('مناسبات العيلة', 'Family occasions')} onRefresh={() => q.refetch()}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    <Say area="occasions" hint={t('عيد ميلاد ماما 14 مارس', 'Mum’s birthday is 14 March')} />
    {!d ? q.error ? null : <Skeleton rows={2} /> : d.occasions.map((x, i) => <Rise key={x.id} i={i}><Card style={{ gap: 10 }}><Head icon="gift" title={x.name} tone={away(x.on) <= x.before ? 'warn' : 'soft'} sub={`${whats().find(w => w.v === x.what)?.label ?? x.what}${x.year ? t(` · هيبقى ${+x.on.slice(0, 4) - x.year} سنة`, ` · ${+x.on.slice(0, 4) - x.year} years`) : ''}`}><View style={{ alignItems: 'flex-end' }}><T size={14} w={700} color={away(x.on) <= x.before ? c.bad : c.accent}>{inDays(x.on)}</T><T size={12} dim>{x.on}</T></View><Bin label={t(`امسح ${x.name}`, `Delete ${x.name}`)} what={t(`تمسح ${who(x)}؟`, `Delete ${who(x)}?`)} disabled={!!busy} onPress={() => send('occasions', x.id, { action: 'remove', name: x.id })} /></Head>
      <Acts><Act icon="chatbubble-ellipses-outline" title={t('اكتب تهنئة', 'Write a greeting')} disabled={!!busy} onPress={() => void act('w', () => startChat(`اكتب 3 تهاني قصيرة وصادقة بمناسبة ${who(x)}: واحدة دافية، وواحدة خفيفة الدم، وواحدة رسمية. جاهزين للنسخ، ومن غير ما تبعتهم لحد.`, who(x)))} /><Act icon="gift-outline" title={t('فكرة هدية', 'Gift ideas')} disabled={!!busy} onPress={() => void act('g', () => startChat(`اقترح 5 أفكار هدية بمناسبة ${who(x)}${x.year ? `، وهيبقى عنده ${+x.on.slice(0, 4) - x.year} سنة` : ''}${x.budget ? `، والميزانية ${x.budget} جنيه بالكتير` : ''}. اسألني الأول سؤال واحد عن اهتماماته لو محتاج، وابحث عن أسعار تقريبية بروابطها.`, t(`هدية ${x.name}`, `A gift for ${x.name}`)))} /></Acts></Card></Rise>)}
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="add-circle" title={t('مناسبة جديدة', 'New occasion')} sub={t('هفكرك قبلها، وفي يومها ومعاها تهنئة جاهزة.', 'You are told before, and on the day with a ready greeting.')} />
      <Chips value={f.what} onChange={what => set({ what })} items={whats()} />
      <Field label={t('مين؟', 'Who?')} placeholder={t('ماما', 'Mum')} value={f.name} onChangeText={name => set({ name })} maxLength={100} />
      <DateField label={t('التاريخ', 'Date')} value={f.date} onChange={v => set({ date: v })} /><T size={13} dim>{t('اختار سنة الميلاد نفسها لو عايزني أحسب السن. لو مش عارفها سيب السنة دي.', 'Choose the real year to have the years counted. Leave this year if you do not know it.')}</T>
      <More><T size={14} w={500}>{t('فكرني قبلها', 'Remind me before')}</T><Chips value={f.before} onChange={before => set({ before })} items={[3, 7, 14, 30].map(v => ({ v, label: t(`${v} ${v <= 10 ? 'أيام' : 'يوم'}`, `${v} days`) }))} /><Field ltr label={t('ميزانية الهدية بالجنيه', 'Gift budget, EGP')} keyboardType="decimal-pad" value={f.budget} onChangeText={v => set({ budget: v })} maxLength={10} /></More>
      <Button icon="checkmark" busy={busy === 'add'} disabled={!!busy} need={[f.name.trim().length < 2 && t('مين', 'who'), !/^(\d{4}-)?\d\d-\d\d$/.test(date) && t('التاريخ', 'the date')]} title={t('احفظ', 'Save')} onPress={() => send('occasions', 'add', { action: 'add', name: f.name.trim(), what: f.what, date, before: f.before, ...(budget > 0 ? { budget } : {}) }, () => setF(blank))} /></Card></Rise>
    {d && !d.occasions.length ? <Empty icon="gift-outline" title={t('لسه مفيش مناسبات', 'No occasions yet')} text={t('أو قول: "عيد ميلاد ماما 14 مارس".', 'Or say: "mum\'s birthday is 14 March".')} /> : null}
  </Screen>
}
