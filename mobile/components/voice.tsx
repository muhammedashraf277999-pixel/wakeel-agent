import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { listen, manualStop, speak, speaking, speakPlain, stopListening, stopSpeaking } from '../lib/voice'
import { Button, Card, Chips, Icon, Press, Row, T, useColors } from './ui'

/** Talk instead of typing. `start` listens as soon as it appears. */
export function Mic({ onText, onError, light, start }: { onText: (s: string) => void; onError: (s: string) => void; light?: boolean; start?: boolean }) {
  const c = useColors(), [state, setState] = useState<'' | 'on' | 'wait'>('')
  const go = async () => {
    if (state === 'on') { stopListening(); return setState('wait') }
    setState('on'); onError('')
    try { const s = await listen(); if (s) onText(s) } catch (e) { onError((e as Error).message) }
    setState('')
  }
  useEffect(() => { if (start) go(); return stopListening }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const color = light ? '#FFFFFF' : c.accent
  return <Press accessibilityRole="button" accessibilityLabel={state === 'on' && manualStop ? t('خلصت كلام', 'Done talking') : t('اتكلم', 'Talk')} disabled={state === 'wait'} onPress={go}
    style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'on' ? '#B3261E' : light ? 'rgba(255,255,255,0.14)' : c.soft }}>
    {state === 'wait' ? <ActivityIndicator color={color} /> : <Icon name={state === 'on' ? 'stop' : 'mic'} size={22} color={state === 'on' ? '#FFFFFF' : color} />}</Press>
}
/** The words of an answer, without its links, marks and tables. */
export const spoken = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/^[ |:-]+$/gm, '').replace(/\|/g, '، ').replace(/[*#`_>]/g, '').replace(/^\s*[-•]\s*/gm, '')
export function Speak({ text }: { text: string }) {
  const [on, setOn] = useState(false), [none, setNone] = useState(false)
  useEffect(() => stopSpeaking, [])
  return <Button style={{ flex: 1 }} kind="soft" icon={on ? 'stop' : 'volume-high-outline'} disabled={none} title={none ? t('مفيش صوت مثبت', 'No voice installed') : on ? t('وقّف', 'Stop') : t('اقراهالي', 'Read aloud')}
    onPress={async () => { if (on) { stopSpeaking(); return setOn(false) } const ok = await speak(spoken(text)).catch(() => false); setOn(ok); setNone(!ok) }} />
}

const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
export type Heed = { id: string; /** What to say aloud: an answer, a question, or a step to allow. */ text: string | null; kind: 'answer' | 'question' | 'allow' }
/** Talking without touching the phone: it reads each new answer or question, listens, then acts. `last` is the newest thing to say, or null while the agent works. A step that sends or deletes is read aloud and allowed by a press only, because a word can be misheard. */
export function Call({ last, voice, onSay, onEnd, onError }: { last: Heed | null; voice?: string; onSay: (s: string, to: Heed) => Promise<unknown>; onEnd: () => void; onError: (s: string) => void }) {
  const c = useColors(), [state, setState] = useState<'think' | 'talk' | 'hear' | 'press'>('think'), [mine, setMine] = useState(voice ?? ''), sound = useApi<{ natural: boolean; able: boolean }>('/voice'), [natural, setNatural] = useState<boolean | null>(null)
  const on = useRef(true), told = useRef(''), tongue = useRef(mine), said = useRef(false); tongue.current = mine
  useEffect(() => { on.current = true; return () => { on.current = false; stopSpeaking(); stopListening() } }, [])
  const say = async (s: string) => { if (await speak(s, voice).catch(() => false)) { await nap(300); while (on.current && speaking()) await nap(150) } }
  // One word when the work takes a while, so silence is not taken for a mistake.
  useEffect(() => { if (last || !said.current) return; const h = setTimeout(() => { if (on.current) speakPlain(t('تمام، شغال عليها.', 'Okay, working on it.')) }, 7000); return () => clearTimeout(h) }, [last])
  const id = last?.id
  useEffect(() => {
    if (!last || told.current === last.id) return
    told.current = last.id
    void (async () => {
      if (last.text) { setState('talk'); await say(spoken(last.text).slice(0, 1200)) }
      if (!on.current || told.current !== last.id) return
      if (last.kind === 'allow') return setState('press')
      setState('hear')
      const words = await listen(tongue.current || undefined, true).catch(e => { onError((e as Error).message); return null })
      if (!on.current) return
      if (!words) return onEnd() // nothing was said: the call ends instead of listening forever
      said.current = true; setState('think'); await onSay(words, last)
    })()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = !last ? 'think' : state, label = now === 'think' ? t('شغال على طلبك...', 'Working on it...') : now === 'talk' ? t('بتكلم. اضغط علشان ترد', 'Talking. Tap to answer') : now === 'press' ? t('راجع الخطوة واضغط موافق أو ارفض', 'Check the step, then press Allow or Refuse') : t('سامعك، اتكلم', 'Listening, go ahead'), pick = natural ?? sound.data?.natural ?? true
  return <Card style={{ gap: 10, borderColor: c.accent }}><Row>
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={() => { if (now === 'talk') stopSpeaking(); else if (now === 'hear') stopListening() }} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}><Row><Icon name={now === 'think' ? 'ellipsis-horizontal' : now === 'talk' ? 'volume-high' : now === 'press' ? 'hand-left-outline' : 'mic'} color={c.accent} /><T w={500} style={{ flex: 1 }}>{label}</T></Row></Press>
    <Press accessibilityRole="button" accessibilityLabel={t('اقفل المكالمة', 'End the call')} onPress={onEnd} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#B3261E', alignItems: 'center', justifyContent: 'center' }}><Icon name="call" color="#FFFFFF" size={20} /></Press></Row>
    {voice ? <Chips value={mine} onChange={setMine} items={[{ v: voice, label: t('هتكلم باللغة اللي بتعلمها', 'I speak the language I learn') }, { v: 'ar-EG', label: t('هتكلم عربي', 'I speak Arabic') }]} />
      : sound.data?.able ? <Chips value={pick ? 1 : 0} onChange={v => { setNatural(!!v); api('POST', '/voice', { natural: !!v }).catch(e => { setNatural(null); onError((e as Error).message) }) }} items={[{ v: 1, label: t('صوت مصري (Gemini)', 'Egyptian voice (Gemini)') }, { v: 0, label: t('صوت الجهاز', 'Voice of the device') }]} /> : null}
  </Card>
}
