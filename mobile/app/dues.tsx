import { useState } from 'react'
import { View } from 'react-native'
import { Bin, cash, dateText, digits, Fill, Head, inDays, away, isDate, useKeep } from '../components/care'
import { Say } from '../components/say'
import { Act, Acts, Button, Card, Chips, Empty, Field, Note, Rise, Row, Screen, Skeleton, T, useColors, type IconName } from '../components/ui'
import { DateField } from '../components/time'
import { t } from '../lib/i18n'

type Kind = 'loan' | 'circle' | 'owe' | 'lent'
type Due = { id: string; kind: Kind; name: string; amount: number; coin: string; count: number; paid: number; got: boolean; left: number; next: string | null; turnOn: string | null; done: boolean }
const kinds = (): { v: Kind; label: string }[] => [{ v: 'loan', label: t('قسط', 'Installments') }, { v: 'circle', label: t('جمعية', 'Saving circle') }, { v: 'owe', label: t('عليا سلفة', 'I borrowed') }, { v: 'lent', label: t('ليا سلفة', 'I lent') }]
const icon: Record<Kind, IconName> = { loan: 'card', circle: 'people', owe: 'arrow-up-circle', lent: 'arrow-down-circle' }, blank = { kind: 'loan' as Kind, name: '', amount: '', count: '', paid: '', date: '', turn: '' }
/** Installments, saving circles and debts, with a reminder before each payment. */
export default function Dues() {
  const c = useColors(), { q, d, busy, ok, wrong, send } = useKeep<{ dues: Due[]; totals: { owe: string; lent: string; month: string } }>(), [f, setF] = useState(blank), [open, setOpen] = useState(false), set = (v: Partial<typeof blank>) => setF(o => ({ ...o, ...v }))
  const many = f.kind === 'loan' || f.kind === 'circle', no = (s: string) => Number(digits(s)), form = open || (d && !d.dues.length)
  const need = [f.name.trim().length < 2 && (many ? t('الاسم', 'the name') : t('مع مين', 'with whom')), !(no(f.amount) > 0) && t('المبلغ', 'the amount'), many && !(no(f.count) > 0) && (f.kind === 'loan' ? t('كام قسط', 'how many') : t('كام واحد', 'how many people')), (many || !!f.date.trim()) && !isDate(f.date) && t('يوم أول دفعة', 'the date')]
  const box = (label: string, v: string, color?: string) => <Card style={{ flex: 1, padding: 12, gap: 2 }}><T size={13} dim>{label}</T><T size={16} w={700} color={color}>{v || '0'}</T></Card>
  return <Screen back title={t('الأقساط والجمعيات', 'Installments and debts')} onRefresh={() => q.refetch()} footer={form ? undefined : <Button icon="add" title={t('ضيف قسط أو جمعية أو سلفة', 'Add one')} onPress={() => setOpen(true)} />}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    <Say area="dues" hint={t('سلفت أحمد 500 لأول الشهر', 'I lent Ahmed 500 until the 1st')} />
    {d?.dues.length ? <Row style={{ alignItems: 'stretch' }}>{box(t('الشهر ده', 'This month'), d.totals.month, c.accent)}{box(t('عليك', 'You owe'), d.totals.owe)}{box(t('ليك', 'Owed to you'), d.totals.lent)}</Row> : null}
    {form ? <Rise><Card style={{ gap: 12 }}><Head icon="wallet" title={t('ضيف واحد', 'Add one')} sub={t('هفكرك قبل كل دفعة بيومين، وفي يومها.', 'You are reminded two days before each payment, and on the day.')} />
      <Chips value={f.kind} onChange={kind => set({ kind })} items={kinds()} />
      <Field label={f.kind === 'owe' || f.kind === 'lent' ? t('مع مين؟', 'With whom?') : t('الاسم', 'Name')} placeholder={f.kind === 'loan' ? t('الموبايل', 'The phone') : f.kind === 'circle' ? t('جمعية الشغل', 'Work circle') : t('أحمد', 'Ahmed')} value={f.name} onChangeText={name => set({ name })} maxLength={100} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Field ltr label={many ? t('الدفعة كام؟', 'Each payment') : t('المبلغ', 'Amount')} keyboardType="decimal-pad" value={f.amount} onChangeText={amount => set({ amount })} maxLength={15} /></View>{many ? <View style={{ flex: 1 }}><Field ltr label={f.kind === 'loan' ? t('كام قسط؟', 'How many?') : t('كام واحد؟', 'How many people?')} keyboardType="number-pad" value={f.count} onChangeText={count => set({ count })} maxLength={3} /></View> : null}</Row>
      <DateField optional={!many} label={many ? t('أول دفعة يوم', 'First payment') : t('ميعاد السداد (اختياري)', 'Due (optional)')} value={f.date} onChange={date => set({ date })} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Field ltr label={many ? t('دفعت كام دفعة؟', 'Payments made') : t('اتدفع منها', 'Paid so far')} placeholder="0" keyboardType="decimal-pad" value={f.paid} onChangeText={paid => set({ paid })} maxLength={15} /></View>{f.kind === 'circle' ? <View style={{ flex: 1 }}><Field ltr label={t('دورك رقم كام؟', 'Your turn')} keyboardType="number-pad" value={f.turn} onChangeText={turn => set({ turn })} maxLength={3} /></View> : null}</Row>
      <Row><Button style={{ flex: 1 }} icon="checkmark" busy={busy === 'add'} disabled={!!busy} need={need} title={t('احفظ', 'Save')} onPress={() => send('dues', 'add', { action: 'add', kind: f.kind, name: f.name.trim(), amount: no(f.amount), ...(many ? { count: no(f.count) } : {}), ...(f.date.trim() ? { date: dateText(f.date) } : {}), ...(f.paid.trim() ? { paid: no(f.paid) } : {}), ...(f.kind === 'circle' && f.turn.trim() ? { turn: no(f.turn) } : {}) }, () => { setF(blank); setOpen(false) })} />{d?.dues.length ? <Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setOpen(false)} /> : null}</Row></Card></Rise> : null}
    {!d ? q.error ? null : <Skeleton rows={2} /> : d.dues.map((x, i) => { const two = x.kind === 'loan' || x.kind === 'circle', late = !!x.next && away(x.next) < 0; return <Rise key={x.id} i={i + 1}><Card style={{ gap: 10, opacity: x.done ? 0.6 : 1 }}>
      <Head icon={icon[x.kind]} title={x.name} tone={late ? 'warn' : 'soft'} sub={two ? t(`${cash(x.amount, x.coin)} كل شهر`, `${cash(x.amount, x.coin)} a month`) : kinds().find(k => k.v === x.kind)!.label}>{x.next ? <View style={{ alignItems: 'flex-end' }}><T size={14} w={700} color={away(x.next) <= 2 ? c.bad : c.accent}>{inDays(x.next)}</T><T size={12} dim>{x.next}</T></View> : null}<Bin label={t(`امسح ${x.name}`, `Delete ${x.name}`)} what={t(`تمسح "${x.name}"؟`, `Delete "${x.name}"?`)} disabled={!!busy} onPress={() => send('dues', x.id, { action: 'remove', name: x.id })} /></Head>
      <Fill part={two ? x.paid / x.count : x.paid / x.amount} label={x.name} />
      <T size={13} dim>{x.left ? t(`فاضل ${cash(x.left, x.coin)}${two ? ` (${x.count - x.paid} من ${x.count})` : ''}`, `${cash(x.left, x.coin)} left${two ? ` (${x.count - x.paid} of ${x.count})` : ''}`) : t('خلصت كلها 🎉', 'All paid 🎉')}</T>
      {x.turnOn ? <T size={14} w={500} color={c.accent}>{t(`دورك ${inDays(x.turnOn)} (\u2066${x.turnOn}\u2069)، هتقبض ${cash(x.amount * x.count, x.coin)}`, `Your turn: ${x.turnOn}, ${cash(x.amount * x.count, x.coin)}`)}</T> : null}
      {x.done ? null : <Acts>{x.left ? <Act icon="checkmark" title={x.kind === 'lent' ? t('رجعت', 'Paid back') : two ? t('دفعت الدفعة', 'Paid this one') : t('سددتها', 'Paid it')} disabled={!!busy} onPress={() => send('dues', x.id, { action: 'pay', name: x.id, was: x.paid })} /> : null}{x.turnOn && away(x.turnOn) <= 3 ? <Act icon="cash-outline" title={t('قبضت الجمعية', 'I collected it')} disabled={!!busy} onPress={() => send('dues', x.id, { action: 'got', name: x.id })} /> : null}</Acts>}</Card></Rise> })}
    {d && !d.dues.length ? <Empty icon="wallet-outline" title={t('لسه مفيش حاجة عليك', 'Nothing kept yet')} text={t('أو قول: "عليا قسط الموبايل 1200 كل شهر، 10 أقساط، أولهم 5 يناير".', 'Or say: "my phone installment is 1200 a month, 10 payments, from 5 January".')} /> : null}
  </Screen>
}
