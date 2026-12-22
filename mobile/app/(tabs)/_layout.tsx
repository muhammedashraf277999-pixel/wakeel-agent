import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, useColors, type IconName } from '../../components/ui'
import { t } from '../../lib/i18n'

export default function TabsLayout() {
  const c = useColors(), { bottom } = useSafeAreaInsets()
  const tab = (title: string, icon: IconName) => ({ title, tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} size={23} color={color as string} /> })
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontFamily: 'Plex_500', fontSize: 12, lineHeight: 20 }, tabBarStyle: { backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderTopWidth: 1, borderRadius: 26, height: 68, marginHorizontal: 14, marginBottom: bottom + 10, marginTop: 4, paddingTop: 7, paddingBottom: 6, boxShadow: '0 10px 30px rgba(3, 30, 20, 0.14)' }, sceneStyle: { backgroundColor: c.bg } }}>
    <Tabs.Screen name="index" options={tab(t('المهام', 'Tasks'), 'checkmark-done')} />
    <Tabs.Screen name="events" options={tab(t('المواعيد', 'Calendar'), 'calendar')} />
    <Tabs.Screen name="tools" options={tab(t('الأدوات', 'Tools'), 'extension-puzzle')} />
    <Tabs.Screen name="files" options={tab(t('الملفات', 'Files'), 'folder')} />
    <Tabs.Screen name="settings" options={tab(t('الإعدادات', 'Settings'), 'settings')} />
  </Tabs>
}
