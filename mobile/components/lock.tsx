import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { t } from '../lib/i18n'
import { loadLock, unlock, useLockSetting } from '../lib/lock'
import { Button, Icon, T, useColors } from './ui'

const AWAY = 30_000
/** Covers the app until the fingerprint or phone PIN is accepted. */
export function Lock() {
  const c = useColors(), on = useLockSetting()
  const [open, setOpen] = useState(false), left = useRef(0), asking = useRef(false)
  const wasOn = useRef<boolean | null>(null)
  const ask = useCallback(async () => {
    if (asking.current) return
    asking.current = true
    try { if (await unlock()) setOpen(true) } finally { asking.current = false }
  }, [])
  useEffect(() => { loadLock().catch(() => {}) }, [])
  useEffect(() => {
    if (wasOn.current === false && on) setOpen(true) // just switched on, already authenticated
    else if (wasOn.current === null && on) ask()
    wasOn.current = on
  }, [on, ask])
  useEffect(() => {
    const s = AppState.addEventListener('change', a => {
      if (a === 'background') left.current = Date.now()
      if (a === 'active' && on && left.current && !asking.current && Date.now() - left.current > AWAY) { setOpen(false); ask() }
      if (a === 'active') left.current = 0
    })
    return () => s.remove()
  }, [on, ask])
  if (on === false || open) return null
  return <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }]}>
    {on ? <><Icon name="lock-closed" size={44} color={c.accent} /><T size={20} w={700}>{t('وكيلي مقفول', 'Wakeel is locked')}</T><Button icon="finger-print" title={t('افتح', 'Unlock')} onPress={ask} /></> : null}
  </View>
}
