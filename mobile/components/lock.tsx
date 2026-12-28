import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { askPhone, loadLock, useLockSetting } from '../lib/lock'
import { Button, Field, Icon, T, useColors } from './ui'

const AWAY = 30_000
/** Covers the app until the fingerprint, the phone's PIN or the account's password is accepted. */
export function Lock() {
  const c = useColors(), on = useLockSetting()
  const [open, setOpen] = useState(false), left = useRef(0), owed = useRef(false), turn = useRef(0)
  const [why, setWhy] = useState(''), [byWord, setByWord] = useState(false), [word, setWord] = useState(''), [busy, setBusy] = useState(false)
  const wasOn = useRef<boolean | null>(null)
  const enter = useCallback(() => { left.current = 0; owed.current = false; setWhy(''); setWord(''); setByWord(false); setOpen(true) }, [])
  const ask = useCallback(async () => {
    // Asked for while the app is not on the screen, it would never appear. It waits for the app to come back.
    if (AppState.currentState === 'background') { owed.current = true; return }
    owed.current = false; setWhy('')
    const mine = ++turn.current, no = await askPhone()
    if (no === null) enter(); else if (mine === turn.current) setWhy(no)
  }, [enter])
  const check = async () => { setBusy(true); setWhy(''); try { await api('POST', '/verify', { password: word }); enter() } catch (e) { setWhy((e as Error).message) } finally { setBusy(false) } }
  useEffect(() => { loadLock().catch(() => {}) }, [])
  useEffect(() => {
    if (wasOn.current === false && on) setOpen(true) // just switched on, already authenticated
    else if (wasOn.current === null && on) ask()
    wasOn.current = on
  }, [on, ask])
  useEffect(() => {
    const s = AppState.addEventListener('change', a => {
      if (a === 'background') left.current = Date.now()
      if (a !== 'active') return
      const long = left.current > 0 && Date.now() - left.current > AWAY; left.current = 0
      if (on && long) setOpen(false)
      if (on && (long || owed.current)) ask()
    })
    return () => s.remove()
  }, [on, ask])
  if (on === false || open) return null
  return <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }]}>
    {on ? <><Icon name="lock-closed" size={44} color={c.accent} /><T size={20} w={700}>{t('وكيلي مقفول', 'Wakeel is locked')}</T>
      <Button icon="finger-print" title={t('افتح', 'Unlock')} onPress={ask} />
      {why ? <T style={{ textAlign: 'center' }}>{why}</T> : null}
      {byWord ? <View style={{ alignSelf: 'stretch', maxWidth: 420, gap: 12 }}><Field ltr secureTextEntry autoFocus autoCapitalize="none" label={t('كلمة مرور حسابك في وكيلي', 'Your Wakeel account password')} value={word} onChangeText={setWord} onSubmitEditing={() => { if (word && !busy) check() }} /><Button busy={busy} disabled={busy || !word} title={t('ادخل', 'Go in')} onPress={check} /></View>
        : <Button kind="soft" title={t('افتح بكلمة مرور حسابك', 'Use your account password')} onPress={() => setByWord(true)} />}</> : null}
  </View>
}
