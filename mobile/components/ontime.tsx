import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { askExact, canBeExact } from '../lib/background'
import { t } from '../lib/i18n'
import { Card, Icon, Row, T, useColors } from './ui'

/** Shown until Android is allowed to send reminders at their very minute. */
export function OnTime() {
  const c = useColors(), [show, setShow] = useState(false)
  useFocusEffect(useCallback(() => {
    const check = () => setShow(!canBeExact())
    check()
    const s = AppState.addEventListener('change', a => { if (a === 'active') check() })
    return () => s.remove()
  }, []))
  return show ? <Card label={t('خلّي التنبيه في ميعاده بالظبط', 'Get reminders right on time')} onPress={askExact} style={{ borderColor: c.accent }}><Row><Icon name="alarm" color={c.accent} /><T w={700} style={{ flex: 1 }}>{t('خلّي التنبيه في ميعاده بالظبط', 'Get reminders right on time')}</T></Row><T dim>{t('اضغط وشغّل "المنبهات والتذكيرات" لوكيلي. من غيرها ممكن يتأخر لما الموبايل يكون نايم.', 'Tap and allow "Alarms & reminders" for Wakeel. Without it a reminder can be late while the phone sleeps.')}</T></Card> : null
}
