import { router } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { Card, Empty, Field, Glyph, More, Rise, Row, Screen, T, Tile, Tiles } from '../../components/ui'
import { hits } from '../../engine/find'
import { t } from '../../lib/i18n'
import { opened, useRecent } from '../../lib/recent'
import { sections, setup, tools, type Tool } from '../../lib/tools'

/** Shown in the closed part of the settings; the search here still finds them. */
const advanced = ['/provider', '/manner?usage=1', '/quality', '/images', '/sync', '/backup']
const tiles = (list: Tool[], title?: string) => <Tiles key={title} title={title}>{list.map(([icon, label, to]) => <Tile key={to} icon={icon} label={label} onPress={() => { opened(to); if (to === '/events') router.navigate(to); else router.push(to) }} />)}</Tiles>
export default function Sections() {
  const two = useWindowDimensions().width >= 720, [q, setQ] = useState(''), recent = useRecent(), last = recent.map(to => tools().flatMap(g => g.list).find(x => x[2] === to)).filter((x): x is Tool => !!x), look = (loose: boolean) => tools().map(g => ({ ...g, list: g.list.filter(([, label, , more]) => hits(q, `${g.title} ${label} ${more}`, loose)) })).filter(g => g.list.length), exact = q.trim() ? look(false) : [], found = q.trim() && !exact.length ? look(true) : exact
  return <Screen title={t('الأقسام', 'Sections')}>
    <Field label={t('دوّر على أداة', 'Find a tool')} placeholder={t('فاتورة، كورس، PDF...', 'invoice, course, PDF...')} value={q} onChangeText={setQ} maxLength={60} autoCorrect={false} />
    {q.trim() ? found.length ? found.map(g => tiles(g.list, g.title)) : <Empty icon="search-outline" title={t('مفيش أداة بالاسم ده', 'No tool by that name')} text={t('جرّب كلمة تانية، أو اطلبها في الشات زي ما هي.', 'Try another word, or just ask for it in the chat.')} />
      : <>{last.length ? tiles(last, t('آخر حاجات فتحتها', 'Opened lately')) : null}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{sections().map((s, i) => <View key={s.id} style={{ flexGrow: 1, flexBasis: two ? '45%' : '100%' }}><Rise i={i}><Card label={s.title} onPress={() => router.push(`/section/${s.id}`)}>
        <Row style={{ gap: 14 }}><Glyph icon={s.icon} size={48} /><View style={{ flex: 1 }}><T w={700} size={17}>{s.title}</T><T size={13} dim lines={2}>{s.about}</T></View></Row></Card></Rise></View>)}</View>
      <More title={t('ظبط الوكيل', 'Set up the agent')}>{tiles(setup().filter(([, , to]) => !advanced.includes(String(to))))}</More></>}
  </Screen>
}
