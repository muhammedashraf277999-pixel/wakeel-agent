import { useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { dateText } from '../lib/dates'
import { t } from '../lib/i18n'
import { DateField } from './time'
import { Button, Card, Chips, Field, Note, Row, T, useColors } from './ui'

type What = 'mine' | 'week' | 'month' | 'span' | 'all'
type Found = { ids: string[]; timed: number; more?: boolean }
const DAY = 86_400_000
const day = (s: string) => { const m = s.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), d = m && new Date(+m[1], +m[2] - 1, +m[3]); return d && d.getMonth() === +m![2] - 1 ? d : null }
/** Deletes tasks: the ones chosen in the list, those of a time, or all. Says how many first, and those very ones go. */
export function ClearTasks({ picked, timed, note, find = (from, to) => api('POST', '/tasks/find', { from, to }), remove = ids => api('POST', '/tasks/remove', { ids }), onAll, onClose, onGone, children }: { picked: string[]; /** How many of the chosen ones wait for a time. */ timed: number; /** What becomes of them. */ note?: string; find?: (from: number, to: number) => Promise<Found>; remove?: (ids: string[], tell: (n: number) => void) => Promise<unknown>; onAll: () => void; onClose: () => void; onGone: () => Promise<unknown>; children?: ReactNode }) {
  const c = useColors(), [what, setWhat] = useState<What>('mine'), [from, setFrom] = useState(''), [to, setTo] = useState(''), [sure, setSure] = useState<Found | null>(null), [gone, setGone] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy(false) }
  const look = () => act(async () => {
    if (what === 'mine') return setSure({ ids: picked, timed })
    const a = day(dateText(from)), b = day(dateText(to)), now = Date.now()
    if (what === 'span' && (!a || !b || a > b)) throw new Error(t('اختار اليومين، من قبل إلى', 'Choose both days, from before to'))
    const l = await (what === 'span' ? find(+a!, +new Date(b!.getFullYear(), b!.getMonth(), b!.getDate() + 1)) : find(0, what === 'all' ? now + DAY : now - (what === 'week' ? 7 : 30) * DAY))
    if (!l.ids.length) throw new Error(t('مفيش مهام في الفترة دي', 'No tasks in that time'))
    setSure(l)
  })
  if (sure) { const n = sure.ids.length; return <Card style={{ gap: 12, borderColor: c.bad, borderWidth: 1.5 }}><T w={700}>{n === 1 ? t('تمسح مهمة واحدة؟', 'Delete one task?') : t(`تمسح ${n} ${n === 2 || n > 10 ? 'مهمة' : 'مهام'}؟`, `Delete ${n} tasks?`)}</T>
    <T dim>{sure.timed ? t(`منهم ${sure.timed} ليها ميعاد جاي وهتقف. `, `${sure.timed} of them are scheduled and will stop. `) : ''}{note ?? t('الملفات اللي عملتها هتفضل في "ملفاتك"، والمهام نفسها مش هترجع.', 'The files they made stay in your files. The tasks themselves cannot be brought back.')}{sure.more ? t(' فيه أكتر من كده، دي أول دفعة.', ' There are more than these; this is the first part.') : ''}</T>
    {busy && gone ? <T dim>{t(`اتمسح ${gone} من ${n}`, `${gone} of ${n} deleted`)}</T> : null}
    {error ? <Note bad text={error} /> : null}
    <Row><Button style={{ flex: 1 }} kind="bad" icon="trash-outline" busy={busy} disabled={busy} title={t('أيوه، امسح', 'Yes, delete')} onPress={() => act(async () => { await remove(sure.ids, setGone); await onGone() })} /><Button style={{ flex: 1 }} kind="soft" disabled={busy} title={t('رجوع', 'Back')} onPress={() => { setSure(null); setError('') }} /></Row></Card> }
  return <Card style={{ gap: 12 }}><T w={700}>{t('امسح مهام', 'Delete tasks')}</T>
    <Chips value={what} onChange={v => { setWhat(v); setError('') }} items={[{ v: 'mine', label: t('أحددها بنفسي', 'I choose them') }, { v: 'week', label: t('أقدم من أسبوع', 'Older than a week') }, { v: 'month', label: t('أقدم من شهر', 'Older than a month') }, { v: 'span', label: t('فترة معينة', 'A period') }, { v: 'all', label: t('كل المهام', 'All tasks') }]} />
    {what === 'span' ? <><DateField label={t('من يوم', 'From')} value={from} onChange={setFrom} /><DateField label={t('لحد يوم', 'To')} value={to} onChange={setTo} /></> : null}
    {what === 'mine' ? <Row><T dim style={{ flex: 1 }}>{picked.length ? t(`محدد: ${picked.length}`, `Chosen: ${picked.length}`) : t('اضغط على المهام اللي عايز تمسحها.', 'Press the tasks you want to delete.')}</T><Button kind="soft" title={t('حدد اللي ظاهر', 'Choose all shown')} onPress={onAll} /></Row> : null}
    {error ? <Note bad text={error} /> : null}
    <Row><Button style={{ flex: 1 }} kind="bad" icon="trash-outline" busy={busy} disabled={busy || (what === 'mine' && !picked.length)} title={t('امسح', 'Delete')} onPress={look} /><Button style={{ flex: 1 }} kind="soft" disabled={busy} title={t('إلغاء', 'Cancel')} onPress={onClose} /></Row>{children}</Card>
}
