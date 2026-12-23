import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { Button, Card, Field, Icon, Note, Row, T, useColors } from './ui'

const reasons = () => [t('ناقصة', 'Something is missing'), t('فيها معلومة غلط', 'Has a wrong fact'), t('مش اللي طلبته', 'Not what I asked'), t('طويلة', 'Too long'), t('قصيرة', 'Too short'), t('الأسلوب مش عاجبني', 'I do not like the style'), t('المصادر ضعيفة', 'Weak sources')]
/** "This is not right": what was wrong is kept for next time, and the work is done again with it. */
export function Wrong({ task, digest, onDone }: { task: string; digest?: boolean; onDone: () => unknown }) {
  const c = useColors(), [open, setOpen] = useState(false), [pick, setPick] = useState<string[]>([]), [more, setMore] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false), [ids, setIds] = useState(() => ({ id: uuidv7(), memory: uuidv7() }))
  const why = [...pick, more.trim()].filter(Boolean).join(t('، ', ', '))
  const send = async () => {
    setBusy(true); setError('')
    try { const r = await api<{ id: string; chat: string | null }>('POST', `/tasks/${task}/wrong`, { ...ids, why }); setDone(true); setOpen(false); setPick([]); setMore(''); setIds({ id: uuidv7(), memory: uuidv7() }); await onDone(); if (!r.chat && r.id !== task) router.push(`/task/${r.id}`) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  if (!open) return <View style={{ gap: 6 }}>{done ? <T size={13} dim>{digest ? t('اتحفظت، وهراعيها من الملخص الجاي.', 'Saved. The next summary will follow it.') : t('اتحفظت في ذاكرتك، وبعملها تاني.', 'Saved to memory. Doing it again.')}</T> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t('النتيجة مش مظبوطة', 'This is not right')} onPress={() => { setOpen(true); setDone(false) }} style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="thumbs-down-outline" size={18} color={c.dim} /><T size={14} dim>{t('النتيجة مش مظبوطة', 'This is not right')}</T></Pressable></View>
  return <Card style={{ gap: 12 }}><T w={700}>{t('إيه اللي مش مظبوط؟', 'What is wrong?')}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{reasons().map(r => { const on = pick.includes(r); return <Pressable key={r} accessibilityRole="checkbox" accessibilityLabel={r} accessibilityState={{ checked: on }} onPress={() => setPick(l => (on ? l.filter(x => x !== r) : [...l, r]))} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.soft : c.card }}><T size={14} color={on ? c.accent : c.text}>{r}</T></Pressable> })}</View>
    <Field multiline label={t('قول بالظبط (اختياري)', 'Say exactly what (optional)')} placeholder={t('كنت عايز جدول بالأسعار، مش كلام', 'I wanted a table of prices, not prose')} value={more} onChangeText={setMore} maxLength={700} />
    {error ? <Note bad text={error} /> : null}
    <Row><Button style={{ flex: 1 }} icon="refresh" busy={busy} disabled={busy || !why} title={digest ? t('احفظ الملاحظة', 'Save the remark') : t('صلّحها', 'Do it again')} onPress={send} /><Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => setOpen(false)} /></Row></Card>
}
