import { Redirect, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Linking } from 'react-native'
import { useAct } from '../../components/care'
import { ReadIt } from '../../components/readit'
import { Rich } from '../../components/rich'
import { Act, Acts, Card, Chips, Empty, Field, More, Note, Press, Row, Screen, T, useColors } from '../../components/ui'
import { flat } from '../../engine/find'
import { GUIDES, partsOf } from '../../engine/guides'
import { BOOKS } from '../../engine/lifts'
import { startChat } from '../../lib/ask'
import { t } from '../../lib/i18n'

/** One book of the plan told in full, in our own words. What its public sources say of it and what we add are marked apart. */
export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), b = BOOKS[Number(id)], g = b && GUIDES[b.name], c = useColors(), { busy, error, act } = useAct(), [view, setView] = useState<'all' | 'book' | 'own'>('all'), [find, setFind] = useState('')
  const parts = useMemo(() => (g ? partsOf(g.text) : []), [g])
  if (!g) return <Redirect href="/fit" />
  const w = flat(find), list = parts.filter(p => (view === 'all' || p.own === (view === 'own')) && (!w || flat(`${p.title} ${p.lines.join(' ')}`).includes(w))), minutes = Math.round(g.text.split(/\s+/).length / 150)
  return <Screen back copy title={b.name}>
    {error ? <Note bad text={error} /> : null}
    <Card style={{ gap: 8 }}><T w={700} size={19}>{b.name}</T><T size={13} dim>{b.by}</T><T size={14} dim>{t(`${parts.length} جزء، قراية حوالي ${minutes} دقايق. الملخص بكلامنا من مصادر عامة عن الكتاب، مش نص الكتاب. الأجزاء اللي عليها "من وكيلي" شرح وتطبيق مننا.`, `${parts.length} parts, about ${minutes} minutes, in Arabic. In our own words from public sources on the book, not its text. Parts marked "From Wakeel" are ours.`)}</T>
      <Acts><Act icon="chatbubbles" title={t('اسألني عنه', 'Ask about it')} busy={busy === 'ask'} disabled={!!busy} onPress={() => act('ask', () => startChat(t(`عايز أطبق أفكار كتاب "${b.name}" على حالتي. اسألني الأول عن هدفي ووقتي.`, `I want to use the ideas of "${b.name}". Ask me first about my goal and time.`), b.name, { brief: `The user is reading this summary of the book. Answer from it, and say so when something is not in it:\n${g.text}`.slice(0, 3000) }))} /><ReadIt book={b} />{b.url ? <Act icon="open" title={t('عن الكتاب', 'About it')} onPress={() => void Linking.openURL(b.url!)} /> : null}</Acts><T size={12} dim>{b.read[2]}</T></Card>
    <Field label={t('دوّر في الملخص', 'Search the summary')} placeholder={t('راحة، بروتين، إصابة', 'Rest, protein, injury')} value={find} onChangeText={setFind} maxLength={80} />
    <Chips value={view} onChange={setView} items={[{ v: 'all', label: t('الكل', 'All') }, { v: 'book', label: t('أفكار الكتاب', 'The book’s ideas') }, { v: 'own', label: t('من وكيلي', 'From Wakeel') }]} />
    <More title={t('المحتويات', 'Contents')}><Card style={{ gap: 0 }}>{parts.map((p, i) => <Press key={p.title} accessibilityRole="button" accessibilityLabel={p.title} onPress={() => { setView('all'); setFind(p.title) }} style={{ minHeight: 44, justifyContent: 'center' }}><T size={14}>{`${i + 1}. ${p.title}`}</T></Press>)}</Card></More>
    {find ? <Acts><Act icon="list" title={t('ارجع للملخص كله', 'Back to all of it')} onPress={() => setFind('')} /></Acts> : null}
    {list.map(p => <Card key={p.title} style={{ gap: 8 }}><Row style={{ alignItems: 'flex-start' }}><T w={700} size={18} style={{ flex: 1 }}>{p.title}</T>{p.own ? <T size={12} w={500} color={c.accent}>{t('من وكيلي', 'From Wakeel')}</T> : null}</Row><Rich text={p.lines.join('\n')} /></Card>)}
    {list.length ? null : <Empty icon="search" title={t('مفيش حاجة بالكلمة دي', 'Nothing found')} text={t('جرّب كلمة تانية.', 'Try another word.')} />}
    <More title={t('المصادر', 'Sources')}><Card style={{ gap: 0 }}>{g.src.map(([name, url]) => <Press key={url} accessibilityRole="link" accessibilityLabel={name} onPress={() => void Linking.openURL(url)} style={{ minHeight: 48, justifyContent: 'center' }}><T size={14} color={c.accent}>{name}</T></Press>)}</Card></More>
    <T size={12} dim>{t('معلومات عامة، مش بديل عن دكتورك لو عندك مرض أو إصابة.', 'General information, not a replacement for your doctor.')}</T>
  </Screen>
}
