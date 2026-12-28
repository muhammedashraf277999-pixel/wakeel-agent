import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { ScrollView } from 'react-native'
import { restart } from '../lib/background'
import { t } from '../lib/i18n'
import { Button, Icon, T, useColors } from './ui'

/** Shown in place of the app when it cannot open or a screen breaks, so there is always a way on. */
export function StartTrouble({ text, onRetry }: { text?: string; onRetry?: () => void }) {
  const c = useColors()
  useEffect(() => { SplashScreen.hideAsync().catch(() => {}) }, [])
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
    <Icon name={text ? 'alert-circle-outline' : 'time-outline'} size={44} color={c.accent} />
    <T size={20} w={700} style={{ textAlign: 'center' }}>{text ? t('حصلت مشكلة في الشاشة دي', 'Something went wrong on this screen') : t('الفتح واخد وقت أطول من العادي', 'Opening takes longer than usual')}</T>
    <T dim style={{ textAlign: 'center' }}>{t('شغلك وبياناتك محفوظين.', 'Your work and data are safe.')}</T>
    {onRetry ? <Button icon="refresh" title={t('ارجع للرئيسية', 'Back to the start')} onPress={onRetry} /> : null}
    <Button kind={onRetry ? 'soft' : undefined} icon="power" title={t('اقفل وافتح من جديد', 'Close and open again')} onPress={restart} />
    {text ? <T size={12} dim selectable style={{ textAlign: 'center' }}>{text}</T> : null}
  </ScrollView>
}
