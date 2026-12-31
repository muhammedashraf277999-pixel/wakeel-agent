import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, View } from 'react-native'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { heard } from '../lib/heard'
import { cutsShort, handsFreeWork, listen, manualStop, speak, speaking, speakPlain, stayAwake, stopListening, stopSpeaking } from '../lib/voice'
import { Act, Button, Card, Chips, Icon, Press, Row, T, useColors } from './ui'

/** Phones close their listening screen at a short pause. What was heard waits a few seconds on the screen, and more can be said after it. */
function useMore() {
  const c = useColors(), [text, setText] = useState(''), [left, setLeft] = useState(0), done = useRef<((s: string) => void) | null>(null), said = useRef(''), voice = useRef<string | undefined>(undefined)
  const end = (s: string) => { const f = done.current; done.current = null; setText(''); setLeft(0); f?.(s) }
  useEffect(() => () => { done.current?.(''); done.current = null }, [])
  useEffect(() => { if (!left) return; const w = setTimeout(() => (left === 1 ? end(said.current) : setLeft(left - 1)), 1000); return () => clearTimeout(w) }, [left])
  const go = async () => { setLeft(0); const s = await listen(voice.current, true).catch(() => null); if (!done.current) return; if (s) setText(said.current = `${said.current} ${s}`); setLeft(WAIT) }
  const more = (s: string, lang?: string) => new Promise<string>(ok => { done.current?.(''); done.current = ok; said.current = s; voice.current = lang; setText(s); setLeft(WAIT) })
  const box = <Modal visible={!!text} transparent animationType="fade" onRequestClose={() => end('')}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)', padding: 16 }}><Card style={{ gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    <T w={700}>{left ? t(`هبدأ بعد ${left}`, `Starting in ${left}`) : t('سامعك، كمّل', 'Go on, I am listening')}</T>
    <ScrollView style={{ maxHeight: 220 }}><T size={18}>{text}</T></ScrollView>
    <Button icon="mic" title={t('لسه بتكلم، كمّل', 'I have more to say')} disabled={!left} onPress={go} />
    <Row><Button style={{ flex: 1 }} kind="soft" icon="checkmark" title={t('خلصت، ابدأ', 'Done, start')} onPress={() => end(said.current)} /><Button style={{ flex: 1 }} kind="soft" title={t('الغي', 'Cancel')} onPress={() => end('')} /></Row></Card></View></Modal>
  return { more, box: cutsShort ? box : null, stop: () => end('') }
}
const WAIT = 5
/** Talk instead of typing: it ends by itself a moment after the last word. `start` listens as soon as it appears. */
export function Mic({ onText, onError, light, start }: { onText: (s: string) => void; onError: (s: string) => void; light?: boolean; start?: boolean }) {
  const { more, box } = useMore(), c = useColors(), [state, setState] = useState<'' | 'on' | 'wait'>('')
  const go = async () => {
    if (state === 'on') { stopListening(); return setState('wait') }
    setState('on'); onError('')
    try { const h = await listen(undefined, true), s = h && cutsShort ? await more(h) : h; if (s) onText(s) } catch (e) { onError((e as Error).message) }
    setState('')
  }
  useEffect(() => { if (start) go(); return () => stopListening(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const color = light ? '#FFFFFF' : c.accent
  return <>{box}<Press accessibilityRole="button" accessibilityLabel={state === 'on' && manualStop ? t('خلصت كلام', 'Done talking') : t('اتكلم', 'Talk')} disabled={state === 'wait'} onPress={go}
    style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'on' ? '#B3261E' : light ? 'rgba(255,255,255,0.14)' : c.soft }}>
    {state === 'wait' ? <ActivityIndicator color={color} /> : <Icon name={state === 'on' ? 'stop' : 'mic'} size={22} color={state === 'on' ? '#FFFFFF' : color} />}</Press></>
}
/** The words of an answer, without its links, marks and tables. */
export const spoken = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/^[ |:-]+$/gm, '').replace(/\|/g, '، ').replace(/[*#`_>]/g, '').replace(/^\s*[-•]\s*/gm, '')
export function Speak({ text }: { text: string }) {
  const [on, setOn] = useState(false), [none, setNone] = useState(false)
  useEffect(() => stopSpeaking, [])
  return <Act icon={on ? 'stop' : 'volume-high-outline'} disabled={none} title={none ? t('مفيش صوت مثبت', 'No voice installed') : on ? t('وقّف', 'Stop') : t('اقراهالي', 'Read aloud')}
    onPress={async () => { if (on) { stopSpeaking(); return setOn(false) } const ok = await speak(spoken(text)).catch(() => false); setOn(ok); setNone(!ok) }} />
}

const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
export type Heed = { id: string; /** What to say aloud: an answer, a question, or a step to allow. */ text: string | null; kind: 'answer' | 'question' | 'allow' }
/** Talking without touching the phone: it reads each new answer or question, listens until the person stops talking, then acts. `last` is the newest thing to say, or null while the agent works. A step that sends or deletes is read aloud and goes on only after a clear yes and nothing else; anything unclear is asked again and then left to the buttons. The microphone is open only while the screen says so. */
export function Call({ last, voice, onSay, onAllow, onStop, onEnd, onError }: { last: Heed | null; voice?: string; onSay: (s: string, to: Heed) => Promise<unknown>; onAllow: (id: string, yes: boolean) => Promise<unknown>; onStop: () => Promise<unknown>; onEnd: () => void; onError: (s: string) => void }) {
  const c = useColors(), [state, setState] = useState<'think' | 'talk' | 'hear' | 'press' | 'rest'>('think'), [mine, setMine] = useState(voice ?? ''), sound = useApi<{ natural: boolean; able: boolean }>('/voice'), [natural, setNatural] = useState<boolean | null>(null)
  const { more, box, stop } = useMore(), on = useRef(true), told = useRef(''), tongue = useRef(mine), said = useRef(false), round = useRef(0), ear = useRef<Promise<unknown>>(Promise.resolve()); tongue.current = mine
  useEffect(() => { on.current = true; stayAwake(true); return () => { on.current = false; round.current++; stop(); stayAwake(false); stopSpeaking(); stopListening(true) } }, [])
  const say = async (s: string) => { if (await speak(s, voice).catch(() => false)) { await nap(300); while (on.current && speaking()) await nap(150) } }
  /** One microphone at a time: whatever was listening is dropped first. */
  const hear = async () => { stopListening(true); await ear.current.catch(() => {}); if (!on.current) return null; const h = listen(tongue.current || undefined, true); ear.current = h; return h.catch(e => { onError((e as Error).message); onEnd(); return null }) }
  /** While it works, only the words that stop it count. */
  const watch = async (mark: number, times: number) => {
    for (let n = 0; n < times && on.current && round.current === mark; n++) {
      setState('hear'); const w = await hear(); if (!on.current || round.current !== mark) return
      const h = w && heard(w); if (h === 'stop' || h === 'no') { setState('think'); return void await onStop() } if (h === 'end') return onEnd()
      if (w) speakPlain(t('لسه شغال على اللي فات. قول وقف لو عايز أوقفه.', 'Still working on the last one. Say stop to stop it.'))
    }
    setState('think')
  }
  useEffect(() => {
    if (last) return; const mark = ++round.current; setState('think'); if (!said.current) return
    // One word when the work takes a while, so silence is not taken for a mistake. Then the computer listens for a stop; on a phone that opens a window over the screen, so it waits for a press.
    const h = setTimeout(async () => { if (!on.current) return; speakPlain(t('تمام، شغال عليها.', 'Okay, working on it.')); await nap(2500); if (handsFreeWork && round.current === mark) await watch(mark, 6) }, 5000); return () => clearTimeout(h)
  }, [last]) // eslint-disable-line react-hooks/exhaustive-deps
  const turn = async (to: Heed, aloud: boolean) => {
    const mark = ++round.current, gone = () => !on.current || round.current !== mark; stopListening(true)
    if (aloud && to.text) { setState('talk'); await say(spoken(to.text).slice(0, 1200)) }
    for (let miss = 0; !gone(); miss++) {
      if (miss === 2) return setState(to.kind === 'allow' ? 'press' : 'rest') // nobody is there: the microphone closes until a press
      if (miss) { setState('talk'); await say(to.kind === 'allow' ? t('قول أيوه أو لأ.', 'Say yes or no.') : t('سامعك، قول عايز إيه.', 'I am listening. What do you need?')); if (gone()) return }
      setState('hear'); let w = await hear(); if (gone()) return; if (!w) continue
      if (cutsShort && to.kind !== 'allow' && !heard(w)) { w = await more(w, tongue.current || undefined); if (gone()) return; if (!w) return setState('rest') } // a word like stop or end is taken at once
      const h = heard(w); if (h === 'end') return onEnd()
      if (to.kind === 'allow') { if (h !== 'yes' && h !== 'no' && h !== 'stop') continue; said.current = true; setState('think'); return void await onAllow(to.id, h === 'yes') }
      if (h === 'stop') return setState('rest')
      said.current = true; setState('think'); return void await onSay(w, to)
    }
  }
  const id = last?.id
  useEffect(() => { if (last && told.current !== last.id) { told.current = last.id; void turn(last, true) } }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const press = () => { if (!last) { if (state === 'hear') return stopListening(); return void watch(round.current, 1) } if (state === 'talk') return stopSpeaking(); if (state === 'hear') return stopListening(); void turn(last, false) }
  const now = state, label = now === 'think' ? t('شغال على طلبك. دوس وقول "وقف" لو عايز', 'Working on it. Tap and say "stop" to stop') : now === 'talk' ? t('بتكلم. دوس علشان تقاطعني', 'Talking. Tap to cut in') : now === 'press' ? t('ما سمعتش أيوه أو لأ. راجع الخطوة ودوس، أو دوس هنا وقولها', 'No clear yes or no. Check the step and press, or tap here and say it') : now === 'rest' ? t('المايك مقفول. دوس وكمّل كلام', 'The microphone is off. Tap to go on') : last ? t('المايك شغال، سامعك', 'The microphone is on, go ahead') : t('المايك شغال، قول "وقف" لو عايز أوقف', 'The microphone is on. Say "stop" to stop'), pick = natural ?? sound.data?.natural ?? true
  return <Card style={{ gap: 10, borderColor: c.accent }}>{box}<Row>
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={press} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}><Row><Icon name={now === 'think' ? 'ellipsis-horizontal' : now === 'talk' ? 'volume-high' : now === 'press' ? 'hand-left-outline' : now === 'rest' ? 'mic-off' : 'mic'} color={now === 'hear' ? '#D93025' : c.accent} />{now === 'hear' ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#D93025' }} /> : null}<T w={500} style={{ flex: 1 }}>{label}</T></Row></Press>
    <Press accessibilityRole="button" accessibilityLabel={t('اقفل المكالمة', 'End the call')} onPress={onEnd} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#B3261E', alignItems: 'center', justifyContent: 'center' }}><Icon name="call" color="#FFFFFF" size={20} /></Press></Row>
    {voice ? <Chips value={mine} onChange={setMine} items={[{ v: voice, label: t('هتكلم باللغة اللي بتعلمها', 'I speak the language I learn') }, { v: 'ar-EG', label: t('هتكلم عربي', 'I speak Arabic') }]} />
      : sound.data?.able ? <Chips value={pick ? 1 : 0} onChange={v => { setNatural(!!v); api('POST', '/voice', { natural: !!v }).catch(e => { setNatural(null); onError((e as Error).message) }) }} items={[{ v: 1, label: t('صوت مصري (Gemini)', 'Egyptian voice (Gemini)') }, { v: 0, label: t('صوت الجهاز', 'Voice of the device') }]} /> : null}
  </Card>
}
