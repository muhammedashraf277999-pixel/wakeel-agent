import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { pickAndUpload } from '../lib/transfer'

/** Study cards: the ones made so far, and new ones from a topic, a link or a file. */
export default function Cards() {
  const { from } = useLocalSearchParams<{ from?: string }>(), c = useColors(), client = useQueryClient(), q = useApi<{ id: string; title: string; cards: number; due: number }[]>('/decks', 10_000), [ids] = useState(() => ({ chat: uuidv7(), message: uuidv7() })), [text, setText] = useState(from ?? ''), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const make = () => act('make', async () => {
    const s = text.trim()
    await api('POST', `/chats/${ids.chat}`, { id: ids.message, title: t(`كروت: ${s}`, `Cards: ${s}`).slice(0, 200), text: t(`اعمل لي كروت مراجعة من: ${s}\n\nافتح المصدر الأول: الرابط بـ read_page، والفيديو بـ watch_video، والملف بـ read_file. ولو موضوع بس، ابحث عنه. وبعدين احفظ الكروت بـ make_cards.`, `Make me study cards from: ${s}\n\nOpen the source first: a link with read_page, a video with watch_video, a file with read_file. If it is only a topic, search for it. Then save the cards with make_cards.`) })
    client.invalidateQueries(); router.push(`/chat/${ids.chat}`)
  })
  return <Screen back title={t('كروت المراجعة', 'Study cards')} onRefresh={() => q.refetch()}>
    <Field multiline label={t('كروت من إيه؟', 'Cards from what?')} hint={t('موضوع، أو رابط مقال أو فيديو، أو ملف ترفقه. الفيديو محتاج مفتاح Gemini المجاني.', 'A topic, an article or video link, or a file you attach. Videos need the free Gemini key.')} value={text} onChangeText={setText} maxLength={2000} />
    <Row><Button style={{ flex: 1 }} kind="soft" icon="attach" busy={busy === 'file'} disabled={!!busy} title={t('ملف', 'File')} onPress={() => act('file', async () => { const n = await pickAndUpload(); if (n) setText(s => `${s}${s ? '\n' : ''}${t('الملف', 'File')}: ${n}`) })} />
      <Button style={{ flex: 2 }} icon="albums" busy={busy === 'make'} disabled={!!busy || text.trim().length < 2} title={t('اعمل الكروت', 'Make the cards')} onPress={make} /></Row>
    {error ? <Note bad text={error} /> : null}
    {q.isLoading ? <Skeleton /> : q.data?.length ? q.data.map(d => <Card key={d.id} label={d.title} onPress={() => router.push(`/deck/${d.id}`)}><Row><Icon name="albums" color={c.accent} /><T w={500} style={{ flex: 1 }}>{d.title}</T><T size={13} color={d.due ? c.accent : c.dim} w={d.due ? 700 : 400}>{d.due ? t(`${d.due} للمراجعة`, `${d.due} due`) : t(`${d.cards} كارت`, `${d.cards} cards`)}</T></Row></Card>)
      : <Empty icon="albums-outline" title={t('لسه مفيش كروت', 'No cards yet')} text={t('كل كارت بيرجعلك قبل ما تنساه: بعد يوم، وبعدين 3، وأسبوع، وأكتر.', 'Each card comes back before you forget it: after a day, then 3, a week, and longer.')} />}
  </Screen>
}
