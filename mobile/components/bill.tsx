import { useState } from 'react'
import { View } from 'react-native'
import { api, useApi, uuidv7 } from '../lib/api'
import { getLang, t } from '../lib/i18n'
import { openFile } from '../lib/transfer'
import { inDays, momentOf, timeOf, When } from './day'
import { Button, Card, Chips, Field, Icon, Press, Row, T, useColors } from './ui'

export type Bill = { id: string; space_id: string | null; client: string | null; kind: 'quote' | 'invoice'; number: number; title: string; items: { name: string; qty: number; price: number }[]; amount: number; currency: string; pays: { at: number; amount: number }[]; due: number | null; note: string; paid: number; left: number; state: 'waiting' | 'accepted' | 'refused' | 'paid' | 'part' | 'late' }
type Act = (key: string, fn: () => Promise<unknown>) => Promise<void>
/** "١٬٥٠٠٫٥" or "1,500.5" as 1500.5. */
export const amountOf = (s: string) => Number(s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').replace(/[,٬\s]/g, '') || NaN)
export const money = (n: number, currency: string) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
export const day = (at: number) => new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at))
const states = (b: Bill) => ({ waiting: b.kind === 'quote' ? t('مستني رد', 'Waiting') : t('لسه ما اتدفعش', 'Not paid yet'), accepted: t('اتقبل', 'Accepted'), refused: t('اترفض', 'Refused'), paid: t('مدفوعة', 'Paid'), part: t('مدفوع جزء', 'Part paid'), late: t('متأخرة', 'Late') })[b.state]

export function BillCard({ b, act, busy, onEdit, plain }: { b: Bill; act: Act; busy: string; onEdit: () => void; /** Inside its client's own screen. */ plain?: boolean }) {
  const c = useColors(), [open, setOpen] = useState(false), [part, setPart] = useState(''), [sure, setSure] = useState(false), [next] = useState(uuidv7), [once, setOnce] = useState(uuidv7), late = b.state === 'late', good = b.state === 'paid' || b.state === 'accepted', some = amountOf(part)
  const go = (k: string, fn: () => Promise<unknown>) => () => void act(b.id + k, fn), wait = (k: string) => busy === b.id + k
  const name = `${b.kind === 'quote' ? t('عرض سعر', 'Quote') : t('فاتورة', 'Invoice')} ${b.number}`
  return <Card style={{ gap: 10, ...(late ? { borderColor: c.bad } : {}) }}>
    <Press accessibilityRole="button" accessibilityLabel={`${name} ${b.client ?? ''}`.trim()} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}><Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><T w={700}>{plain || !b.client ? b.title : b.client}</T><T size={13} dim>{name}{plain || !b.client ? '' : ` · ${b.title}`}{b.due ? ` · ${b.kind === 'quote' ? t('ساري لحد', 'valid to') : t('ميعادها', 'due')} ${day(b.due)}` : ''}</T></View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}><T w={700}>{money(b.kind === 'invoice' && b.left ? b.left : b.amount, b.currency)}</T><View style={{ backgroundColor: late ? c.badSoft : good ? c.soft : c.warnSoft, borderRadius: 8, paddingHorizontal: 8 }}><T size={12} w={500} color={late ? c.bad : good ? c.accent : c.warn}>{states(b)}</T></View></View></Row></Press>
    {open ? <>
      {b.items.map((i, n) => <Row key={n}><T size={14} style={{ flex: 1 }}>{i.name}</T><T size={14} dim>{i.qty} × {i.price}</T></Row>)}
      {b.pays.map((p, n) => <Row key={`p${n}`}><Icon size={16} name="checkmark-circle" color={c.accent} /><T size={14} style={{ flex: 1 }}>{t('اتدفع', 'Paid')} {day(p.at)}</T><T size={14}>{money(p.amount, b.currency)}</T></Row>)}
      {b.note ? <T size={14} dim>{b.note}</T> : null}
      {b.kind === 'invoice' && b.left ? <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('جزء من المبلغ (اختياري)', 'Part of it (optional)')} keyboardType="decimal-pad" placeholder={String(b.left)} value={part} onChangeText={setPart} maxLength={15} /></View>
        <Button icon="checkmark" busy={wait('pay')} disabled={!!busy || !!part.trim() && !(some > 0)} title={t('اتدفع', 'Paid')} onPress={go('pay', async () => { await api('POST', `/bills/${b.id}/pay`, { id: once, amount: part.trim() ? some : null }); setPart(''); setOnce(uuidv7()) })} /></Row> : null}
      {b.kind === 'quote' && b.state !== 'accepted' ? <Row><Button style={{ flex: 1 }} icon="checkmark" busy={wait('yes')} disabled={!!busy} title={t('اتقبل، اعمل فاتورة', 'Accepted, make an invoice')} onPress={go('yes', () => api('POST', `/bills/${b.id}/answer`, { yes: true, invoice: next }))} />{b.state === 'waiting' ? <Button kind="soft" busy={wait('no')} disabled={!!busy} title={t('اترفض', 'Refused')} onPress={go('no', () => api('POST', `/bills/${b.id}/answer`, { yes: false, invoice: next }))} /> : null}</Row> : null}
      <Row><Button style={{ flex: 1 }} kind="soft" icon="document" busy={wait('pdf')} disabled={!!busy} title="PDF" onPress={go('pdf', async () => { const id = uuidv7(); await api('POST', `/bills/${b.id}/pdf`, { id }); await openFile(id) })} /><Button style={{ flex: 1 }} kind="soft" icon="create-outline" disabled={!!busy} title={t('تعديل', 'Edit')} onPress={onEdit} /></Row>
      <Row>{b.pays.length ? <Button style={{ flex: 1 }} kind="soft" busy={wait('un')} disabled={!!busy} title={t('الغي آخر دفعة', 'Undo the last payment')} onPress={go('un', () => api('POST', `/bills/${b.id}/unpay`, {}))} /> : null}<Button style={{ flex: 1 }} kind="bad" icon="trash-outline" busy={wait('del')} disabled={!!busy} title={sure ? t('متأكد؟ دوس تاني', 'Sure? Tap again') : t('حذف', 'Delete')} onPress={() => (sure ? go('del', () => api('DELETE', `/bills/${b.id}`))() : setSure(true))} /></Row></> : null}
  </Card>
}

