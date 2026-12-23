import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Choose } from '../components/free'
import { useBrand } from '../components/looks'
import { asFile, type Kind } from '../components/saveas'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, T, useColors } from '../components/ui'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'
import { jobs, jobText } from '../lib/ready'

const kindName = (k: Kind) => ({ '': t('رد هنا', 'An answer here'), pdf: 'PDF', docx: 'Word', pptx: 'PowerPoint', xlsx: 'Excel' })[k]
/** Whole jobs: a few blanks, one press, a finished file. */
export default function Ready() {
  const from = useLocalSearchParams<{ id?: string; about?: string }>(), c = useColors(), all = jobs(), brand = useBrand()
  const [id, setId] = useState(from.id ?? ''), j = all.find(x => x.id === id), start = (): Record<string, string> => { const f = all.find(x => x.id === from.id)?.fields.find(x => x.need) ?? all.find(x => x.id === from.id)?.fields[0]; return f && from.about ? { [f.k]: from.about } : {} }
  const [v, setV] = useState(start), [kind, setKind] = useState<Kind | null>(null), [file, setFile] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('')
  if (!j) return <Screen back title={t('شغل جاهز بضغطة', 'Ready-made work')}>
    <T dim>{t('اختار الشغلانة، واملا سطر أو اتنين، وخد الملف كامل.', 'Choose the job, fill a line or two, and get the whole file.')}</T>
    {brand ? null : <Card label={t('حط هوية البراند الأول', 'Set your brand first')} onPress={() => router.push('/brand')} style={{ paddingVertical: 12 }}><Row><Icon name="color-palette" color={c.accent} /><T size={14} style={{ flex: 1 }}>{t('حط اللوجو وألوانك مرة واحدة، وهينزلوا على كل الملفات دي', 'Set your logo and colors once, and they go on all of these')}</T></Row></Card>}
    {all.map(x => <Card key={x.id} label={x.title} onPress={() => { setId(x.id); setV({}); setKind(null); setFile([]); setError('') }}><Row style={{ gap: 14 }}><View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={x.icon} color={c.accent} /></View><View style={{ flex: 1 }}><T w={500}>{x.title}</T><T size={13} dim lines={2}>{x.about}</T></View><T size={12} dim>{x.kinds[0] ? kindName(x.kinds[0]) : ''}</T></Row></Card>)}
  </Screen>
  const as = kind ?? j.kinds[0], fine = j.fields.every(f => !f.need || (v[f.k]?.trim().length ?? 0) > 2) && (!j.file || file.length)
  const go = async () => { setBusy(true); setError(''); try { const first = v[j.fields[0].k]?.trim().split('\n')[0]; await startChat(`${jobText(j, v, file[0])}${asFile(as)}`, first || file[0] ? `${j.title}: ${first || file[0]}` : j.title) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={j.title} footer={<Button icon="sparkles" busy={busy} disabled={busy || !fine} title={t('اعمله', 'Do it')} onPress={go} />}>
    <T dim>{j.about}</T>
    {j.file ? <><T w={500} size={14}>{t('الملف', 'The file')}</T><Choose ends={j.file} value={file} onChange={setFile} /></> : null}
    {j.fields.map(f => <Field key={f.k} label={f.need ? f.label : `${f.label} ${t('(اختياري)', '(optional)')}`} placeholder={f.hint} multiline={f.lines} value={v[f.k] ?? ''} onChangeText={s => setV(o => ({ ...o, [f.k]: s }))} maxLength={4000} />)}
    <T w={500} size={14}>{t('تاخده إيه؟', 'What should you get?')}</T><Chips value={as} onChange={setKind} items={j.kinds.map(k => ({ v: k, label: kindName(k) }))} />
    {error ? <Note bad text={error} /> : null}
    <Button kind="soft" icon="grid" title={t('شغلانة تانية', 'Another job')} onPress={() => setId('')} />
  </Screen>
}
