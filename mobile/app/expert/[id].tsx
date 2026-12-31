import { Redirect, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Head, Snap, useAct } from '../../components/care'
import { Choose } from '../../components/free'
import { Picture } from '../../components/picture'
import { Act, Acts, Button, Card, Chips, Field, More, Note, Rise, Row, Screen, T } from '../../components/ui'
import { Mic } from '../../components/voice'
import { startChat } from '../../lib/ask'
import { experts } from '../../lib/experts'
import { t } from '../../lib/i18n'

/** One adviser: a few blanks, a picture when it helps, and the request is written well for the person. */
export default function ExpertScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), x = experts().find(e => e.id === id), { busy, error, act, setError } = useAct(), [v, setV] = useState<Record<string, string>>({}), [images, setImages] = useState<string[]>([]), [voice, setVoice] = useState(1)
  if (!x) return <Redirect href="/tools" />
  const set = (k: string, s: string) => setV(o => ({ ...o, [k]: s })), last = x.blanks.filter(b => b.long).at(-1) ?? x.blanks[0], ready = x.blanks.every(b => !b.need || (v[b.k] ?? '').trim().length > 1) && (x.photo !== 'need' || images.length > 0) && (x.id !== 'map' || !!(v.q?.trim() || v.file))
  const go = () => act('go', () => startChat(x.want(v, images.length), `${x.title}${v.q || v.file ? `: ${(v.q || v.file).trim()}` : ''}`.slice(0, 200), { images, ...(x.brief ? { brief: x.brief(v).slice(0, 3000), talk: !!voice } : {}) }))
  return <Screen back title={x.title} footer={<Button icon={x.brief && voice ? 'call' : 'sparkles'} busy={busy === 'go'} disabled={!!busy || !ready} title={x.go} onPress={go} />}>
    {error ? <Note bad text={error} /> : null}
    <Rise><Card><Head icon={x.icon} title={x.title} sub={x.about} /></Card></Rise>
    {x.photo ? <Rise i={1}><Card style={{ gap: 12 }}><T w={700}>{x.photo === 'need' ? t('الصورة', 'The picture') : t('صورة تساعد (اختياري)', 'A picture helps (optional)')}</T>
      {images.length ? <Row style={{ flexWrap: 'wrap' }}>{images.map((i, n) => <View key={i} style={{ width: 104, gap: 6 }}><Picture id={i} name={t(`صورة ${n + 1}`, `Picture ${n + 1}`)} /><Act icon="close" title={t('شيلها', 'Remove')} onPress={() => setImages(l => l.filter(y => y !== i))} /></View>)}</Row> : null}
      {images.length < 4 ? <Snap title={t('صوّر', 'Take a picture')} busy={busy === 'photo'} disabled={!!busy} onPhoto={take => act('photo', async () => { const f = await take(); if (f) setImages(l => [...l, f]) })} /> : null}
      {x.id === 'lab' ? <T size={13} dim>{t('الصورة بتتبعت لخدمة الذكاء الاصطناعي اللي موصّلها. غطي الاسم لو مش عايزه يظهر.', 'The picture goes to the AI service you connected. Cover the name if you do not want it seen.')}</T> : null}</Card></Rise> : null}
    <Rise i={2}><Card style={{ gap: 12 }}>{x.blanks.map(b => <View key={b.k} style={{ gap: 8 }}>
      {b.hint ? <Field multiline={b.long} label={b.label} placeholder={b.hint} value={v[b.k] ?? ''} onChangeText={s => set(b.k, s)} maxLength={b.long ? 3000 : 200} /> : <T w={500} size={14}>{b.label}</T>}
      {b.picks ? <Chips value={v[b.k] ?? (b.hint ? '' : b.picks[0])} onChange={s => set(b.k, s)} items={b.picks.map(s => ({ v: s, label: s }))} /> : null}</View>)}
      {x.voice ? <Row><Mic onError={setError} onText={s => setV(o => ({ ...o, [last.k]: `${o[last.k] ?? ''} ${s}`.trim() }))} /><T size={13} dim style={{ flex: 1 }}>{t('أو احكيها بصوتك، وهتتكتب مكانها.', 'Or say it, and it is written there.')}</T></Row> : null}</Card></Rise>
    {x.file ? <More title={t('من ملف', 'From a file')}><Choose ends={/\.(pdf|docx|pptx|txt|md)$/i} value={v.file ? [v.file] : []} onChange={l => set('file', l[0] ?? '')} /></More> : null}
    {x.brief ? <><T w={500} size={14}>{t('إزاي؟', 'How?')}</T><Chips value={voice} onChange={setVoice} items={[{ v: 1, label: t('بالصوت', 'By voice') }, { v: 0, label: t('كتابة', 'By writing') }]} /><T size={13} dim>{t('لما تخلص قول "قيّمني".', 'When you are done say "rate me".')}</T></> : null}
    {x.id === 'council' ? <Acts><T size={13} dim>{t('أربع آراء بيتجهزوا مع بعض، فممكن ياخدوا دقيقة. القرار في الآخر قرارك.', 'Four views are worked out side by side, so it can take a minute. The decision stays yours.')}</T></Acts> : null}
  </Screen>
}
