import { useEffect, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { t } from '../lib/i18n'
import { listen, manualStop, speak, stopListening, stopSpeaking } from '../lib/voice'
import { Button, Icon, Press, useColors } from './ui'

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
export function Speak({ text }: { text: string }) {
  const [on, setOn] = useState(false), [none, setNone] = useState(false)
  useEffect(() => stopSpeaking, [])
  return <Button style={{ flex: 1 }} kind="soft" icon={on ? 'stop' : 'volume-high-outline'} disabled={none} title={none ? t('مفيش صوت مثبت', 'No voice installed') : on ? t('وقّف', 'Stop') : t('اقراهالي', 'Read aloud')}
    onPress={async () => { if (on) { stopSpeaking(); return setOn(false) } const ok = await speak(text.replace(/https?:\/\/\S+/g, '').replace(/[*#`_]/g, '')).catch(() => false); setOn(ok); setNone(!ok) }} />
}
