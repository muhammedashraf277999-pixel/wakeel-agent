import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Bin, dateText, Head, Snap, useAct } from '../components/care'
import { Picture } from '../components/picture'
import { Act, Acts, Button, Card, Chips, Empty, Field, More, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { Mic } from '../components/voice'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { openFile, shareFile } from '../lib/transfer'

type Kin = { id: string; name: string; born: string; died: string; parents: string[]; spouse: string | null; about: string; file: string | null }
type Node = { t: string; c: Node[] }
const blank = { name: '', born: '', died: '', parents: [] as string[], spouse: '', about: '', file: null as string | null }, good = (s: string) => /^(\d{4}(-\d\d-\d\d)?)?$/.test(dateText(s))
function Branch({ n, d }: { n: Node; d: number }) { const c = useColors(); return <View style={{ gap: 6, ...(d ? { marginStart: 10, paddingStart: 12, borderStartWidth: 2, borderColor: c.line } : {}) }}><T w={d < 2 ? 700 : 500}>{n.t}</T>{n.c.map((k, i) => <Branch key={i} n={k} d={d + 1} />)}</View> }
/** The family: who is whose, with pictures and stories, and one book of it all. */
export default function Family() {
  const q = useApi<{ name: string; list: Kin[]; tree: Node }>('/family'), d = q.data, { id, busy, error, ok, act, setError } = useAct(), [f, setF] = useState(blank), [edit, setEdit] = useState<string | null>(null), [name, setName] = useState(''), [made, setMade] = useState(''), set = (v: Partial<typeof blank>) => setF(o => ({ ...o, ...v }))
  useEffect(() => { if (d) setName(d.name) }, [d?.name]) // eslint-disable-line react-hooks/exhaustive-deps
  const others = (d?.list ?? []).filter(k => k.id !== edit), names = new Map((d?.list ?? []).map(k => [k.id, k.name]))
  const save = () => act('save', async () => { const r = await api<{ text: string }>('POST', '/family', { id: edit ?? id, name: f.name.trim(), born: dateText(f.born), died: dateText(f.died), parents: f.parents, spouse: f.spouse || null, about: f.about.trim(), file: f.file }); setF(blank); setEdit(null); setMade(''); return r })
  const picks = (label: string, on: (k: string) => boolean, press: (k: string) => void) => others.length ? <More title={label}><Acts>{others.map(k => <Act key={k.id} icon={on(k.id) ? 'checkmark-circle' : 'ellipse-outline'} open={on(k.id)} title={k.name} onPress={() => press(k.id)} />)}</Acts></More> : null
  return <Screen back title={t('شجرة العيلة', 'Family tree')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 12 }}><Head icon="person-add" title={edit ? t('عدّل البيانات', 'Change the details') : t('ضيف حد من العيلة', 'Add someone')} sub={t('ابدأ بالأكبر: الجد والجدة، وبعدهم ولادهم.', 'Start with the oldest: grandparents, then their children.')} />
      <Field label={t('الاسم', 'Name')} value={f.name} onChangeText={v => set({ name: v })} maxLength={80} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Field ltr label={t('سنة الميلاد', 'Born')} placeholder="1955" keyboardType="numbers-and-punctuation" value={f.born} onChangeText={born => set({ born })} maxLength={10} /></View><View style={{ flex: 1 }}><Field ltr label={t('الوفاة (لو متوفي)', 'Died')} placeholder={t('اختياري', 'Optional')} keyboardType="numbers-and-punctuation" value={f.died} onChangeText={died => set({ died })} maxLength={10} /></View></Row>
      {picks(`${t('الأب والأم', 'Father and mother')}${f.parents.length ? `: ${f.parents.map(p => names.get(p)).join(t(' و', ' and '))}` : ''}`, k => f.parents.includes(k), k => set({ parents: f.parents.includes(k) ? f.parents.filter(x => x !== k) : [...f.parents, k].slice(-2) }))}
      {picks(`${t('الزوج أو الزوجة', 'Married to')}${f.spouse ? `: ${names.get(f.spouse)}` : ''}`, k => f.spouse === k, k => set({ spouse: f.spouse === k ? '' : k }))}
      <Field multiline label={t('حكايته', 'Their story')} placeholder={t('كان نجار، وعلّم ولاده الصنعة...', 'He was a carpenter, and taught his sons...')} value={f.about} onChangeText={about => set({ about })} maxLength={2000} />
      <Row><Mic onError={setError} onText={s => set({ about: `${f.about}${f.about ? ' ' : ''}${s}` })} /><T size={13} dim style={{ flex: 1 }}>{t('أو احكيها بصوتك.', 'Or tell it by voice.')}</T></Row>
      {f.file ? <View style={{ width: 120 }}><Picture id={f.file} name={f.name} /></View> : null}<Snap title={t('صورته', 'Their picture')} busy={busy === 'photo'} disabled={!!busy} onPhoto={take => act('photo', async () => { const file = await take(); if (file) set({ file }) })} />
      <Row><Button style={{ flex: 1 }} icon="checkmark" busy={busy === 'save'} disabled={!!busy || f.name.trim().length < 2 || !good(f.born) || !good(f.died)} title={edit ? t('احفظ التعديل', 'Save the change') : t('ضيفه للشجرة', 'Add to the tree')} onPress={save} />{edit ? <Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => { setEdit(null); setF(blank) }} /> : null}</Row></Card></Rise>
    {!d ? q.error ? null : <Skeleton rows={3} /> : d.list.length ? <>
      <Rise i={1}><Card style={{ gap: 12 }}><Head icon="git-branch" title={d.name || t('الشجرة', 'The tree')} sub={t(`${d.list.length} في الشجرة`, `${d.list.length} in the tree`)} />{d.tree.c.map((n, i) => <Branch key={i} n={n} d={0} />)}</Card></Rise>
      <Rise i={2}><Card style={{ gap: 12 }}><Head icon="book" title={t('كتاب العيلة', 'The family book')} sub={t('PDF فيه الشجرة مرسومة، وصورة وحكاية كل واحد.', 'A PDF with the tree drawn, and everyone with their picture and story.')} /><Field label={t('اسم العيلة', 'Family name')} placeholder={t('عيلة كامل', 'The Kamel family')} value={name} onChangeText={setName} maxLength={80} />
        <Button icon="sparkles" busy={busy === 'pdf'} disabled={!!busy || d.list.length < 2} title={t('اعمل الكتاب', 'Make the book')} onPress={() => act('pdf', async () => { await api('PATCH', '/family', { name: name.trim() }); const r = await api<{ id: string; name: string }>('POST', '/family/pdf', { id: uuidv7() }); setMade(r.id); await openFile(r.id); return { text: t(`اتحفظ في ملفاتك: ${r.name}`, `Saved in your files: ${r.name}`) } })} />
        {made ? <Acts><Act icon="open-outline" title={t('افتحه', 'Open it')} onPress={() => act('open', () => openFile(made))} /><Act icon="share-social-outline" title={t('ابعته', 'Share it')} onPress={() => act('share', () => shareFile(made))} /></Acts> : null}</Card></Rise>
      {d.list.map((k, i) => <Rise key={k.id} i={Math.min(i + 3, 7)}><Card style={{ paddingVertical: 10 }}><Row style={{ gap: 12 }}>{k.file ? <View style={{ width: 56 }}><Picture id={k.file} name={k.name} /></View> : null}<View style={{ flex: 1 }}><T w={700}>{k.name}</T><T size={13} dim lines={1}>{[k.born && `${k.born.slice(0, 4)}${k.died ? ` - ${k.died.slice(0, 4)}` : ''}`, k.parents.map(p => names.get(p)).filter(Boolean).join(t(' و', ' and '))].filter(Boolean).join(' · ')}</T></View>
        <Act icon="create-outline" title={t('عدّل', 'Change')} disabled={!!busy} onPress={() => { setEdit(k.id); setF({ name: k.name, born: k.born, died: k.died, parents: k.parents, spouse: k.spouse ?? '', about: k.about, file: k.file }) }} /><Bin label={t(`امسح ${k.name}`, `Delete ${k.name}`)} what={t(`تشيل ${k.name} من الشجرة؟`, `Take ${k.name} off the tree?`)} disabled={!!busy} onPress={() => act(k.id, () => api('DELETE', `/family/${k.id}`))} /></Row></Card></Rise>)}</>
      : <Empty icon="git-branch-outline" title={t('الشجرة لسه فاضية', 'The tree is empty')} text={t('ضيف أول واحد من فوق، أو احكي في الشات: "جدي اسمه كامل واتولد 1930".', 'Add the first person above, or tell the chat: "my grandfather Kamel was born in 1930".')} />}
  </Screen>
}
