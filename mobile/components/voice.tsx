import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { t } from '../lib/i18n'
import { listen, manualStop, speak, speaking, stopListening, stopSpeaking } from '../lib/voice'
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
/** Talking without touching the phone: it reads each new answer, then listens, then sends. `last` is the newest finished message, or null while one is being answered. */
export function Call({ last, voice, onSay, onEnd, onError }: { last: { id: string; text: string | null } | null; voice?: string; onSay: (s: string) => Promise<unknown>; onEnd: () => void; onError: (s: string) => void }) {
  const c = useColors(), [state, setState] = useState<'think' | 'talk' | 'hear'>('think'), [mine, setMine] = useState(voice ?? '')
  const on = useRef(true), told = useRef(''), tongue = useRef(mine); tongue.current = mine
  useEffect(() => { on.current = true; return () => { on.current = false; stopSpeaking(); stopListening() } }, [])
  const id = last?.id
  useEffect(() => {
    if (!last || told.current === last.id) return
    told.current = last.id
    void (async () => {
      if (last.text) {
        setState('talk')
        if (await speak(spoken(last.text), voice).catch(() => false)) { await nap(500); while (on.current && speaking()) await nap(200) }
      }
      if (!on.current) return
      setState('hear')
      const said = await listen(tongue.current || undefined, true).catch(e => { onError((e as Error).message); return null })
      if (!on.current) return
      if (!said) return onEnd() // nothing was said: the call ends instead of listening forever
      setState('think'); await onSay(said)
    })()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = !last || state === 'think' ? t('بفكر...', 'Thinking...') : state === 'talk' ? t('بتكلم. اضغط علشان ترد', 'Talking. Tap to answer') : t('سامعك، اتكلم', 'Listening, go ahead')
  return <Card style={{ gap: 10, borderColor: c.accent }}><Row>
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={() => { if (state === 'talk') stopSpeaking(); else if (state === 'hear') stopListening() }} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}><Row><Icon name={!last || state === 'think' ? 'ellipsis-horizontal' : state === 'talk' ? 'volume-high' : 'mic'} color={c.accent} /><T w={500} style={{ flex: 1 }}>{label}</T></Row></Press>
    <Press accessibilityRole="button" accessibilityLabel={t('اقفل المكالمة', 'End the call')} onPress={onEnd} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#B3261E', alignItems: 'center', justifyContent: 'center' }}><Icon name="call" color="#FFFFFF" size={20} /></Press></Row>
    {voice ? <Chips value={mine} onChange={setMine} items={[{ v: voice, label: t('هتكلم باللغة اللي بتعلمها', 'I speak the language I learn') }, { v: 'ar-EG', label: t('هتكلم عربي', 'I speak Arabic') }]} /> : null}
  </Card>
}
