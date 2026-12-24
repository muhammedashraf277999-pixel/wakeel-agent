import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { BillCard, BillForm, money, type Bill } from '../components/bill'
import { Button, Card, Chips, Empty, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { useApi } from '../lib/api'
import { t } from '../lib/i18n'

/** Who paid, who is late, and the quotes that wait for an answer. */
export default function Bills() {
  const c = useColors(), client = useQueryClient(), q = useApi<Bill[]>('/bills', 15_000), all = q.data ?? [], [show, setShow] = useState<'owed' | 'late' | 'paid' | 'quote'>('owed'), [form, setForm] = useState<{ old?: Bill } | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const inv = all.filter(b => b.kind === 'invoice'), of = { owed: inv.filter(b => b.left), late: inv.filter(b => b.state === 'late'), paid: inv.filter(b => !b.left), quote: all.filter(b => b.kind === 'quote') }, coins = [...new Set(inv.map(b => b.currency))]
  const sum = (l: Bill[], k: 'left' | 'paid') => coins.map(x => [x, l.filter(b => b.currency === x).reduce((n, b) => n + b[k], 0)] as const).filter(([, n]) => n).map(([x, n]) => money(Math.round(n * 100) / 100, x)).join('\n') || '0'
  // Late ones first, then by the day they are due.
  const shown = [...of[show]].sort((a, b) => (show === 'owed' ? (a.due ?? Infinity) - (b.due ?? Infinity) : 0))
  const box = (label: string, value: string, color?: string) => <Card style={{ flex: 1, padding: 12, gap: 2 }}><T size={13} dim>{label}</T><T size={16} w={700} color={color}>{value}</T></Card>
  return <Screen back title={t('الفواتير وعروض السعر', 'Invoices and quotes')} onRefresh={() => q.refetch()} footer={form ? undefined : <Button icon="add" title={t('فاتورة أو عرض سعر', 'New invoice or quote')} onPress={() => { setError(''); setForm({}) }} />}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    {form ? <BillForm key={form.old?.id ?? 'new'} old={form.old} busy={busy} act={act} onDone={() => setForm(null)} /> : <>
      <Row style={{ alignItems: 'stretch' }}>{box(t('ليك', 'Owed to you'), sum(of.owed, 'left'))}{box(t('متأخر', 'Late'), sum(of.late, 'left'), of.late.length ? c.bad : undefined)}{box(t('اتدفع', 'Paid'), sum(inv, 'paid'), c.accent)}</Row>
      <Chips value={show} onChange={setShow} items={[{ v: 'owed', label: t(`لسه (${of.owed.length})`, `Open (${of.owed.length})`) }, { v: 'late', label: t(`متأخرة (${of.late.length})`, `Late (${of.late.length})`) }, { v: 'paid', label: t(`اتدفعت (${of.paid.length})`, `Paid (${of.paid.length})`) }, { v: 'quote', label: t(`عروض سعر (${of.quote.length})`, `Quotes (${of.quote.length})`) }]} />
      {q.isLoading ? <Skeleton rows={3} /> : shown.length ? shown.map(b => <BillCard key={b.id} b={b} act={act} busy={busy} onEdit={() => setForm({ old: b })} />)
        : <View><Empty icon="receipt-outline" title={all.length ? t('مفيش حاجة هنا', 'Nothing here') : t('لسه مفيش فواتير', 'No invoices yet')} text={t('اعمل واحدة من تحت، أو قول للوكيل: "اعمل فاتورة لأحمد بـ 1500 جنيه تصميم لوجو".', 'Make one below, or tell the agent: "invoice Ahmed 1500 for a logo design".')} /></View>}
      <T size={13} dim>{t('هيفكرك بأي فاتورة أول يوم تتأخر، وبعدها كل أسبوع. وما بيبعتش حاجة للعميل.', 'You are reminded on the first late day, then weekly. Nothing is sent to the client.')}</T></>}
  </Screen>
}
