import { useState } from 'react'
import { Linking, View } from 'react-native'
import { dayz, digits, Fill, Head, useKeep } from '../components/care'
import { OnTime } from '../components/ontime'
import { TimeField } from '../components/time'
import { Act, Acts, Button, Card, Chips, Field, Icon, Note, Press, Rise, Row, Screen, Skeleton, T, useColors, type IconName } from '../components/ui'
import { ADHKAR, ADHKAR_BY, type Dhikr } from '../lib/adhkar'
import { askExactOnce } from '../lib/background'
import { clock, t } from '../lib/i18n'

type Part = 'morning' | 'evening' | 'quran'
type Wird = { morning: string | null; evening: string | null; quran: string | null; pages: number; page: number; ends: number; today: Part[]; streak: number; left: number }
const names = (): Record<Part, string> => ({ morning: t('أذكار الصباح', 'Morning adhkar'), evening: t('أذكار المساء', 'Evening adhkar'), quran: t('ورد القرآن', 'Quran portion') }), icon: Record<Part, IconName> = { morning: 'sunny', evening: 'moon', quran: 'book' }, usual: Record<Part, string> = { morning: '06:00', evening: '17:00', quran: '21:00' }, parts: Part[] = ['morning', 'evening', 'quran']
/** One dhikr, counted down by a touch. */
function Count({ d, evening }: { d: Dhikr; evening: boolean }) {
  const c = useColors(), [n, setN] = useState(d.times), text = evening ? d.evening ?? d.text : d.text
  return <Press accessibilityRole="button" accessibilityLabel={t(`${text}، فاضل ${n}`, `${text}, ${n} left`)} onPress={() => setN(Math.max(0, n - 1))} style={{ borderRadius: 18, padding: 16, gap: 10, backgroundColor: n ? c.card : c.soft, borderWidth: 1, borderColor: n ? c.line : c.soft }}><T size={19} style={{ lineHeight: 36, textAlign: 'right', writingDirection: 'rtl' }}>{text}</T><Row><T size={12} dim style={{ flex: 1 }}>{d.by}</T>{n ? <T w={700} color={c.accent}>{n}</T> : <Icon name="checkmark-circle" color={c.accent} />}</Row></Press>
}
/** Adhkar and a daily portion of the Quran: when, how far, and the days in a row. */
export default function WirdScreen() {
  const c = useColors(), { q, d, busy, ok, wrong, send } = useKeep<{ wird: Wird }>(), [open, setOpen] = useState<'morning' | 'evening' | null>(null), [page, setPage] = useState(''), w = d?.wird
  if (!w) return <Screen back title={t('الورد اليومي', 'Daily wird')}>{wrong ? <Note bad text={wrong} /> : <Skeleton rows={3} />}</Screen>
  const on = parts.filter(p => w[p]), set = (k: string, args: object, then?: () => void) => send('wird', k, { action: 'set', ...args }, then)
  return <Screen back title={t('الورد اليومي', 'Daily wird')} onRefresh={() => q.refetch()}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    {on.length ? <Rise><Card style={{ gap: 6, backgroundColor: c.soft, borderColor: c.soft }}><Row><T w={700} style={{ flex: 1 }}>{t('النهارده', 'Today')}</T>{w.streak ? <T w={700} color={c.accent}>{t(`${dayz(w.streak)} 🔥`, `${w.streak} days 🔥`)}</T> : null}</Row>
      {on.map(p => { const done = w.today.includes(p); return <Press key={p} accessibilityRole="checkbox" accessibilityLabel={names()[p]} accessibilityState={{ checked: done }} disabled={!!busy} onPress={() => send('wird', p, { action: done ? 'undo' : 'done', what: p })} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={done ? c.accent : c.dim} /><View style={{ flex: 1 }}><T w={500} dim={done}>{names()[p]}</T>{p === 'quran' ? <T size={13} dim>{t(`من صفحة ${w.page + 1} لـ ${Math.min(604, w.page + w.pages)}`, `Pages ${w.page + 1} to ${Math.min(604, w.page + w.pages)}`)}</T> : null}</View><T w={700} dim={done}>{w[p]}</T></Press> })}
      <OnTime /></Card></Rise> : null}
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="book" title={t('ختمتك', 'Your reading')} sub={t(`صفحة ${w.page} من 604، والختمة بعد ${dayz(w.left)}${w.ends ? `، وختمت ${w.ends} قبل كده` : ''}`, `Page ${w.page} of 604, done in ${w.left} days${w.ends ? `, ${w.ends} finished before` : ''}`)} /><Fill part={w.page / 604} label={t('ختمتك', 'Your reading')} />
      <T size={14} w={500}>{t('كام صفحة في اليوم؟', 'Pages a day')}</T><Chips value={w.pages} onChange={pages => set('pages', { pages })} items={[...new Set([1, 2, 4, 10, 20, w.pages])].sort((a, b) => a - b).map(v => ({ v, label: v === 20 ? t('20 (جزء)', '20 (a juz)') : String(v) }))} />
      <Acts><Act icon="open-outline" title={t(`افتح صفحة ${w.page + 1}`, `Open page ${w.page + 1}`)} onPress={() => void Linking.openURL(`https://quran.com/page/${w.page + 1}`)} /></Acts>
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('وقفت عند صفحة كام؟', 'Last page read')} placeholder={String(w.page)} keyboardType="number-pad" value={page} onChangeText={setPage} maxLength={3} /></View><Button kind="soft" title={t('ظبطها', 'Set')} disabled={!!busy || !page.trim() || !(Number(digits(page)) <= 604)} onPress={() => set('page', { page: Number(digits(page)) }, () => setPage(''))} /></Row></Card></Rise>
    <Rise i={2}><Card style={{ gap: 12 }}><Head icon="heart" title={t('الأذكار', 'Adhkar')} sub={t('المس الذكر مع كل مرة تقوله.', 'Touch each one as you say it.')} />
      <Acts>{(['morning', 'evening'] as const).map(p => <Act key={p} icon={icon[p]} title={names()[p]} open={open === p} onPress={() => setOpen(open === p ? null : p)} />)}</Acts>
      {open ? <View key={open} style={{ gap: 10 }}>{ADHKAR.map(x => <Count key={x.text} d={x} evening={open === 'evening'} />)}<T size={12} dim>{ADHKAR_BY}</T><Button icon="checkmark" title={t('خلصتها', 'Done')} disabled={!!busy} onPress={() => send('wird', open, { action: 'done', what: open }, () => setOpen(null))} /></View> : null}</Card></Rise>
    <Card style={{ gap: 12 }}><Head icon="notifications" title={t('مواعيد التذكير', 'Reminders')} />
      {parts.map(p => <View key={p} style={{ gap: 8 }}><Row><Icon name={icon[p]} size={18} color={c.accent} /><T w={500} style={{ flex: 1 }}>{names()[p]}</T><Button kind="soft" title={w[p] ? t('إيقاف', 'Turn off') : t('فكرني', 'Remind me')} disabled={!!busy} onPress={() => set(p, { [p]: w[p] ? '' : usual[p] }, () => { if (!w[p]) void askExactOnce() })} /></Row>{w[p] ? <Hour value={w[p]!} label={names()[p]} save={v => set(p, { [p]: v })} /> : null}</View>)}</Card>
  </Screen>
}
/** Typed on a computer, so it is sent only once it is a whole time. */
function Hour({ value, label, save }: { value: string; label: string; save: (v: string) => void }) {
  const [v, setV] = useState(value)
  return <TimeField label={label} value={v} onChange={x => { setV(x); const h = /^\d\d:\d\d$/.test(digits(x)) && clock(x); if (h) { const s = h.map(n => String(n).padStart(2, '0')).join(':'); if (s !== value) save(s) } }} />
}
