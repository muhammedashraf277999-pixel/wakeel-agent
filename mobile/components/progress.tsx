import { useEffect, useState } from 'react'
import { AccessibilityInfo, Animated, View } from 'react-native'
import { t } from '../lib/i18n'
import { Row, T, useColors } from './ui'

export type Work = { label: string; steps: number; share: number | null; left: number | null }
const about = (s: number) => (s < 55 ? t(`${Math.max(5, Math.ceil(s / 5) * 5)} ثانية`, `${Math.max(5, Math.ceil(s / 5) * 5)} seconds`) : s < 3300 ? (m => (m === 1 ? t('دقيقة', 'a minute') : m === 2 ? t('دقيقتين', '2 minutes') : t(`${m} ${m > 10 ? 'دقيقة' : 'دقايق'}`, `${m} minutes`)))(Math.round(s / 60)) : t('أكتر من ساعة', 'over an hour'))
/** How far the running task is. The bar fills by work that is really done; when nothing can be measured it only shows that work goes on. */
export function Progress({ work, small }: { work: Work; small?: boolean }) {
  const c = useColors(), known = work.share !== null, [share] = useState(() => new Animated.Value(work.share ?? 0)), [move] = useState(() => new Animated.Value(0)), [still, setStill] = useState(false)
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => {}) }, [])
  useEffect(() => { Animated.timing(share, { toValue: work.share ?? 0, duration: still ? 0 : 500, useNativeDriver: false }).start() }, [work.share, still])
  useEffect(() => { if (known || still) return; const go = Animated.loop(Animated.sequence([1, 0].map(toValue => Animated.timing(move, { toValue, duration: 1400, useNativeDriver: false })))); go.start(); return () => go.stop() }, [known, still])
  const percent = (v: Animated.Value, to: string) => v.interpolate({ inputRange: [0, 1], outputRange: ['0%', to] }), fill = known ? { width: percent(share, '100%') } : { width: '30%' as const, marginStart: percent(move, '70%') }, time = work.left !== null ? t(`باقي حوالي ${about(work.left)}`, `About ${about(work.left)} left`) : t('الوقت المتبقي لسه مش معروف', 'Time left is not known yet')
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={`${work.label}. ${time}`} accessibilityValue={known ? { min: 0, max: 100, now: Math.round(work.share! * 100) } : undefined} style={{ gap: 6 }}>
    {small ? null : <Row><T size={14} w={500} lines={1} style={{ flex: 1 }}>{work.label}</T>{known ? <T size={13} w={700} color={c.accent}>{Math.round(work.share! * 100)}%</T> : null}</Row>}
    <View style={{ height: small ? 4 : 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><Animated.View style={[{ height: '100%', borderRadius: 4, backgroundColor: c.accent }, fill]} /></View>
    <T size={12} dim lines={1}>{small ? `${work.label} · ${time}` : `${time}${work.steps ? ` · ${work.steps === 1 ? t('خلصت خطوة', '1 step done') : t(`خلص ${work.steps} خطوات`, `${work.steps} steps done`)}` : ''}`}</T>
  </View>
}
