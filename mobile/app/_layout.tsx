import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular'
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium'
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { createContext, useContext, useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
import { Lock } from '../components/lock'
import { useColors, useDark } from '../components/ui'
import { flushOutbox, isOffline, restore, setSignedOutHandler } from '../lib/api'
import { loadLang, useLang } from '../lib/i18n'

SplashScreen.preventAutoHideAsync()
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, gcTime: 3600_000, retry: (n, e) => n < 1 && !isOffline(e) } } })
const Session = createContext<{ setSignedIn: (v: boolean) => void }>({ setSignedIn: () => {} })
export const useSession = () => useContext(Session)

export default function Layout() {
  const [fonts] = useFonts({ Plex_400: IBMPlexSansArabic_400Regular, Plex_500: IBMPlexSansArabic_500Medium, Plex_700: IBMPlexSansArabic_700Bold })
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const lang = useLang(), c = useColors(), isDark = useDark()
  useEffect(() => {
    setSignedOutHandler(() => { client.clear(); setSignedIn(false) })
    loadLang().then(restore).then(setSignedIn, () => setSignedIn(false))
    const s = AppState.addEventListener('change', a => focusManager.setFocused(a === 'active'))
    return () => s.remove()
  }, [])
  useEffect(() => {
    if (!signedIn) return
    const sync = () => flushOutbox().then(n => { if (n) client.invalidateQueries() }).catch(() => {})
    sync()
    const id = setInterval(() => { if (AppState.currentState === 'active') sync() }, 15_000)
    return () => clearInterval(id)
  }, [signedIn])
  const ready = fonts && signedIn !== null
  useEffect(() => { if (ready) SplashScreen.hideAsync() }, [ready])
  if (!ready) return null
  return <QueryClientProvider client={client}><Session.Provider value={{ setSignedIn }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <View key={lang} style={{ flex: 1, backgroundColor: c.bg, direction: lang === 'ar' ? 'rtl' : 'ltr' }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg, direction: lang === 'ar' ? 'rtl' : 'ltr' }, animation: 'fade_from_bottom' }}>
        <Stack.Protected guard={signedIn!}>
          <Stack.Screen name="(tabs)" /><Stack.Screen name="new" /><Stack.Screen name="task/[id]" /><Stack.Screen name="provider" /><Stack.Screen name="agent" /><Stack.Screen name="install" /><Stack.Screen name="security" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}><Stack.Screen name="login" /></Stack.Protected>
      </Stack>
      {signedIn ? <Lock /> : null}
    </View>
  </Session.Provider></QueryClientProvider>
}
