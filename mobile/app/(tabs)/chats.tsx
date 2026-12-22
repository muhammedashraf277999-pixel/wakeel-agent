import { router } from 'expo-router'
import { View } from 'react-native'
import { Button, Card, Empty, Icon, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { useApi, uuidv7 } from '../../lib/api'
import { t, when } from '../../lib/i18n'

export default function Chats() {
  const c = useColors(), q = useApi<{ id: string; title: string; updated_at: number; last: string | null; live: number }[]>('/chats', d => (d?.some(x => x.live) ? 3000 : 20_000)), list = q.data ?? []
  return <Screen title={t('الشات', 'Chat')} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isLoading && !list.some(x => x.live)}>
    <Button icon="create-outline" title={t('محادثة جديدة', 'New chat')} onPress={() => router.push(`/chat/${uuidv7()}`)} />
    <Card label={t('اتعلم حاجة جديدة', 'Learn something new')} onPress={() => router.push('/learn')}><Row><View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="school" color={c.accent} /></View>
      <View style={{ flex: 1 }}><T w={700}>{t('اتعلم حاجة جديدة', 'Learn something new')}</T><T size={13} dim>{t('أستاذ يشرحلك درس درس، ويلخص الفيديوهات، ويختبرك.', 'A teacher who explains lesson by lesson, summarizes videos and tests you.')}</T></View></Row></Card>
    <Card label={t('أخبار كل يوم', 'Daily news')} onPress={() => router.push('/news')}><Row><View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="newspaper" color={c.accent} /></View>
      <View style={{ flex: 1 }}><T w={700}>{t('أخبار كل يوم', 'Daily news')}</T><T size={13} dim>{t('كل أخبار موضوعك من النت كله، متلخصة بكل بياناتها وفي معادك.', 'All the news on your topic from the whole web, summed up in full at your time.')}</T></View></Row></Card>
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} /> : list.length ? list.map((x, i) => <Rise key={x.id} i={i}><Card label={x.title} onPress={() => router.push(`/chat/${x.id}`)}>
      <Row><T w={500} lines={1} style={{ flex: 1 }}>{x.title}</T>{x.live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent2 }} /> : null}<T size={12} dim>{when(x.updated_at)}</T></Row>
      {x.last && x.last !== x.title ? <T size={13} dim lines={1}>{x.last}</T> : null}</Card></Rise>)
      : <Empty icon="chatbubbles-outline" title={t('ابدأ أول محادثة', 'Start your first chat')} text={t('اسأل، ناقش، واطلب شغل. فاكر كلامكم، وبيبحث ويعمل ملفات وانت بتكلمه.', 'Ask, discuss and hand over work. It remembers what you said, and can search and make files as you talk.')} />}
  </Screen>
}
