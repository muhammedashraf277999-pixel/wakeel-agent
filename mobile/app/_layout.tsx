import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular'
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium'
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { router, Stack, type ErrorBoundaryProps } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { createContext, useContext, useEffect, useState } from 'react'
import { AppState, Platform, View } from 'react-native'
import { Lock } from '../components/lock'
import { StartTrouble } from '../components/trouble-start'
import { useColors, useDark } from '../components/ui'
import { restore, setSignedOutHandler } from '../lib/api'
import { loadLang, useLang } from '../lib/i18n'
import { onShared } from '../lib/incoming'
import { clearShared } from '../lib/transfer'

SplashScreen.preventAutoHideAsync()
// In a window: a thin scroll bar, and a ring for people who move with the keyboard.
if (Platform.OS === 'web') { const s = document.createElement('style'); s.textContent = '*{scrollbar-width:thin;scrollbar-color:rgba(120,140,130,.4) transparent}input:focus,textarea:focus{outline:none!important}[role=button]:focus-visible,[role=radio]:focus-visible,[role=link]:focus-visible{outline:2px solid #12946C;outline-offset:2px}'; document.head.append(s) }
const client = new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' }, queries: { staleTime: 5_000, gcTime: 3600_000, retry: false, networkMode: 'always' } } })
const Session = createContext<{ setSignedIn: (v: boolean) => void }>({ setSignedIn: () => {} })
/** Waits for the screens to be ready, so something shared while signed out opens right after signing in. */
function Shared() { useEffect(() => onShared(() => router.push('/incoming')), []); return null }
export const useSession = () => useContext(Session)

/** A screen that breaks must not close the app each time it opens. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <StartTrouble text={error.message.slice(0, 300)} onRetry={() => { try { router.replace('/') } catch {} retry() }} />
}

export default function Layout() {
  const [fonts, noFonts] = useFonts({ Plex_400: IBMPlexSansArabic_400Regular, Plex_500: IBMPlexSansArabic_500Medium, Plex_700: IBMPlexSansArabic_700Bold })
  const [signedIn, setSignedIn] = useState<boolean | null>(null), [slow, setSlow] = useState(false)
  const lang = useLang(), c = useColors(), isDark = useDark()
  useEffect(() => {
    clearShared()
    setSignedOutHandler(() => { client.clear(); setSignedIn(false) })
    loadLang().catch(() => {}).then(restore).then(setSignedIn, () => setSignedIn(false))
    const s = AppState.addEventListener('change', a => focusManager.setFocused(a === 'active'))
    return () => s.remove()
  }, [])
  const ready = (fonts || noFonts) && signedIn !== null
  useEffect(() => { if (ready) SplashScreen.hideAsync() }, [ready])
  useEffect(() => { if (ready) return; const w = setTimeout(() => setSlow(true), 20_000); return () => clearTimeout(w) }, [ready])
  if (!ready) return slow ? <StartTrouble /> : null
  return <QueryClientProvider client={client}><Session.Provider value={{ setSignedIn }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <View key={lang} style={{ flex: 1, backgroundColor: c.bg, direction: lang === 'ar' ? 'rtl' : 'ltr' }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg, direction: lang === 'ar' ? 'rtl' : 'ltr' }, animation: 'fade_from_bottom' }}>
        <Stack.Protected guard={signedIn!}>
          <Stack.Screen name="(tabs)" /><Stack.Screen name="chats" /><Stack.Screen name="look" /><Stack.Screen name="evening" /><Stack.Screen name="day" /><Stack.Screen name="focus" /><Stack.Screen name="prices" /><Stack.Screen name="renewals" /><Stack.Screen name="meds" /><Stack.Screen name="barcode" /><Stack.Screen name="food" /><Stack.Screen name="dues" /><Stack.Screen name="goals" /><Stack.Screen name="homebills" /><Stack.Screen name="upkeep" /><Stack.Screen name="occasions" /><Stack.Screen name="zakat" /><Stack.Screen name="scam" /><Stack.Screen name="style" /><Stack.Screen name="diary" /><Stack.Screen name="goods" /><Stack.Screen name="family" /><Stack.Screen name="shortcuts" /><Stack.Screen name="expert/[id]" /><Stack.Screen name="wird" /><Stack.Screen name="health" /><Stack.Screen name="fit" /><Stack.Screen name="book/[id]" /><Stack.Screen name="howto" /><Stack.Screen name="ways" /><Stack.Screen name="lists" /><Stack.Screen name="edit/[id]" /><Stack.Screen name="brand" /><Stack.Screen name="scan" /><Stack.Screen name="scanner" /><Stack.Screen name="ear" /><Stack.Screen name="services" /><Stack.Screen name="notion" /><Stack.Screen name="translate" /><Stack.Screen name="bills" /><Stack.Screen name="posts" /><Stack.Screen name="weekly" /><Stack.Screen name="ready" /><Stack.Screen name="spaces" /><Stack.Screen name="space/[id]" /><Stack.Screen name="backup" /><Stack.Screen name="new" /><Stack.Screen name="task/[id]" /><Stack.Screen name="studio" /><Stack.Screen name="film/[id]" /><Stack.Screen name="projects" /><Stack.Screen name="project/[id]" /><Stack.Screen name="meeting" /><Stack.Screen name="review" /><Stack.Screen name="analyst" /><Stack.Screen name="provider" /><Stack.Screen name="agent" /><Stack.Screen name="install" /><Stack.Screen name="security" /><Stack.Screen name="saved" /><Stack.Screen name="memory" /><Stack.Screen name="research" /><Stack.Screen name="talk" /><Stack.Screen name="quality" /><Stack.Screen name="manner" /><Stack.Screen name="section/[id]" /><Stack.Screen name="flow" /><Stack.Screen name="job" /><Stack.Screen name="content" /><Stack.Screen name="local" /><Stack.Screen name="apps" /><Stack.Screen name="expenses" /><Stack.Screen name="google" /><Stack.Screen name="folder" /><Stack.Screen name="progress" /><Stack.Screen name="cards" /><Stack.Screen name="deck/[id]" /><Stack.Screen name="library" /><Stack.Screen name="tutor" /><Stack.Screen name="incoming" /><Stack.Screen name="sync" /><Stack.Screen name="chat/[id]" /><Stack.Screen name="learn" /><Stack.Screen name="course/[id]" /><Stack.Screen name="quiz/[id]" /><Stack.Screen name="news" /><Stack.Screen name="agents" /><Stack.Screen name="images" /><Stack.Screen name="offline" /><Stack.Screen name="pdf" /><Stack.Screen name="table" /><Stack.Screen name="templates" /><Stack.Screen name="make" /><Stack.Screen name="gadgets" /><Stack.Screen name="files" /><Stack.Screen name="store" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}><Stack.Screen name="login" /></Stack.Protected>
      </Stack>
      {signedIn ? <><Shared /><Lock /></> : null}
    </View>
  </Session.Provider></QueryClientProvider>
}
