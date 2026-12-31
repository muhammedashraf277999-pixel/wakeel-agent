import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Act, Acts, Card, Chips, Empty, Field, Note, Press, Rise, Row, Screen, T, useColors } from '../components/ui'
import { flat } from '../engine/find'
import { COURSES, FROM, PROOF, WAYS, type Proof } from '../engine/ways'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

const From = ({ of }: { of?: string }) => { const c = useColors(); return of ? <Press accessibilityRole="link" accessibilityLabel={FROM[of][0]} hitSlop={8} onPress={() => void Linking.openURL(FROM[of][1])} style={{ minHeight: 32, justifyContent: 'center' }}><T size={13} style={{ color: c.accent }}>{t(`المصدر: ${FROM[of][0]}`, `Source: ${FROM[of][0]}`)}</T></Press> : null }
/** Every known way of learning, old and new, and the best-known courses on it, with how strong its evidence is. */
export default function Ways() {
  const c = useColors(), client = useQueryClient(), [view, setView] = useState<'all' | Proof | 'old' | 'courses'>('all'), [find, setFind] = useState(''), [open, setOpen] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const has = (...l: string[]) => !find.trim() || l.some(x => flat(x).includes(flat(find))), list = WAYS.filter(w => (view === 'all' || view === w.proof || (view === 'old' && w.age !== 'new')) && has(w.name, w.idea, w.for, w.who)), courses = view === 'all' || view === 'courses' ? COURSES.filter(k => has(k.name, k.who, ...k.points)) : []
  const more = async (name: string, about: string) => { const chat = uuidv7(); setBusy(true); setError(''); try { await api('POST', `/chats/${chat}`, { id: uuidv7(), title: name.slice(0, 200), text: t(`اشرحلي "${name}" أكتر بمثال عملي على حاجة أنا بتعلمها، واسألني الأول بتعلم إيه.\n\nاللي أعرفه عنها:\n${about}`, `Explain "${name}" more, with an example from something I am learning. Ask me first what that is.\n\nWhat I know of it:\n${about}`) }); void client.invalidateQueries(); router.push(`/chat/${chat}`) } catch (e) { setError((e as Error).message) } setBusy(false) }
  const tone = { strong: c.accent, some: c.dim, weak: c.bad }
  return <Screen back title={t('مكتبة طرق التعلم', 'Ways of learning')}>
    {error ? <Note bad text={error} /> : null}
    <T dim>{t(`${WAYS.length} طريقة قديمة وحديثة، وملخص ${COURSES.length} من أشهر الكورسات والكتب، بكلامنا ومن مصادر مفتوحة.`, `${WAYS.length} ways, old and new, and ${COURSES.length} of the best-known courses and books, in our own words.`)}</T>
    <Field label={t('دوّر', 'Search')} placeholder={t('حفظ، لغات، تركيز', 'Memory, languages, focus')} value={find} onChangeText={setFind} maxLength={60} />
    <Chips value={view} onChange={setView} items={[{ v: 'all', label: t('الكل', 'All') }, { v: 'strong', label: t('الأقوى', 'Strongest') }, { v: 'old', label: t('القديمة', 'Older') }, { v: 'courses', label: t('كورسات وكتب', 'Courses and books') }, { v: 'weak', label: t('مشهورة وضعيفة', 'Popular but weak') }]} />
    {view === 'courses' ? null : list.map((w, i) => <Rise key={w.name} i={Math.min(i, 6)}><Card label={w.name} onPress={() => setOpen(open === w.name ? '' : w.name)} style={{ gap: 6 }}><Row><T w={700} style={{ flex: 1 }}>{w.name}</T><T size={12} w={500} style={{ color: tone[w.proof] }}>{PROOF[w.proof]}</T></Row><T size={12} dim>{w.who}</T><T>{w.idea}</T>
      {open === w.name ? <>{w.how.map((x, k) => <T key={x}>{`${k + 1}. ${x}`}</T>)}{w.for ? <T size={14}>{t(`تنفع في: ${w.for}`, `Good for: ${w.for}`)}</T> : null}<T size={14} dim>{w.why}</T><From of={w.src} /><Acts><Act icon="chatbubbles" title={t('طبقها معايا', 'Try it with me')} busy={busy} disabled={busy} onPress={() => more(w.name, `${w.idea}\n${w.how.join('\n')}\n${w.why}`)} /></Acts></> : <T size={13} style={{ color: c.accent }}>{t('الخطوات والدليل', 'Steps and evidence')}</T>}</Card></Rise>)}
    {courses.length ? <><T w={700} size={18}>{t('ملخص كورسات وكتب', 'Courses and books')}</T>{courses.map(k => <Card key={k.name} style={{ gap: 6 }}><T w={700}>{k.name}</T><T size={12} dim>{k.who}</T>{k.points.map((x, i) => <T key={x}>{`${i + 1}. ${x}`}</T>)}<From of={k.src} /></Card>)}</> : null}
    {!courses.length && (view === 'courses' || !list.length) ? <Empty icon="search" title={t('مفيش حاجة بالاسم ده', 'Nothing found')} text={t('جرّب كلمة تانية.', 'Try another word.')} /> : null}
  </Screen>
}