/** A quote or an invoice, new or changed. `space` is the client it belongs to when that is known already. */
export function BillForm({ old, space, busy, act, onDone }: { old?: Bill; space?: string; busy: string; act: Act; onDone: () => void }) {
  const c = useColors(), rooms = useApi<{ id: string; title: string }[]>('/spaces'), [id] = useState(old?.id ?? uuidv7()), [fresh] = useState(uuidv7), [kind, setKind] = useState<Bill['kind']>(old?.kind ?? 'invoice'), [who, setWho] = useState(old?.space_id ?? space ?? ''), [person, setPerson] = useState('')
  const [title, setTitle] = useState(old?.title ?? ''), [items, setItems] = useState((old?.items.length ? old.items : [{ name: '', qty: 1, price: old?.amount ?? '' }]).map(i => ({ name: i.name, qty: String(i.qty), price: String(i.price) }))), [currency, setCurrency] = useState(old?.currency ?? 'EGP'), [due, setDue] = useState(old?.due ? momentOf(old.due) : inDays(14)), [note, setNote] = useState(old?.note ?? '')
  const list = items.filter(i => i.name.trim() || i.price.trim()), rows = list.map(i => ({ name: i.name.trim() || title.trim(), qty: amountOf(i.qty), price: amountOf(i.price) })), good = rows.length > 0 && rows.every(r => r.qty > 0 && r.price >= 0), total = good ? Math.round(rows.reduce((n, r) => n + r.qty * r.price, 0) * 100) / 100 : 0
  const change = (n: number, k: 'name' | 'qty' | 'price') => (v: string) => setItems(l => l.map((x, j) => (j === n ? { ...x, [k]: v } : x)))
  const save = () => void act('save', async () => {
    const at = timeOf(due); let to = who
    if (!to) { if (!person.trim()) throw new Error(t('اختار العميل أو اكتب اسمه', 'Choose the client or write their name')); await api('POST', '/spaces', { id: fresh, title: person.trim() }); to = fresh }
    await api('POST', '/bills', { id, space: to, kind, title: title.trim(), items: rows, currency, due: at, note: note.trim() }); onDone()
  })
  return <Card style={{ gap: 12 }}><T w={700}>{old ? t('تعديل', 'Edit') : t('جديد', 'New')}</T>
    {old ? null : <Chips value={kind} onChange={setKind} items={[{ v: 'invoice', label: t('فاتورة', 'Invoice') }, { v: 'quote', label: t('عرض سعر', 'Quote') }]} />}
    {space ? null : <><T w={500} size={14}>{t('العميل', 'Client')}</T><Chips value={who} onChange={setWho} items={[...(rooms.data ?? []).slice(0, 20).map(r => ({ v: r.id, label: r.title })), { v: '', label: t('عميل جديد', 'New client') }]} />{who ? null : <Field label={t('اسم العميل', 'Client name')} value={person} onChangeText={setPerson} maxLength={100} />}</>}
    <Field label={t('عن إيه؟', 'What is it for?')} placeholder={t('تصميم موقع', 'A website design')} value={title} onChangeText={setTitle} maxLength={200} />
    {items.map((i, n) => <View key={n} style={{ gap: 8, borderTopWidth: n ? 1 : 0, borderColor: c.line, paddingTop: n ? 12 : 0 }}><Field label={items.length > 1 ? t(`البند ${n + 1}`, `Item ${n + 1}`) : t('البند (اختياري)', 'Item (optional)')} value={i.name} onChangeText={change(n, 'name')} maxLength={200} />
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('الكمية', 'Quantity')} keyboardType="decimal-pad" value={i.qty} onChangeText={change(n, 'qty')} maxLength={12} /></View><View style={{ flex: 2 }}><Field ltr label={t('سعر الواحد', 'Price for one')} keyboardType="decimal-pad" value={i.price} onChangeText={change(n, 'price')} maxLength={15} /></View>
        {items.length > 1 ? <Press accessibilityRole="button" accessibilityLabel={t(`شيل البند ${n + 1}`, `Remove item ${n + 1}`)} onPress={() => setItems(l => l.filter((_, j) => j !== n))} style={{ padding: 14 }}><Icon name="close" color={c.bad} /></Press> : null}</Row></View>)}
    {items.length < 50 ? <Button kind="soft" icon="add" title={t('بند كمان', 'Another item')} onPress={() => setItems(l => [...l, { name: '', qty: '1', price: '' }])} /> : null}
    <T w={500} size={14}>{t('العملة', 'Currency')}</T><Chips value={currency} onChange={setCurrency} items={[...new Set(['EGP', 'USD', 'SAR', 'AED', 'EUR', currency])].map(v => ({ v, label: v }))} />
    <When label={kind === 'quote' ? t('ساري لحد', 'Valid until') : t('ميعاد الدفع', 'Due')} value={due} onChange={setDue} days={[0, 7, 14, 30]} />
    <Field multiline label={t('شروط أو ملاحظات (بتظهر في الورقة)', 'Terms or notes (shown on the paper)')} value={note} onChangeText={setNote} maxLength={2000} style={{ minHeight: 80 }} />
    <Row><T dim style={{ flex: 1 }}>{t('الإجمالي', 'Total')}</T><T size={22} w={700}>{money(total, currency)}</T></Row>
    <Row><Button style={{ flex: 1 }} busy={busy === 'save'} disabled={!!busy || !title.trim() || !(total > 0)} title={t('احفظ', 'Save')} onPress={save} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={onDone} /></Row></Card>
}
