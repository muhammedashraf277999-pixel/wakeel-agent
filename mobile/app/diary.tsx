import { useState } from 'react'
import { View } from 'react-native'
import { Bin, Head, useAct } from '../components/care'
import { Act, Acts, Button, Card, Empty, Field, Icon, Note, Press, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { Mic } from '../components/voice'
import { api, useApi } from '../lib/api'
import { getLang, t } from '../lib/i18n'

type Look = { what: string; days: string[]; tip: string }
type Month = { list: { id: string; at: number; text: string; mood: number | null; day: string }[]; days: number; mood: number | null; often: { word: string; days: number }[]; look: { n: number; found: Look[] } | null }
const faces = ['😞', '😕', '😐', '🙂', '😄'], names = () => [t('يوم صعب', 'Hard day'), t('مش أحسن حاجة', 'Not great'), t('عادي', 'Ordinary'), t('حلو', 'Good'), t('يوم جميل', 'Great day')], key = (y: number, m: number) => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }, short = (d: string) => `${+d.slice(8)}/${+d.slice(5, 7)}`
/** Speak the day for a minute. It is written as said, kept on this device, and the month shows what comes back. */
export default function Diary() {
  const c = useColors(), now = new Date(), [back, setBack] = useState(0), month = key(now.getFullYear(), now.getMonth() - back), q = useApi<Month>(`/diary/${month}`), d = q.data, { id, busy, error, ok, act, setError } = useAct(), [text, setText] = useState(''), [mood, setMood] = useState<number | null>(null), name = new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }).format(new Date(now.getFullYear(), now.getMonth() - back, 1))
  const save = () => act('add', async () => { const r = await api<{ text: string }>('POST', '/diary', { id, text: text.trim(), mood }); setText(''); setMood(null); setBack(0); return r })
  const step = (by: number, icon: 'chevron-back' | 'chevron-forward', label: string, off: boolean) => <Press accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => setBack(b => b + by)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}><Icon name={icon} color={c.accent} /></Press>
  return <Screen back title={t('يومياتك', 'Your diary')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 14 }}><Head icon="journal" title={t('احكيلي يومك في دقيقة', 'Tell me your day in a minute')} sub={t('دوس على المايك واتكلم، أو اكتب. بتتحفظ متشفرة عندك.', 'Press the microphone and speak, or write. Kept encrypted with you.')}><Mic onError={setError} onText={s => setText(v => `${v}${v ? ' ' : ''}${s}`)} /></Head>
      <Field multiline label={t('يومك', 'Your day')} placeholder={t('النهارده صحيت بدري وخلصت...', 'Today I woke early and finished...')} value={text} onChangeText={setText} maxLength={5000} />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('يومك كان إزاي؟', 'How was your day?')} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{faces.map((f, i) => <Press key={f} accessibilityRole="radio" accessibilityLabel={names()[i]} accessibilityState={{ checked: mood === i + 1 }} onPress={() => setMood(m => (m === i + 1 ? null : i + 1))} style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: mood === i + 1 ? c.soft : 'transparent', borderWidth: mood === i + 1 ? 2 : 0, borderColor: c.accent }}><T size={28} style={{ lineHeight: 40 }}>{f}</T></Press>)}</View>
      <Button icon="checkmark" busy={busy === 'add'} disabled={!!busy || text.trim().length < 2} title={t('احفظ اليوم', 'Keep the day')} onPress={save} /></Card></Rise>
    <Row style={{ justifyContent: 'space-between' }}>{step(1, getLang() === 'ar' ? 'chevron-forward' : 'chevron-back', t('الشهر اللي قبله', 'The month before'), back > 60)}<T w={700} size={17}>{name}</T>{step(-1, getLang() === 'ar' ? 'chevron-back' : 'chevron-forward', t('الشهر اللي بعده', 'The month after'), !back)}</Row>
    {!d ? q.error ? null : <Skeleton rows={3} /> : d.list.length ? <>
      <Rise i={1}><Card style={{ gap: 12 }}><Row>{[[t('أيام كتبتها', 'Days written'), String(d.days)], [t('المزاج', 'Mood'), d.mood ? `${faces[Math.round(d.mood) - 1]} ${d.mood}` : '-']].map(([a, b]) => <View key={a} style={{ flex: 1 }}><T size={12} dim>{a}</T><T w={700} size={18}>{b}</T></View>)}</Row>
        {d.often.length ? <T size={14} dim>{t('كلام اتكرر: ', 'Said often: ')}{d.often.map(o => `${o.word} (${o.days})`).join(t('، ', ', '))}</T> : null}
        {d.look ? d.look.found.map(f => <View key={f.what} style={{ gap: 2 }}><T w={500}>{f.what}</T><T size={12} dim>{f.days.map(short).join(t('، ', ', '))}</T>{f.tip ? <T size={14} color={c.accent}>{f.tip}</T> : null}</View>) : null}
        {!d.look || d.look.n < d.list.length ? d.days >= 4 ? <Acts><Act icon="sparkles" title={d.look ? t('حدّث اللي بيتكرر', 'Look again') : t('إيه اللي بيتكرر؟', 'What repeats?')} busy={busy === 'look'} disabled={!!busy} onPress={() => act('look', () => api('POST', '/diary/look', { month }))} /></Acts> : <T size={13} dim>{t('بعد 4 أيام أقدر أقولك إيه اللي بيتكرر معاك.', 'After four days I can show you what repeats.')}</T> : null}</Card></Rise>
      {d.list.map((e, i) => <Rise key={e.id} i={Math.min(i + 2, 6)}><Card style={{ gap: 6 }}><Row><T size={22} style={{ lineHeight: 32 }}>{e.mood ? faces[e.mood - 1] : '📓'}</T><T w={700} style={{ flex: 1 }}>{new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(e.at))}</T><Bin label={t(`امسح يوم ${short(e.day)}`, `Delete ${short(e.day)}`)} what={t('تمسح اليوم ده؟', 'Delete this day?')} disabled={!!busy} onPress={() => act(e.id, () => api('DELETE', `/diary/${e.id}`))} /></Row><T selectable>{e.text}</T></Card></Rise>)}</>
      : <Empty icon="journal-outline" title={t('مفيش يوميات في الشهر ده', 'Nothing written this month')} text={t('أو قول في الشات أو تيليجرام: "يومياتي: ..."', 'Or say in the chat or Telegram: "diary: ..."')} />}
  </Screen>
}
