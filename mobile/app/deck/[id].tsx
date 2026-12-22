import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable } from 'react-native'
import { Button, Card, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi } from '../../lib/api'
import { t } from '../../lib/i18n'

type C = { id: string; front: string; back: string; due: boolean }
export default function Deck() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), q = useApi<{ title: string; cards: C[] }>(`/decks/${id}`), [line, setLine] = useState<C[] | null>(null), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [score, setScore] = useState({ knew: 0, not: 0 })
  const d = q.data, due = d?.cards.filter(x => x.due) ?? [], now = line?.[0]
  const say = async (known: boolean) => {
    if (busy || !now) return
    setBusy(true); setError('')
    // An unknown card goes to the end and comes again in this sitting.
    try { await api('POST', `/cards/${now.id}`, { known }); setScore(s => ({ knew: s.knew + Number(known), not: s.not + Number(!known) })); setOpen(false); setLine(l => (known ? l!.slice(1) : [...l!.slice(1), now])); if (line!.length === 1 && known) client.invalidateQueries() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const remove = () => {
    const go = async () => { try { await api('DELETE', `/decks/${id}`); router.back(); client.invalidateQueries() } catch (e) { setError((e as Error).message) } }
    if (Platform.OS === 'web') return void go()
    Alert.alert(t('حذف الكروت؟', 'Delete these cards?'), t('هيتمسحوا كلهم.', 'All of them will be erased.'), [{ text: t('إلغاء', 'Cancel'), style: 'cancel' }, { text: t('حذف', 'Delete'), style: 'destructive', onPress: go }])
  }
  if (!d) return <Screen back title={t('كروت المراجعة', 'Study cards')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  return <Screen back title={d.title} action={<Pressable accessibilityRole="button" accessibilityLabel={t('حذف الكروت', 'Delete cards')} hitSlop={12} onPress={remove}><Icon name="trash-outline" color={c.dim} /></Pressable>}
    footer={now ? open ? <Row><Button style={{ flex: 1 }} kind="bad" icon="refresh" disabled={busy} title={t('لسه', 'Not yet')} onPress={() => say(false)} /><Button style={{ flex: 1 }} icon="checkmark" disabled={busy} title={t('عرفتها', 'I knew it')} onPress={() => say(true)} /></Row> : <Button icon="eye" title={t('وريني الإجابة', 'Show the answer')} onPress={() => setOpen(true)} /> : null}>
    {error ? <Note bad text={error} /> : null}
    {now ? <><T size={13} dim style={{ textAlign: 'center' }}>{t(`فاضل ${line!.length}`, `${line!.length} left`)}</T>
      <Card label={open ? now.back : now.front} onPress={() => setOpen(o => !o)} style={{ minHeight: 260, justifyContent: 'center', gap: 20 }}><T size={22} w={700} style={{ textAlign: 'center', lineHeight: 36 }}>{now.front}</T>{open ? <T size={18} style={{ textAlign: 'center', lineHeight: 32 }}>{now.back}</T> : null}</Card></>
      : <>
        {line ? <Card><T size={24} w={700} style={{ textAlign: 'center' }}>{t('خلصت!', 'Done!')}</T><T dim style={{ textAlign: 'center' }}>{t(`عرفت ${score.knew}، وعدت ${score.not} علشان تثبت.`, `You knew ${score.knew} and repeated ${score.not}.`)}</T></Card> : null}
        {!line && due.length ? <Button icon="play" title={t(`راجع ${due.length} كارت`, `Review ${due.length} cards`)} onPress={() => setLine(due)} /> : !line ? <T dim>{t('مفيش كروت معادها دلوقتي.', 'No cards are due now.')}</T> : null}
        {d.cards.map(x => <Card key={x.id}><T w={700}>{x.front}</T><T dim>{x.back}</T></Card>)}</>}
  </Screen>
}
