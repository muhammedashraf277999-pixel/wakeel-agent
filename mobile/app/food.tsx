import { useState } from 'react'
import { View } from 'react-native'
import { Bin, useAct } from '../components/care'
import { Button, Card, Chips, Field, Glyph, Icon, Note, Press, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { useDraft } from '../lib/draft'
import { t } from '../lib/i18n'

type Note_ = { id: string; text: string; list: string; at: number; done: boolean }
const HOME = 'في البيت', BUY = 'المشتريات'
/** What is in the kitchen, what is to be bought, and a meal from both. */
export default function Food() {
  const c = useColors(), q = useApi<{ notes: Note_[] }>('/life', 20_000), { id, busy, error, ok, act } = useAct(), [have, setHave] = useState(''), [buy, setBuy] = useState(''), { f, on, keep } = useDraft('food', { people: 4, time: 0, no: '' }), { people, time, no } = f
  const l = q.data?.notes, of = (k: string) => (l ?? []).filter(n => n.list === k).sort((a, b) => Number(a.done) - Number(b.done) || b.at - a.at), home = of(HOME), list = of(BUY), about = `${people} أفراد${time ? `، وفي حدود ${time} دقيقة` : ''}.${no.trim() ? ` ممنوع خالص (حساسية أو مش بناكله): ${no.trim()}.` : ''}`, has = home.length ? `عندي في البيت: ${home.map(n => n.text).join('، ')}.` : 'قايمة "في البيت" فاضية، فاختار من الحاجات اللي بتبقى موجودة في أي بيت مصري.'
  const add = (k: string, text: string, done: () => void) => act(k, async () => { const r = await api<{ text: string }>('POST', '/life/notes', { id, text: text.trim(), list: k }); done(); return r }), del = (n: Note_) => <Bin label={t(`امسح ${n.text}`, `Delete ${n.text}`)} what={t(`تمسح "${n.text}"؟`, `Delete "${n.text}"?`)} disabled={!!busy} onPress={() => act(n.id, () => api('DELETE', `/life/notes/${n.id}`))} />
  /** What they avoid is kept, so it is never forgotten the next time. */
  const ask = (text: string, title: string) => act('ask', async () => { await keep(); await startChat(text, title) })
  const field = (k: string, label: string, v: string, set: (s: string) => void) => <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field label={label} placeholder={t('بيض، جبنة، طماطم', 'eggs, cheese, tomatoes')} value={v} onChangeText={set} maxLength={2000} /></View><Button kind="soft" icon="add" title={t('ضيف', 'Add')} busy={busy === k} disabled={!!busy || !v.trim()} onPress={() => add(k, v, () => set(''))} /></Row>
  return <Screen back title={t('الأكل والمشتريات', 'Food and shopping')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 12, backgroundColor: c.soft, borderColor: c.soft }}><Row><Glyph icon="restaurant" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('نطبخ إيه النهارده؟', 'What shall we cook?')}</T><T size={13} dim>{t('من اللي عندك، والناقص يتضاف للمشتريات.', 'From what you have. What is missing goes to the shopping list.')}</T></View></Row>
      <Chips value={people} onChange={on('people')} items={[1, 2, 4, 6, 8].map(v => ({ v, label: v === 1 ? t('فرد واحد', '1 person') : v === 2 ? t('فردين', '2 people') : t(`${v} أفراد`, `${v} people`) }))} />
      <Chips value={time} onChange={on('time')} items={[{ v: 0, label: t('أي وقت', 'Any time') }, { v: 20, label: t('20 دقيقة', '20 min') }, { v: 45, label: t('45 دقيقة', '45 min') }]} />
      <Field label={t('حساسية أو حاجة مش بتاكلوها (اختياري)', 'Allergies, or what you avoid (optional)')} value={no} onChangeText={on('no')} maxLength={200} />
      <Row><Button style={{ flex: 1 }} icon="sparkles" title={t('اقترح أكلة', 'Suggest a meal')} disabled={!l || !!busy} onPress={() => void ask(`اقترح أكلة النهارده لـ ${about} ${has} اقترح 3 اختيارات، وقول الناقص لكل واحدة، ولما أختار هات الطريقة وضيف الناقص لقايمة المشتريات.`, t('نطبخ إيه النهارده', 'What to cook'))} /><Button kind="soft" icon="calendar" title={t('خطة أسبوع', 'Week plan')} disabled={!l || !!busy} onPress={() => void ask(`اعمل خطة أكل أسبوع لـ ${about} ${has} جدول: اليوم والأكلة والناقص. وبعدها قايمة واحدة مجمعة بالناقص كله، وضيفها لقايمة المشتريات.`, t('خطة أكل أسبوع', 'A week of meals'))} /></Row></Card></Rise>
    {!l ? q.error ? null : <Skeleton rows={2} /> : <>
      <Rise i={1}><Card style={{ gap: 8 }}><Row><Glyph icon="cart" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('المشتريات', 'Shopping')}</T><T size={13} dim>{list.length ? t(`فاضل ${list.filter(n => !n.done).length} من ${list.length}`, `${list.filter(n => !n.done).length} of ${list.length} left`) : t('علّم على اللي تشتريه وانت في السوبر ماركت.', 'Tick things off as you shop.')}</T></View></Row>
        {list.slice(0, 80).map(n => <Row key={n.id} style={{ gap: 4 }}><Press accessibilityRole="checkbox" accessibilityLabel={n.text} accessibilityState={{ checked: n.done }} disabled={!!busy} onPress={() => act(n.id, () => api('PATCH', `/life/notes/${n.id}`, { done: !n.done }))} style={{ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name={n.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={n.done ? c.accent : c.dim} /><T dim={n.done} style={{ flex: 1, ...(n.done ? { textDecorationLine: 'line-through' } : {}) }}>{n.text}</T></Press>{del(n)}</Row>)}
        {list.some(n => n.done) ? <Button kind="soft" icon="home" busy={busy === 'bought'} disabled={!!busy} title={t('اشتريتهم، انقلهم للبيت', 'Bought: move them home')} onPress={() => act('bought', () => api('POST', '/life/bought'))} /> : null}
        {field(BUY, t('ضيف للمشتريات', 'Add to shopping'), buy, setBuy)}</Card></Rise>
      <Rise i={2}><Card style={{ gap: 8 }}><Row><Glyph icon="home" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('عندك في البيت', 'At home')}</T><T size={13} dim>{t('امسح اللي يخلص، والاقتراحات تبقى أدق.', 'Delete what runs out, for better suggestions.')}</T></View></Row>
        {home.slice(0, 120).map(n => <Row key={n.id} style={{ gap: 4 }}><T style={{ flex: 1 }}>{n.text}</T>{del(n)}</Row>)}
        {field(HOME, t('ضيف اللي عندك', 'Add what you have'), have, setHave)}</Card></Rise></>}
  </Screen>
}
