import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { alertHold, allowAlerts, askExact, changeBackground, type Hold } from '../lib/background'
import { t } from '../lib/i18n'
import { Card, Icon, Row, T, useColors } from './ui'

/** Shown while something on the phone stops alerts from coming, or from coming on time. One press deals with it. */
export function OnTime() {
  const c = useColors(), [hold, setHold] = useState<Hold>(null)
  const check = useCallback(() => { void alertHold().then(setHold).catch(() => {}) }, [])
  useFocusEffect(useCallback(() => {
    check()
    const s = AppState.addEventListener('change', a => { if (a === 'active') check() }), every = setInterval(check, 3000)
    return () => { s.remove(); clearInterval(every) }
  }, [check]))
  if (!hold) return null
  const [title, text, fix] = hold === 'blocked' ? [t('التنبيهات مقفولة، ومش هيوصلك حاجة', 'Alerts are blocked, so nothing will reach you'), t('اضغط هنا ووافق على الإشعارات لوكيلي.', 'Tap here and allow notifications for Wakeel.'), allowAlerts] as const
    : hold === 'off' ? [t('الشغل في الخلفية مقفول', 'Background work is off'), t('التنبيه مش هيرن والتطبيق مقفول. اضغط علشان تشغله.', 'An alert cannot ring while the app is closed. Tap to turn it on.'), () => changeBackground(true)] as const
      : [t('خلّي التنبيه في ميعاده بالظبط', 'Get reminders right on time'), t('اضغط وشغّل "المنبهات والتذكيرات" لوكيلي. من غيرها ممكن يتأخر لما الموبايل يكون نايم.', 'Tap and allow "Alarms & reminders" for Wakeel. Without it a reminder can be late while the phone sleeps.'), askExact] as const
  return <Card label={title} onPress={() => { void Promise.resolve(fix()).then(check).catch(() => {}) }} style={{ borderColor: hold === 'late' ? c.accent : c.bad }}><Row><Icon name={hold === 'late' ? 'alarm' : 'notifications-off'} color={hold === 'late' ? c.accent : c.bad} /><T w={700} style={{ flex: 1 }}>{title}</T></Row><T dim>{text}</T></Card>
}
