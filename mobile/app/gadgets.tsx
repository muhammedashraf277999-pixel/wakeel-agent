import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert, Platform, Share } from 'react-native'
import { Button, Card, Chips, Empty, Field, Icon, More, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { Rich } from '../components/rich'
import type { Gadget } from '../engine/gadget'
import { api, useApi, uuidv7 } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

type Mine = Gadget & { id: string }
const ideas = () => [t('حاسبة قسط شهري: المبلغ والمدة ونسبة الفايدة', 'Monthly installment from amount, months and interest'), t('أحسب سعر البيع من التكلفة ونسبة الربح والضريبة', 'Selling price from cost, margin and tax'), t('رد مهذب على شكوى عميل', 'A polite reply to a customer complaint'), t('توزيع مصاريف رحلة على أصحابي', 'Split trip costs between friends')]
/** Tools made from the person's own words. They stay here, and those that only calculate run with no model and no internet. */
export default function Gadgets() {
  const c = useColors(), client = useQueryClient(), q = useApi<Mine[]>('/gadgets')
  const [now, setNow] = useState<{ g: Gadget; id: string; saved: boolean } | null>(null), [v, setV] = useState<Record<string, string>>({}), [need, setNeed] = useState(''), [out, setOut] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const open = (g: Gadget, id: string, saved: boolean, sample = '') => { setNow({ g, id, saved }); setV(Object.fromEntries(g.inputs.map(i => [i.k, saved ? (i.type === 'choice' ? i.options![0] : '') : String(i.sample ?? (i.type === 'choice' ? i.options![0] : ''))]))); setOut(sample); setNeed(''); setError('') }
  const draft = () => act('draft', async () => { const r = await api<{ gadget: Gadget; sample: string | null }>('POST', '/gadgets/draft', { need: need.trim(), ...(now ? { old: now.g } : {}) }); open(r.gadget, now?.id ?? uuidv7(), false, r.sample ?? '') })
  const remove = (id: string) => { const go = () => act('del', async () => { await api('DELETE', `/tools/${id}`); setNow(null); await q.refetch() }); if (Platform.OS === 'web') return void go(); Alert.alert(t('حذف الأداة؟', 'Delete this tool?'), '', [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('حذف', 'Delete'), style: 'destructive', onPress: go }]) }
  if (!now) return <Screen back title={t('أدواتي الخاصة', 'My own tools')}>
    <Card style={{ gap: 12 }}><Field multiline label={t('عايز أداة تعمل إيه؟', 'What should the tool do?')} placeholder={ideas()[0]} value={need} onChangeText={setNeed} maxLength={3000} />
      <Button icon="construct" busy={busy === 'draft'} disabled={!!busy || need.trim().length < 5} title={t('اعملها', 'Make it')} onPress={draft} />
      <T size={13} dim>{t('عملها محتاج نت ومفتاح مرة واحدة (طلب أو اتنين). بعد كده الحاسبات والمحولات بتشتغل من غيرهم.', 'Making it needs the internet and a key once (1 or 2 requests). After that, calculators and converters work without them.')}</T></Card>
    {error ? <Note bad text={error} /> : null}{busy === 'draft' ? <Skeleton rows={2} /> : null}
    {q.isLoading ? <Skeleton rows={2} /> : q.data?.length ? q.data.map(({ id, ...g }) => <Card key={id} label={g.title} onPress={() => open(g, id, true)}><Row><Icon name={g.kind === 'code' ? 'calculator' : 'chatbubble-ellipses'} color={c.accent} /><T w={700} style={{ flex: 1 }}>{g.title}</T>{g.kind === 'code' ? <T size={12} dim>{t('من غير نت', 'Offline')}</T> : null}</Row><T size={13} dim lines={2}>{g.description}</T></Card>)
      : <><T w={700}>{t('أفكار', 'Ideas')}</T>{ideas().map(i => <Card key={i} label={i} onPress={() => setNeed(i)} style={{ paddingVertical: 12 }}><T>{i}</T></Card>)}</>}
  </Screen>
  const { g, id, saved } = now, ready = g.inputs.every(i => v[i.k]?.trim())
  const run = () => act('run', async () => { const r = await api<{ text?: string; prompt?: string }>('POST', '/gadgets/run', { gadget: g, values: v }); if (r.prompt) await startChat(r.prompt, g.title); else setOut(r.text ?? '') })
  return <Screen back title={g.title} footer={<Row><Button style={{ flex: 1 }} icon="play" busy={busy === 'run'} disabled={!!busy || !ready} title={g.kind === 'ask' ? t('ابعته للوكيل', 'Send to the agent') : t('شغّل', 'Run')} onPress={run} />{saved ? null : <Button style={{ flex: 1 }} kind="soft" icon="bookmark" busy={busy === 'save'} disabled={!!busy} title={t('احفظ الأداة', 'Save the tool')} onPress={() => act('save', async () => { await api('POST', '/gadgets', { id, gadget: g }); setNow({ g, id, saved: true }); await client.invalidateQueries({ queryKey: ['/gadgets'] }) })} />}</Row>}>
    <T dim>{g.description}</T>
    {saved ? null : <Note text={t('دي تجربة بقيم افتراضية. جرّبها بأرقامك، ولو عجبتك احفظها.', 'This is a trial with sample values. Try your own, then save it if you like it.')} />}
    {g.inputs.map(i => i.type === 'choice' ? <Card key={i.k} style={{ gap: 8 }}><T w={500} size={14}>{i.label}</T><Chips value={v[i.k]} onChange={s => setV(o => ({ ...o, [i.k]: s }))} items={i.options!.map(o => ({ v: o, label: o }))} /></Card> : <Field key={i.k} label={i.label} multiline={i.type === 'long'} ltr={i.type === 'number'} keyboardType={i.type === 'number' ? 'numbers-and-punctuation' : 'default'} maxLength={i.type === 'long' ? 15_000 : 1000} value={v[i.k] ?? ''} onChangeText={s => setV(o => ({ ...o, [i.k]: s }))} />)}
    {error ? <Note bad text={error} /> : null}
    {out ? <Card style={{ gap: 12 }}><Rich text={out} /><Button kind="soft" icon="share-social-outline" title={t('مشاركة', 'Share')} onPress={() => { Share.share({ message: out }).catch(() => {}) }} /></Card> : null}
    <More title={t('تعديل الأداة', 'Change the tool')}>
      <Field multiline label={t('عايز تغيّر إيه؟', 'What should change?')} placeholder={t('ضيف خانة للضريبة', 'Add a field for tax')} value={need} onChangeText={setNeed} maxLength={3000} />
      <Button kind="soft" icon="construct" busy={busy === 'draft'} disabled={!!busy || need.trim().length < 5} title={t('عدّلها', 'Change it')} onPress={draft} />
      {saved ? <Button kind="bad" icon="trash-outline" title={t('حذف الأداة', 'Delete the tool')} onPress={() => remove(id)} /> : null}
    </More>
    <Button kind="soft" icon="grid" title={t('كل أدواتي', 'All my tools')} onPress={() => { setNow(null); setOut(''); setError('') }} />
  </Screen>
}
