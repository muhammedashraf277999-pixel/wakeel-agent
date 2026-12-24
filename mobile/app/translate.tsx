import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Icon, Note, Press, Row, Screen, T, useColors } from '../components/ui'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { listen, manualStop, speak, speaking, stayAwake, stopListening, stopSpeaking } from '../lib/voice'

const tongues = () => [{ v: 'ar-EG', label: t('مصري', 'Egyptian Arabic') }, { v: 'en-US', label: t('إنجليزي', 'English') }, { v: 'fr-FR', label: t('فرنساوي', 'French') }, { v: 'de-DE', label: t('ألماني', 'German') }, { v: 'es-ES', label: t('إسباني', 'Spanish') }, { v: 'it-IT', label: t('إيطالي', 'Italian') }, { v: 'tr-TR', label: t('تركي', 'Turkish') }, { v: 'ru-RU', label: t('روسي', 'Russian') }, { v: 'zh-CN', label: t('صيني', 'Chinese') }, { v: 'hi-IN', label: t('هندي', 'Hindi') }]
type Line = { side: 0 | 1; said: string; out: string }
const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Two people and one device: each presses their side, talks, and the other hears it in their own language. */
export default function Translate() {
  const c = useColors(), all = tongues(), [pair, setPair] = useState<[string, string]>(['ar-EG', 'en-US']), [lines, setLines] = useState<Line[]>([]), [now, setNow] = useState<{ side: 0 | 1; at: 'hear' | 'work' | 'talk' } | null>(null), [auto, setAuto] = useState(0), [error, setError] = useState('')
  const turn = useRef(0), live = useRef({ auto, pair }); live.current = { auto, pair }
  useEffect(() => { stayAwake(true); return () => { turn.current++; stayAwake(false); stopListening(true); stopSpeaking() } }, [])
  const name = (v: string) => all.find(x => x.v === v)!.label
  const go = async (first: 0 | 1) => {
    if (now) { if (now.at === 'hear' && now.side === first) return stopListening(); turn.current++; stopListening(true); stopSpeaking(); return setNow(null) }
    const mine = ++turn.current, gone = () => mine !== turn.current; setError('')
    try {
      for (let side = first; !gone(); side = side ? 0 : 1) {
        const p = live.current.pair, from = p[side], to = p[side ? 0 : 1]
        setNow({ side, at: 'hear' }); const said = await listen(from, true); if (gone()) return; if (!said) break
        setNow({ side, at: 'work' }); const { text } = await api<{ text: string }>('POST', '/interpret', { text: said.slice(0, 3000), from, to }); if (gone()) return
        setLines(l => [{ side, said, out: text }, ...l].slice(0, 60)); setNow({ side, at: 'talk' })
        if (await speak(text, to === 'ar-EG' ? 'en-US' : to).catch(() => false)) { await nap(300); while (!gone() && speaking()) await nap(150) }
        if (!live.current.auto) break
      }
    } catch (e) { if (!gone()) setError((e as Error).message) }
    if (!gone()) setNow(null)
  }
  const side = (i: 0 | 1) => { const on = now?.side === i, label = on ? now.at === 'hear' ? manualStop ? t('سامعك، دوس لما تخلص', 'Listening, press when done') : t('سامعك', 'Listening') : now.at === 'work' ? t('بيترجم', 'Translating') : t('بيقولها', 'Saying it') : t(`اتكلم ${name(pair[i])}`, `Speak ${name(pair[i])}`)
    return <Press accessibilityRole="button" accessibilityLabel={label} onPress={() => go(i)} style={{ flex: 1, minHeight: 112, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, backgroundColor: on && now.at === 'hear' ? '#B3261E' : i ? c.heroB : c.heroA }}>
      <Icon name={on ? now.at === 'hear' ? 'ear' : now.at === 'work' ? 'ellipsis-horizontal' : 'volume-high' : 'mic'} size={30} color="#FFFFFF" /><T w={700} color="#FFFFFF" style={{ textAlign: 'center' }}>{label}</T></Press> }
  const pick = (i: 0 | 1) => (v: string) => setPair(p => (p[i ? 0 : 1] === v ? [p[1], p[0]] : i ? [p[0], v] : [v, p[1]]))
  return <Screen back title={t('ترجمة فورية بين اتنين', 'Live translation for two')} footer={<Row>{side(0)}{side(1)}</Row>}>
    {error ? <Note bad text={error} /> : null}
    {lines.length ? null : <><T dim>{t('كل واحد يدوس على ناحيته ويتكلم بلغته، والتاني يسمعها بلغته هو. محتاج نت ومفتاح نموذج.', 'Each person presses their side and talks, and the other hears it in their own language. It needs the internet and a model key.')}</T>
      <T w={500} size={14}>{t('أنا بتكلم', 'I speak')}</T><Chips value={pair[0]} onChange={pick(0)} items={all} /><T w={500} size={14}>{t('واللي قدامي بيتكلم', 'The other person speaks')}</T><Chips value={pair[1]} onChange={pick(1)} items={all} />
      <T w={500} size={14}>{t('الدور', 'Turns')}</T><Chips value={auto} onChange={setAuto} items={[{ v: 0, label: t('كل واحد يدوس', 'Each presses') }, { v: 1, label: t('يبدّل لوحده', 'Switches by itself') }]} /></>}
    {lines.map((l, i) => <Card key={lines.length - i} style={{ gap: 4, ...(l.side ? { backgroundColor: c.soft } : {}) }}><T size={13} dim>{l.said}</T><T w={700} size={i ? 16 : 22} selectable>{l.out}</T>
      <View style={{ alignSelf: 'flex-start' }}><Press accessibilityRole="button" accessibilityLabel={t('قولها تاني', 'Say it again')} onPress={() => { const to = pair[l.side ? 0 : 1]; if (!now) void speak(l.out, to === 'ar-EG' ? 'en-US' : to) }} style={{ padding: 8 }}><Icon name="volume-high-outline" color={c.accent} /></Press></View></Card>)}
    {lines.length ? <Button kind="soft" icon="swap-horizontal" title={t('محادثة جديدة أو لغة تانية', 'A new talk or other languages')} onPress={() => { turn.current++; stopListening(true); stopSpeaking(); setNow(null); setLines([]) }} /> : null}
    <T size={13} dim>{t('الترجمة مش متسجلة في أي مكان وبتروح لما تقفل الشاشة. في الكلام الطبي أو القانوني استعين بمترجم.', 'Nothing here is kept: it goes when you close the screen. For medical or legal talk use a human interpreter.')}</T>
  </Screen>
}
