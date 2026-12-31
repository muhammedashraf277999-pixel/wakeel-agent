import { useState } from 'react'
import { Platform, TextInput, View } from 'react-native'
import { api } from '../lib/api'
import { getLang, t } from '../lib/i18n'
import { useAct } from './care'
import { Icon, Note, Press, useColors } from './ui'
import { Mic } from './voice'

/** One box on a list's screen: said or written in the person's own words, and it goes to its place with no form to fill. */
export function Say({ area, hint }: { area: 'dues' | 'renewals' | 'home_bills' | 'upkeep' | 'occasions' | 'medicines' | 'saving_goal' | 'health_log' | 'notes' | 'add_expense'; hint: string }) {
  const c = useColors(), ar = getLang() === 'ar', { id, busy, error, ok, act, setError } = useAct(), [text, setText] = useState(''), can = !busy && text.trim().length > 2
  const send = (s: string) => act('say', async () => { const r = await api<{ text: string }>('POST', '/quick', { id, area, text: s.trim().slice(0, 1000) }); setText(''); return r })
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 24, paddingHorizontal: 8, paddingVertical: 5, boxShadow: '0 8px 24px rgba(3, 30, 20, 0.08)' }}>
      <TextInput accessibilityLabel={t('قولها وأنا أسجلها', 'Say it and I will write it down')} value={text} onChangeText={setText} maxLength={1000} placeholder={hint} placeholderTextColor={c.dim} returnKeyType="send" onSubmitEditing={() => can && send(text)}
        style={{ flex: 1, color: c.text, fontFamily: 'Plex_400', fontSize: 15, minHeight: 44, paddingHorizontal: 10, textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}) }} />
      <Mic onError={setError} onText={s => (text.trim() ? setText(v => `${v} ${s}`) : void send(s))} />
      <Press accessibilityRole="button" accessibilityLabel={t('سجلها', 'Write it down')} accessibilityState={{ disabled: !can, busy: !!busy }} disabled={!can} onPress={() => send(text)} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: can ? 1 : 0.45 }}><Icon name={busy ? 'hourglass-outline' : 'checkmark'} size={20} color={c.onAccent} /></Press>
    </View>
    {error ? <Note bad text={error} /> : ok ? <Note good bad={ok.includes('⚠️')} text={ok} /> : null}
  </View>
}
