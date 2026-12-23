import { useState } from 'react'
import { View } from 'react-native'
import { Result, useFree } from '../components/free'
import { Looks, useBrand, type Look } from '../components/looks'
import { Button, Card, Chips, Field, Icon, Row, Screen, T, useColors } from '../components/ui'
import { t } from '../lib/i18n'
import { templates, type Values } from '../lib/templates'

/** The brand's name where the template asks who it comes from. */
const mine = (id: string, name: string): Values => (id === 'invoice' || id === 'quote' ? { from: name } : id === 'certificate' ? { by: name } : {})
/** Ready files filled in by the person, made on the device with no model. */
export default function Templates() {
  const c = useColors(), brand = useBrand(), [id, setId] = useState(''), [v, setV] = useState<Values>({}), free = useFree(), list = templates(), now = list.find(z => z.id === id), kind = now && (now.kinds.find(k => k === v.kind) ?? now.kinds[0])
  if (!now) return <Screen back title={t('قوالب ملفات', 'File templates')}>
    <T dim>{t('املا الخانات وخد الملف جاهز، من غير إنترنت ومن غير نموذج.', 'Fill in the blanks and get the file, with no internet and no model.')}</T>
    {list.map(z => <Card key={z.id} label={z.title} onPress={() => { setId(z.id); setV(brand ? mine(z.id, brand.name) : {}); free.clear() }}><Row><Icon name={z.icon} color={c.accent} /><T w={500} style={{ flex: 1 }}>{z.title}</T><T size={13} dim>{z.kinds.map(k => ({ pdf: 'PDF', docx: 'Word', xlsx: 'Excel', png: t('صورة', 'Picture') })[k]).join(' · ')}</T></Row></Card>)}
  </Screen>
  const name = `${now.title}${v.to || v.name ? ` ${(v.to || v.name).split('\n')[0].slice(0, 40).trim()}` : ''}`
  return <Screen back title={now.title} footer={<Button icon="document-text" busy={free.busy} disabled={free.busy || now.fields.some(f => f.need && !v[f.k]?.trim())} title={t('اعمل الملف', 'Make the file')} onPress={() => free.run(kind === 'png' ? 'make_design' : 'make_document', { name: `${name}.${kind}`, theme: v.theme || 'brand', ...now.make({ ...v, kind: kind! }) })} />}>
    {now.fields.map(f => <Field key={f.k} label={f.need ? f.label : `${f.label} ${t('(اختياري)', '(optional)')}`} placeholder={f.hint} ltr={f.ltr} multiline={f.lines} maxLength={f.lines ? 5000 : 200} value={v[f.k] ?? ''} onChangeText={s => setV(o => ({ ...o, [f.k]: s }))} />)}
    {now.kinds.length > 1 ? <><T w={500} size={14}>{t('نوع الملف', 'File kind')}</T><Chips value={kind!} onChange={k => setV(o => ({ ...o, kind: k }))} items={now.kinds.map(k => ({ v: k, label: { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', png: t('صورة', 'Picture') }[k] }))} /></> : null}
    <Looks value={(v.theme || 'brand') as Look} onChange={s => setV(o => ({ ...o, theme: s }))} />
    <Result of={free} />
    <View><Button kind="soft" icon="grid" title={t('قالب تاني', 'Another template')} onPress={() => { setId(''); free.clear() }} /></View>
  </Screen>
}
