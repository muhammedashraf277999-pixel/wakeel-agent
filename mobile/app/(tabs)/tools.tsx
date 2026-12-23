import { router } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { Card, Empty, Field, Icon, More, Rise, Row, Screen, T, Tile, Tiles, useColors } from '../../components/ui'
import { hits } from '../../engine/find'
import { t } from '../../lib/i18n'
import { sections, setup, tools, type Tool } from '../../lib/tools'

const tiles = (list: Tool[], title?: string) => <Tiles key={title} title={title}>{list.map(([icon, label, to]) => <Tile key={to} icon={icon} label={label} onPress={() => (to === '/events' ? router.navigate(to) : router.push(to))} />)}</Tiles>
export default function Sections() {
  const c = useColors(), two = useWindowDimensions().width >= 720, [q, setQ] = useState(''), look = (loose: boolean) => tools().map(g => ({ ...g, list: g.list.filter(([, label, , more]) => hits(q, `${g.title} ${label} ${more}`, loose)) })).filter(g => g.list.length), exact = q.trim() ? look(false) : [], found = q.trim() && !exact.length ? look(true) : exact
  return <Screen title={t('الأقسام', 'Sections')}>
    <Field label={t('دوّر على أداة', 'Find a tool')} placeholder={t('فاتورة، كورس، PDF...', 'invoice, course, PDF...')} value={q} onChangeText={setQ} maxLength={60} autoCorrect={false} />
    {q.trim() ? found.length ? found.map(g => tiles(g.list, g.title)) : <Empty icon="search-outline" title={t('مفيش أداة بالاسم ده', 'No tool by that name')} text={t('جرّب كلمة تانية، أو اطلبها في الشات زي ما هي.', 'Try another word, or just ask for it in the chat.')} />
      : <><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{sections().map((s, i) => <View key={s.id} style={{ flexGrow: 1, flexBasis: two ? '45%' : '100%' }}><Rise i={i}><Card label={s.title} onPress={() => router.push(`/section/${s.id}`)}>
        <Row style={{ gap: 14 }}><View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon} size={24} color={c.accent} /></View><View style={{ flex: 1 }}><T w={700} size={17}>{s.title}</T><T size={13} dim lines={2}>{s.about}</T></View></Row></Card></Rise></View>)}</View>
      <More title={t('ظبط الوكيل', 'Set up the agent')}>{tiles(setup())}</More></>}
  </Screen>
}
