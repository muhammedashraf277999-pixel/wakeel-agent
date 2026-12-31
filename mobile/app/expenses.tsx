import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { Say } from '../components/say'
import { Button, Card, Empty, Field, Icon, Note, Press, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { t, when } from '../lib/i18n'
import { useQuery } from '@tanstack/react-query'

type Data = { items: { id: string; amount: number; currency: string; category: string; note: string; at: number }[]; totals: { category: string; currency: string; total: number }[] }
const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').replace(/[,٬]/g, '')
export default function Expenses() {
  const c = useColors(), client = useQueryClient(), [back, setBack] = useState(0)
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - back, 1), month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const q = useQuery({ queryKey: ['/expenses', month], queryFn: () => api<Data>('POST', '/expenses/month', { month }) })
  const [f, set] = useState({ id: uuidv7(), amount: '', category: '', note: '' }), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy(false) }
  const amount = Number(digits(f.amount)), sums = Object.entries((q.data?.totals ?? []).reduce<Record<string, number>>((a, x) => ({ ...a, [x.currency]: (a[x.currency] ?? 0) + x.total }), {}))
  const top = Math.max(1, ...(q.data?.totals.map(x => x.total) ?? []))
  return <Screen back title={t('المصاريف', 'Spending')}>
    <Row style={{ justifyContent: 'space-between' }}><Button kind="soft" title={t('الشهر اللي قبله', 'Previous')} onPress={() => setBack(back + 1)} /><T w={700}>{month}</T><Button kind="soft" disabled={!back} title={t('اللي بعده', 'Next')} onPress={() => setBack(back - 1)} /></Row>
    {error ? <Note bad text={error} /> : null}
    <Say area="add_expense" hint={t('صرفت 150 غدا و40 مواصلات', 'Spent 150 on lunch and 40 on transport')} />
    <Card><T dim>{t('إجمالي الشهر', 'Month total')}</T>{sums.length ? sums.map(([k, v]) => <T key={k} size={28} w={700}>{Math.round(v * 100) / 100} {k}</T>) : <T size={28} w={700}>0</T>}
      {q.data?.totals.map(x => <View key={x.category + x.currency} style={{ gap: 4 }}><Row><T size={14} style={{ flex: 1 }}>{x.category}</T><T size={14} dim>{x.total} {x.currency}</T></Row><View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c.accent, width: `${(x.total / top) * 100}%` }} /></View></View>)}</Card>
    {back ? null : <Card style={{ gap: 12 }}><Row><Field ltr label={t('المبلغ (جنيه)', 'Amount (EGP)')} keyboardType="decimal-pad" value={f.amount} onChangeText={v => set({ ...f, amount: v })} style={{ width: 130 }} /><View style={{ flex: 1 }}><Field label={t('النوع', 'Category')} placeholder={t('أكل', 'Food')} maxLength={40} value={f.category} onChangeText={category => set({ ...f, category })} /></View></Row>
      <Field label={t('ملاحظة', 'Note')} maxLength={300} value={f.note} onChangeText={note => set({ ...f, note })} />
      <Button icon="add" busy={busy} disabled={busy || !(amount > 0) || !f.category.trim()} title={t('سجّل', 'Add')} onPress={() => act(async () => { await api('POST', '/expenses', { id: f.id, amount, category: f.category.trim(), note: f.note.trim() }); set({ id: uuidv7(), amount: '', category: '', note: '' }) })} /></Card>}
    {q.isLoading ? <Skeleton rows={2} /> : q.data?.items.length ? q.data.items.map(x => <Card key={x.id} style={{ paddingVertical: 12 }}><Row><View style={{ flex: 1 }}><T w={500}>{x.category}{x.note ? ` · ${x.note}` : ''}</T><T size={12} dim>{when(x.at)}</T></View><T w={700}>{x.amount} {x.currency}</T>
      <Press accessibilityRole="button" accessibilityLabel={t('حذف المصروف', 'Delete expense')} onPress={() => act(() => api('DELETE', `/expenses/${x.id}`))} style={{ padding: 10 }}><Icon name="trash-outline" color={c.bad} /></Press></Row></Card>)
      : <Empty icon="wallet-outline" title={t('مفيش مصاريف', 'Nothing yet')} text={t('سجّل من هنا، أو اكتب للوكيل: "صرفت 150 جنيه غدا".', 'Add one here, or tell the agent: "I spent 150 on lunch".')} />}
  </Screen>
}
