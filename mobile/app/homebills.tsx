import { useState } from 'react'
import { View } from 'react-native'
import { Bars, Bin, cash, digits, Head, Snap, useKeep } from '../components/care'
import { Say } from '../components/say'
import { Button, Card, Chips, Empty, Field, Note, Rise, Row, Screen, Skeleton, T, useColors, type IconName } from '../components/ui'
import { api } from '../lib/api'
import { t } from '../lib/i18n'

type Kind = 'electricity' | 'water' | 'gas' | 'internet' | 'phone' | 'other'
type Bill = { id: string; kind: Kind; month: string; amount: number | null; coin: string; reading: number | null; usual: number | null; up: number | null; used: number | null }
const kinds = (): { v: Kind; label: string }[] => [{ v: 'electricity', label: t('كهربا', 'Electricity') }, { v: 'water', label: t('مية', 'Water') }, { v: 'gas', label: t('غاز', 'Gas') }, { v: 'internet', label: t('نت', 'Internet') }, { v: 'phone', label: t('تليفون', 'Phone') }, { v: 'other', label: t('تانية', 'Other') }]
const icon: Record<Kind, IconName> = { electricity: 'flash', water: 'water', gas: 'flame', internet: 'wifi', phone: 'call', other: 'receipt' }, now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
/** Home bills and meters, each beside the months before it. */
export default function HomeBills() {
  const c = useColors(), { q, d, busy, ok, wrong, send, act } = useKeep<{ bills: Bill[] }>(), [f, setF] = useState({ kind: 'electricity' as Kind, month: now(), amount: '', reading: '' }), [read, setRead] = useState(false), set = (v: Partial<typeof f>) => setF(o => ({ ...o, ...v })), no = (s: string) => Number(digits(s)), month = digits(f.month).replace(/\//g, '-')
  const look = (take: () => Promise<string | null>) => act('read', async () => { const file = await take(); if (!file) return; const r = await api<{ kind: Kind; amount: number | null; reading: number | null; month: string | null }>('POST', '/keep/bill-photo', { file }); set({ kind: r.kind, amount: r.amount === null ? '' : String(r.amount), reading: r.reading === null ? '' : String(r.reading), month: r.month ?? '' }); setRead(true) })
  const have = kinds().filter(k => d?.bills.some(b => b.kind === k.v))
  return <Screen back title={t('فواتير البيت', 'Home bills')} onRefresh={() => q.refetch()}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    <Say area="home_bills" hint={t('كهربا الشهر ده 420', 'Electricity this month 420')} />
    <Rise><Card style={{ gap: 12 }}><Head icon="flash" title={t('فاتورة أو عداد', 'A bill or a meter')} sub={t('صوّرها، وأنا أقارنها بالشهور اللي فاتت وأنبهك لو زادت.', 'Photograph it: it is set beside the months before, and you are told if it rose.')} />
      <Snap title={t('صوّر الفاتورة أو العداد', 'Photograph it')} busy={busy === 'read'} disabled={!!busy} onPhoto={look} />
      {read ? <Note text={t('راجع الأرقام على الورقة وبعدها احفظ.', 'Check the numbers against the paper, then save.')} /> : null}
      <Chips value={f.kind} onChange={kind => set({ kind })} items={kinds()} />
      <Field ltr label={t('شهر الاستهلاك', 'Month of use')} placeholder="2026-12" keyboardType="numbers-and-punctuation" value={f.month} onChangeText={v => set({ month: v })} maxLength={7} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Field ltr label={t('المبلغ', 'Amount')} keyboardType="decimal-pad" value={f.amount} onChangeText={amount => set({ amount })} maxLength={12} /></View><View style={{ flex: 1 }}><Field ltr label={t('قراية العداد', 'Meter reading')} placeholder={t('اختياري', 'Optional')} keyboardType="decimal-pad" value={f.reading} onChangeText={reading => set({ reading })} maxLength={12} /></View></Row>
      <Button icon="checkmark" busy={busy === 'add'} disabled={!!busy} need={[!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && t('الشهر زي 2026-12', 'the month, like 2026-12'), (!(f.amount.trim() || f.reading.trim()) || !(no(f.amount) >= 0) || !(no(f.reading) >= 0)) && t('المبلغ أو قراءة العداد', 'the amount or the reading')]} title={t('احفظ وقارن', 'Save and compare')} onPress={() => send('bills', 'add', { action: 'add', kind: f.kind, month, ...(f.amount.trim() ? { amount: no(f.amount) } : {}), ...(f.reading.trim() ? { reading: no(f.reading) } : {}) }, () => { set({ amount: '', reading: '' }); setRead(false) })} /></Card></Rise>
    {!d ? q.error ? null : <Skeleton rows={2} /> : have.length ? have.map((k, i) => { const l = d.bills.filter(b => b.kind === k.v), paid = l.filter(b => b.amount !== null); return <Rise key={k.v} i={i + 1}><Card style={{ gap: 10 }}><Head icon={icon[k.v]} title={k.label} tone={(l[0].up ?? 0) >= 25 ? 'warn' : 'soft'} sub={l[0].usual ? t(`المتوسط ${cash(l[0].usual, l[0].coin)}`, `Usually ${cash(l[0].usual, l[0].coin)}`) : t('هقارن من الفاتورة الجاية', 'Compared from the next bill')}>{l[0].up ? <T w={700} color={l[0].up > 0 ? c.bad : c.accent}>{l[0].up > 0 ? t(`زادت ${l[0].up}%`, `Up ${l[0].up}%`) : t(`قلت ${-l[0].up}%`, `Down ${-l[0].up}%`)}</T> : null}</Head>
      <Bars values={[...paid].reverse().map(b => b.amount!)} label={k.label} />
      {l.slice(0, 12).map(b => <Row key={b.id} style={{ gap: 4 }}><T size={14} dim style={{ width: 72 }}>{b.month}</T><View style={{ flex: 1 }}><T w={500}>{b.amount === null ? t('عداد بس', 'Meter only') : cash(b.amount, b.coin)}</T>{b.reading !== null ? <T size={12} dim>{t(`القراية ${b.reading}${b.used !== null ? `، استهلاك ${b.used}` : ''}`, `Reading ${b.reading}${b.used !== null ? `, used ${b.used}` : ''}`)}</T> : null}</View><Bin label={t(`امسح ${k.label} ${b.month}`, `Delete ${k.label} ${b.month}`)} what={t('تمسح الفاتورة دي؟', 'Delete this bill?')} disabled={!!busy} onPress={() => send('bills', b.id, { action: 'remove', name: b.id })} /></Row>)}</Card></Rise> })
      : <Empty icon="flash-outline" title={t('لسه مفيش فواتير', 'No bills yet')} text={t('أو ابعت صورة الفاتورة في تيليجرام وقول: "سجل فاتورة الكهربا".', 'Or send the photo in Telegram: "keep this electricity bill".')} />}
  </Screen>
}
