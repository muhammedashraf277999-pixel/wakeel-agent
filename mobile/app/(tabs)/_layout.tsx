import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, useColors, type IconName } from '../../components/ui'
import { t } from '../../lib/i18n'

export default function TabsLayout() {
  const c = useColors(), { bottom } = useSafeAreaInsets()
  const tab = (title: string, icon: IconName) => ({ title, tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} size={23} color={color as string} /> })
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontFamily: 'Plex_500', fontSize: 12, lineHeight: 20 }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 64 + bottom, paddingTop: 6 }, sceneStyle: { backgroundColor: c.bg } }}>
    <Tabs.Screen name="index" options={tab(t('المهام', 'Tasks'), 'checkmark-done')} />
    <Tabs.Screen name="tools" options={tab(t('الأدوات', 'Tools'), 'extension-puzzle')} />
    <Tabs.Screen name="files" options={tab(t('الملفات', 'Files'), 'folder')} />
    <Tabs.Screen name="settings" options={tab(t('الإعدادات', 'Settings'), 'settings')} />
  </Tabs>
}
