import { router } from 'expo-router'
import { View } from 'react-native'
import { Button, Card, Empty, Note, Rise, Row, Screen, Skeleton, T, Tile, Tiles, useColors } from '../../components/ui'
import { useApi, uuidv7 } from '../../lib/api'
import { t, when } from '../../lib/i18n'

export default function Chats() {
  const c = useColors(), q = useApi<{ id: string; title: string; updated_at: number; last: string | null; live: number }[]>('/chats', d => (d?.some(x => x.live) ? 3000 : 20_000)), list = q.data ?? []
  return <Screen title={t('الشات', 'Chat')} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading && !list.some(x => x.live)}>
    <Row><Button style={{ flex: 1 }} icon="create-outline" title={t('محادثة جديدة', 'New chat')} onPress={() => router.push(`/chat/${uuidv7()}`)} /><Button style={{ flex: 1 }} kind="soft" icon="mic" title={t('كلّمه بصوتك', 'Talk to it')} onPress={() => router.push('/talk')} /></Row>
    <Tiles><Tile icon="school" label={t('اتعلم حاجة جديدة', 'Learn something new')} onPress={() => router.push('/learn')} /><Tile icon="newspaper" label={t('المتابعة اليومية', 'Daily follow-up')} onPress={() => router.push('/news')} /><Tile icon="telescope" label={t('ابحث في النت', 'Search the web')} onPress={() => router.push('/research')} /><Tile icon="apps" label={t('كل الأدوات', 'All tools')} onPress={() => router.navigate('/tools')} /></Tiles>
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} /> : list.length ? list.map((x, i) => <Rise key={x.id} i={i}><Card label={x.title} onPress={() => router.push(`/chat/${x.id}`)}>
      <Row><T w={500} lines={1} style={{ flex: 1 }}>{x.title}</T>{x.live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent2 }} /> : null}<T size={12} dim>{when(x.updated_at)}</T></Row>
      {x.last && x.last !== x.title ? <T size={13} dim lines={1}>{x.last}</T> : null}</Card></Rise>)
      : <Empty icon="chatbubbles-outline" title={t('ابدأ أول محادثة', 'Start your first chat')} text={t('اسأل، ناقش، واطلب شغل. فاكر كلامكم، وبيبحث ويعمل ملفات وانت بتكلمه.', 'Ask, discuss and hand over work. It remembers what you said, and can search and make files as you talk.')} />}
  </Screen>
}
