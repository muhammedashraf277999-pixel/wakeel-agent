import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { TextInput, useWindowDimensions, View } from 'react-native'
import { quick } from '../../components/edit'
import { Rich } from '../../components/rich'
import { Act, Acts, Button, Card, Chips, Field, Note, Row, Screen, Skeleton, T, useColors } from '../../components/ui'
import { api, useApi, uuidv7 } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'

/** The whole result as a page to write in. A change can be asked for the marked words or for all of it, and every save keeps the text before it. */
export default function Editor() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), client = useQueryClient(), two = useWindowDimensions().width >= 900, ar = getLang() === 'ar'
  const q = useApi<{ title: string; runs: { result: string | null }[] }>(`/tasks/${id}`), was = q.data?.runs[0]?.result ?? null
  const [text, setText] = useState<string | null>(null), [mark, setMark] = useState({ start: 0, end: 0 }), [wish, setWish] = useState(''), [view, setView] = useState<'write' | 'read'>('write'), [busy, setBusy] = useState(''), [error, setError] = useState(''), [saved, setSaved] = useState(false)
  useEffect(() => { if (text === null && was !== null) setText(was) }, [was, text])
  if (text === null || was === null) return <Screen back title={t('المحرر', 'Editor')}>{q.error || q.data ? <Note bad text={q.error?.message ?? t('مفيش نتيجة تتعدل', 'Nothing to edit yet')} /> : <Skeleton rows={2} />}</Screen>
  const some = mark.end > mark.start && text.slice(mark.start, mark.end).trim() ? mark : null
  const part = async (from: number, old: string, body: { text: string } | { wish: string }) => { const r = await api<{ text: string }>('POST', `/tasks/${id}/part`, { id: uuidv7(), from, old, ...body }); setText(r.text); setMark({ start: 0, end: 0 }); await client.invalidateQueries(); return r.text }
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); setSaved(false); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = () => act('save', async () => { if (text.trim() !== was) await part(0, was, { text }); setSaved(true) })
  // What was typed is saved first, so the change is asked for the text on the screen.
  const ask = (w: string) => act('wish', async () => { const typed = text !== was, now = typed ? await part(0, was, { text }) : was, at = some && now === text ? some : null; await part(at ? at.start : 0, at ? now.slice(at.start, at.end) : now, { wish: w }); setWish('') })
  const page = <Card style={{ padding: 18, flex: two ? 1 : undefined }}><Rich text={text} /></Card>
  return <Screen back wide title={q.data!.title} footer={<View style={{ gap: 8 }}>{error ? <Note bad text={error} /> : null}<Row><Button style={{ flex: 1 }} icon={saved && text === was ? 'checkmark' : 'save-outline'} busy={busy === 'save'} disabled={!!busy || text.trim() === was || !text.trim()} title={saved && text === was ? t('اتحفظ', 'Saved') : t('احفظ التعديل', 'Save changes')} onPress={save} /><Button kind="soft" title={t('رجوع', 'Back')} disabled={!!busy} onPress={() => router.back()} /></Row></View>}>
    {two ? null : <Chips value={view} onChange={setView} items={[{ v: 'write', label: t('كتابة', 'Write') }, { v: 'read', label: t('معاينة', 'Preview') }]} />}
    <View style={two ? { flexDirection: 'row', gap: 16, alignItems: 'flex-start' } : { gap: 12 }}>
      {two || view === 'write' ? <View style={{ flex: two ? 1 : undefined, gap: 12 }}>
        <TextInput accessibilityLabel={t('نص النتيجة', 'Result text')} multiline scrollEnabled={false} editable={!busy} value={text} onChangeText={v => { setText(v); setSaved(false) }} onSelectionChange={e => setMark(e.nativeEvent.selection)} maxLength={60_000}
          style={{ minHeight: 360, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.text, fontFamily: 'Plex_400', fontSize: 16, lineHeight: 27, textAlignVertical: 'top', textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', ...{ fieldSizing: 'content' } as object }} />
        <T size={13} dim>{some ? t(`التعديل هيبقى على اللي حددته (${some.end - some.start} حرف)`, `The change is for what you marked (${some.end - some.start} letters)`) : t('حدد كلام علشان تعدله لوحده، أو اطلب تعديل على النص كله.', 'Mark words to change only them, or ask for a change to all of it.')}</T>
        <Acts>{quick().map(([label, w]) => <Act key={label} icon="sparkles-outline" title={label} disabled={!!busy} onPress={() => ask(w)} />)}</Acts>
        <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field label={t('اطلب تعديل', 'Ask for a change')} placeholder={t('خليه موجه لصاحب مطعم', 'Aim it at a restaurant owner')} value={wish} onChangeText={setWish} maxLength={1000} /></View><Button icon="sparkles" busy={busy === 'wish'} disabled={!!busy || wish.trim().length < 2} title={t('عدّل', 'Change')} onPress={() => ask(wish.trim())} /></Row>
      </View> : null}
      {two || view === 'read' ? page : null}
    </View>
  </Screen>
}
