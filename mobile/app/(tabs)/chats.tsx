import { router } from 'expo-router'
import { useWindowDimensions, View } from 'react-native'
import { Button, Card, Empty, Icon, Note, Rise, Row, Screen, Skeleton, T, useColors, type IconName } from '../../components/ui'
import { useApi, uuidv7 } from '../../lib/api'
import { t, when } from '../../lib/i18n'

const does = (): [IconName, string, '/learn' | '/news' | '/research' | '/flow' | '/job' | '/content' | '/offline' | '/templates'][] => [['school', t('اتعلم حاجة جديدة', 'Learn something new'), '/learn'], ['newspaper', t('أخبار كل يوم', 'Daily news'), '/news'], ['telescope', t('بحث عميق', 'Deep research'), '/research'], ['git-network', t('مهام متسلسلة', 'Task chain'), '/flow'], ['briefcase', t('وكيل الشغل', 'Job agent'), '/job'], ['megaphone', t('وكيل المحتوى', 'Content agent'), '/content'], ['cloud-offline', t('من غير إنترنت', 'Without internet'), '/offline'], ['documents', t('قوالب ملفات', 'File templates'), '/templates']]
export default function Chats() {
  const wide = useWindowDimensions().width >= 600, c = useColors(), q = useApi<{ id: string; title: string; updated_at: number; last: string | null; live: number }[]>('/chats', d => (d?.some(x => x.live) ? 3000 : 20_000)), list = q.data ?? []
  return <Screen title={t('الشات', 'Chat')} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading && !list.some(x => x.live)}>
    <Button icon="create-outline" title={t('محادثة جديدة', 'New chat')} onPress={() => router.push(`/chat/${uuidv7()}`)} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{does().map(([icon, label, to]) => <View key={to} style={{ flexGrow: 1, flexBasis: wide ? '30%' : '45%' }}><Card label={label} onPress={() => router.push(to)} style={{ paddingVertical: 14, paddingHorizontal: 12 }}><Row style={{ gap: 8 }}><Icon name={icon} color={c.accent} /><T w={500} size={14} lines={1} style={{ flex: 1 }}>{label}</T></Row></Card></View>)}</View>
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} /> : list.length ? list.map((x, i) => <Rise key={x.id} i={i}><Card label={x.title} onPress={() => router.push(`/chat/${x.id}`)}>
      <Row><T w={500} lines={1} style={{ flex: 1 }}>{x.title}</T>{x.live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent2 }} /> : null}<T size={12} dim>{when(x.updated_at)}</T></Row>
      {x.last && x.last !== x.title ? <T size={13} dim lines={1}>{x.last}</T> : null}</Card></Rise>)
      : <Empty icon="chatbubbles-outline" title={t('ابدأ أول محادثة', 'Start your first chat')} text={t('اسأل، ناقش، واطلب شغل. فاكر كلامكم، وبيبحث ويعمل ملفات وانت بتكلمه.', 'Ask, discuss and hand over work. It remembers what you said, and can search and make files as you talk.')} />}
  </Screen>
}
