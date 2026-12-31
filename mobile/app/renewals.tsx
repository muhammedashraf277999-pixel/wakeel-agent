import { useState } from 'react'
import { View } from 'react-native'
import { Bin, dateText, digits, isDate, Snap, useAct } from '../components/care'
import { Say } from '../components/say'
import { Act, Button, Card, Chips, Empty, Field, Glyph, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { DateField } from '../components/time'
import { t } from '../lib/i18n'
import { openFile } from '../lib/transfer'

type Kind = 'subscription' | 'warranty' | 'document'; type Every = 'week' | 'month' | 'quarter' | 'half' | 'year'
type Item = { id: string; kind: Kind; name: string; amount: number | null; coin: string; on: string; every: Every | null; before: number; file: string | null }
type Read = { name: string; kind: Kind; amount: number | null; bought: string | null; months: number | null; date: string | null; every: Every | null }
const kinds = (): { v: Kind; label: string }[] => [{ v: 'subscription', label: t('اشتراك', 'Subscription') }, { v: 'warranty', label: t('ضمان', 'Warranty') }, { v: 'document', label: t('مستند', 'Document') }]
const everies = (): { v: Every | ''; label: string }[] => [{ v: 'month', label: t('كل شهر', 'Monthly') }, { v: 'quarter', label: t('كل 3 شهور', 'Quarterly') }, { v: 'half', label: t('كل 6 شهور', 'Half-yearly') }, { v: 'year', label: t('كل سنة', 'Yearly') }, { v: 'week', label: t('كل أسبوع', 'Weekly') }, { v: '', label: t('مرة واحدة', 'Once') }]
const icon = { subscription: 'repeat', warranty: 'shield-half', document: 'document-text' } as const, away = (d: string) => { const n = new Date(); return Math.round((+new Date(`${d}T12:00:00`) - +new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12)) / 86_400_000) }
const blank = { kind: 'subscription' as Kind, name: '', amount: '', date: '', every: 'month' as Every | '', before: 3, file: null as string | null }
/** What renews and what ends, with a reminder before each. */
export default function Renewals() {
  const c = useColors(), q = useApi<{ renewals: Item[]; monthly: string[] }>('/care', 60_000), { id, busy, error, ok, act } = useAct(), [f, setF] = useState(blank), [found, setFound] = useState(''), d = q.data, set = (v: Partial<typeof blank>) => setF(o => ({ ...o, ...v }))
  const read = (take: () => Promise<string | null>) => act('read', async () => { const file = await take(); if (!file) return; set({ file }); const r = await api<Read>('POST', '/care/receipt', { file }); set({ file, kind: r.kind, name: r.name, amount: r.amount ? String(r.amount) : '', date: r.date ?? '', every: r.kind === 'subscription' ? r.every ?? '' : '', before: r.kind === 'subscription' ? 3 : 30 }); setFound(r.date ? t('راجع الخانات على الفاتورة وبعدها احفظ.', 'Check these against the receipt, then save.') : r.bought ? t(`تاريخ الشرا \u2066${r.bought}\u2069، بس مدة الضمان مش مكتوبة. اكتب آخر يوم.`, `Bought on ${r.bought}, but the length of the warranty is not written. Write its last day.`) : t('التاريخ مش واضح في الصورة. اكتبه بنفسك.', 'The date is not clear in the picture. Write it yourself.')) })
  const date = dateText(f.date), amount = Number(digits(f.amount))
  return <Screen back title={t('الاشتراكات والضمانات', 'Subscriptions and warranties')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Say area="renewals" hint={t('نتفليكس 200 كل شهر يوم 5', 'Netflix 200 monthly on the 5th')} />
    {d?.monthly.length ? <Card><T dim size={13}>{t('اشتراكاتك في الشهر حوالي', 'Your subscriptions, about each month')}</T><T size={26} w={700} style={{ lineHeight: 38 }}>{d.monthly.join(' + ')}</T></Card> : null}
    <Rise><Card style={{ gap: 12 }}><Row><Glyph icon="receipt" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('ضيف واحد', 'Add one')}</T><T size={13} dim>{t('صوّر الفاتورة وهو يملا الخانات، أو اكتبها.', 'Photograph the receipt to fill this in, or write it.')}</T></View></Row>
      <Snap title={t('صوّر الفاتورة', 'Photograph the receipt')} busy={busy === 'read'} disabled={!!busy} onPhoto={read} />
      {found ? <Note text={found} /> : null}
      <Chips value={f.kind} onChange={kind => set({ kind, before: kind === 'subscription' ? 3 : 30 })} items={kinds()} />
      <Field label={t('الاسم', 'Name')} placeholder={f.kind === 'subscription' ? t('نت البيت', 'Home internet') : f.kind === 'warranty' ? t('التلاجة', 'The fridge') : t('جواز السفر', 'Passport')} value={f.name} onChangeText={name => set({ name })} maxLength={100} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><DateField label={f.kind === 'subscription' ? t('ميعاد التجديد الجاي', 'Next renewal') : t('بيخلص يوم', 'Ends on')} value={f.date} onChange={v => set({ date: v })} /></View><View style={{ width: 120 }}><Field ltr label={t('المبلغ', 'Price')} keyboardType="decimal-pad" value={f.amount} onChangeText={v => set({ amount: v })} maxLength={15} /></View></Row>
      {f.kind === 'subscription' ? <Chips value={f.every} onChange={every => set({ every })} items={everies()} /> : null}
      <T size={14} w={500}>{t('فكرني قبلها', 'Remind me before')}</T><Chips value={f.before} onChange={before => set({ before })} items={[1, 3, 7, 30, 60].map(v => ({ v, label: v === 1 ? t('يوم', '1 day') : v === 30 ? t('شهر', '30 days') : v === 60 ? t('شهرين', '60 days') : t(`${v} أيام`, `${v} days`) }))} />
      <Button icon="checkmark" busy={busy === 'add'} disabled={!!busy} need={[f.name.trim().length < 2 && t('الاسم', 'the name'), !isDate(date) && t('التاريخ', 'the date'), !!f.amount.trim() && !(amount > 0) && t('المبلغ (رقم)', 'the price as a number')]} title={t('احفظ', 'Save')} onPress={() => act('add', async () => { const r = await api<{ text: string }>('POST', '/care/renewals', { id, kind: f.kind, name: f.name.trim(), amount: f.amount.trim() ? amount : null, date, every: f.kind === 'subscription' ? f.every || null : null, before: f.before, file: f.file }); setF(blank); setFound(''); return r })} /></Card></Rise>
    {!d ? q.error ? null : <Skeleton rows={2} /> : d.renewals.length ? d.renewals.map((x, i) => { const n = away(x.on); return <Rise key={x.id} i={i + 1}><Card style={{ gap: 8 }}><Row><Glyph icon={icon[x.kind]} size={36} tone={n >= 0 && n <= x.before ? 'warn' : 'soft'} /><View style={{ flex: 1 }}><T w={700}>{x.name}</T><T size={13} dim>{[kinds().find(k => k.v === x.kind)!.label, x.every ? everies().find(e => e.v === x.every)!.label : '', x.amount ? `${x.amount.toLocaleString('en-US')} ${x.coin === 'EGP' ? t('جنيه', 'EGP') : x.coin}` : ''].filter(Boolean).join(' · ')}</T></View>
      <View style={{ alignItems: 'flex-end' }}><T size={14} w={700} color={n < 0 ? c.dim : n <= x.before ? c.bad : c.accent}>{n < 0 ? t('خلص', 'Ended') : n === 0 ? t('النهارده', 'Today') : n === 1 ? t('بكرة', 'Tomorrow') : t(`بعد ${n} يوم`, `In ${n} days`)}</T><T size={12} dim>{x.on}</T></View><Bin label={t(`امسح ${x.name}`, `Delete ${x.name}`)} what={t(`تمسح "${x.name}"؟`, `Delete "${x.name}"?`)} disabled={!!busy} onPress={() => act(x.id, () => api('DELETE', `/care/renewals/${x.id}`))} /></Row>
      {x.file ? <Row><Act icon="receipt-outline" title={t('افتح الفاتورة', 'Open the receipt')} onPress={() => act('open', () => openFile(x.file!))} /></Row> : null}</Card></Rise> })
      : <Empty icon="shield-half-outline" title={t('لسه مفيش حاجة متسجلة', 'Nothing kept yet')} text={t('أو ابعت صورة الفاتورة في تيليجرام وقول: "سجل الضمان ده سنتين".', 'Or send the receipt in Telegram: "keep this two-year warranty".')} />}
  </Screen>
}
