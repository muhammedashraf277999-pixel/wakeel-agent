import { router } from 'expo-router'
import { useState } from 'react'
import { Empty, Field, More, Screen, T, Tile, Tiles } from '../../components/ui'
import { hits } from '../../engine/find'
import { t } from '../../lib/i18n'
import { tools } from '../../lib/tools'

export default function Tools() {
  const [q, setQ] = useState(''), groups = tools().map(g => ({ ...g, list: g.list.filter(([, label, , more]) => hits(q, `${g.title} ${label} ${more}`)) })).filter(g => g.list.length)
  const tiles = (g: (typeof groups)[number]) => <Tiles key={g.title} title={g.setup && !q ? undefined : g.title}>{g.list.map(([icon, label, to]) => <Tile key={to} icon={icon} label={label} onPress={() => (to === '/events' ? router.navigate(to) : router.push(to))} />)}</Tiles>
  return <Screen title={t('كل الأدوات', 'All tools')}>
    <Field label={t('دوّر على أداة', 'Find a tool')} placeholder={t('فاتورة، كورس، PDF...', 'invoice, course, PDF...')} value={q} onChangeText={setQ} maxLength={60} autoCorrect={false} />
    {groups.map(g => (g.setup && !q ? <More key={g.title} title={g.title}>{tiles(g)}</More> : tiles(g)))}
    {groups.length ? null : <Empty icon="search-outline" title={t('مفيش أداة بالاسم ده', 'No tool by that name')} text={t('جرّب كلمة تانية، أو اطلبها في الشات زي ما هي.', 'Try another word, or just ask for it in the chat.')} />}
    {q ? null : <T size={13} dim style={{ textAlign: 'center' }}>{t('أي حاجة من دي تقدر تطلبها بالكلام في الشات برضه.', 'You can also ask for any of these in the chat.')}</T>}
  </Screen>
}
