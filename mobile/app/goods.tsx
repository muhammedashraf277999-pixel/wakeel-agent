import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Bin, cash, digits, Head, Snap, useAct } from '../components/care'
import { Picture } from '../components/picture'
import { Act, Acts, Button, Card, Empty, Field, More, Note, Rise, Row, Screen, Skeleton, T } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { openFile, shareFile } from '../lib/transfer'

type Good = { id: string; name: string; price: number | null; about: string; group: string; file: string | null }
const blank = { name: '', price: '', about: '', group: '', file: null as string | null }
/** Goods photographed one by one and made into one designed catalogue. */
export default function Goods() {
  const q = useApi<{ title: string; line: string; coin: string; list: Good[] }>('/goods'), d = q.data, { id, busy, error, ok, act } = useAct(), [f, setF] = useState(blank), [edit, setEdit] = useState<string | null>(null), [shop, setShop] = useState({ title: '', line: '', coin: 'EGP' }), [made, setMade] = useState(''), set = (v: Partial<typeof blank>) => setF(o => ({ ...o, ...v })), price = Number(digits(f.price))
  useEffect(() => { if (d) setShop({ title: d.title, line: d.line, coin: d.coin }) }, [d?.title, d?.line, d?.coin]) // eslint-disable-line react-hooks/exhaustive-deps
  const look = (take: () => Promise<string | null>) => act('photo', async () => { const file = await take(); if (!file) return; set({ file }); try { const r = await api<{ name: string; about: string; group: string; price: number | null }>('POST', '/goods/read', { file }); setF(o => ({ ...o, name: o.name || r.name, about: o.about || r.about, group: o.group || r.group, price: o.price || (r.price ? String(r.price) : '') })); return { text: t('كتبت الاسم والوصف من الصورة. راجعهم وحط السعر.', 'The name and line came from the picture. Check them and add the price.') } } catch { return { text: t('الصورة اتحفظت. اكتب الاسم والسعر.', 'The picture is kept. Write the name and price.') } } })
  const save = () => act('save', async () => { const r = await api<{ text: string }>('POST', '/goods', { id: edit ?? id, name: f.name.trim(), price: price > 0 ? price : null, about: f.about.trim(), group: f.group.trim(), file: f.file }); setF({ ...blank, group: f.group }); setEdit(null); setMade(''); return r })
  return <Screen back title={t('كتالوج المنتجات', 'Product catalogue')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 12 }}><Head icon="pricetags" title={edit ? t('عدّل المنتج', 'Change the product') : t('منتج جديد', 'New product')} sub={t('صوّره، وأنا أكتب الاسم والوصف. السعر منك انت.', 'Photograph it and I write the name and line. The price is yours.')} />
      {f.file ? <View style={{ width: 150 }}><Picture id={f.file} name={f.name || t('المنتج', 'The product')} /></View> : null}
      <Snap title={f.file ? t('صورة تانية', 'Another picture') : t('صوّر المنتج', 'Photograph it')} busy={busy === 'photo'} disabled={!!busy} onPhoto={look} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 2 }}><Field label={t('الاسم', 'Name')} value={f.name} onChangeText={name => set({ name })} maxLength={100} /></View><View style={{ flex: 1 }}><Field ltr label={t('السعر', 'Price')} keyboardType="decimal-pad" value={f.price} onChangeText={v => set({ price: v })} maxLength={12} /></View></Row>
      <Field label={t('الوصف', 'Description')} value={f.about} onChangeText={about => set({ about })} maxLength={300} /><Field label={t('القسم (اختياري)', 'Category (optional)')} value={f.group} onChangeText={group => set({ group })} maxLength={40} />
      <Row><Button style={{ flex: 1 }} icon="checkmark" busy={busy === 'save'} disabled={!!busy || f.name.trim().length < 2 || !(price >= 0)} title={edit ? t('احفظ التعديل', 'Save the change') : t('ضيفه', 'Add it')} onPress={save} />{edit ? <Button kind="soft" title={t('إلغاء', 'Cancel')} onPress={() => { setEdit(null); setF(blank) }} /> : null}</Row></Card></Rise>
    {!d ? q.error ? null : <Skeleton rows={3} /> : d.list.length ? <>
      <Rise i={1}><Card style={{ gap: 12 }}><Head icon="document" title={t(`${d.list.length} منتج`, `${d.list.length} products`)} sub={t('ملف PDF مصمم بلوجو البراند وبياناته.', 'A designed PDF with your brand on it.')} />
        <More title={t('الاسم والعملة', 'Name and currency')}><Field label={t('اسم الكتالوج', 'Catalogue name')} placeholder={t('كولكشن الشتا', 'Winter collection')} value={shop.title} onChangeText={title => setShop(o => ({ ...o, title }))} maxLength={80} /><Field label={t('سطر تحته', 'A line under it')} value={shop.line} onChangeText={line => setShop(o => ({ ...o, line }))} maxLength={160} /><Field ltr label={t('العملة', 'Currency')} value={shop.coin} onChangeText={coin => setShop(o => ({ ...o, coin: coin.toUpperCase() }))} maxLength={3} autoCapitalize="characters" /></More>
        <Button icon="sparkles" busy={busy === 'pdf'} disabled={!!busy || !/^[A-Z]{3}$/.test(shop.coin)} title={t('اعمل الكتالوج', 'Make the catalogue')} onPress={() => act('pdf', async () => { await api('PATCH', '/goods', { ...shop, title: shop.title.trim(), line: shop.line.trim() }); const r = await api<{ id: string; name: string }>('POST', '/goods/pdf', { id: uuidv7() }); setMade(r.id); await openFile(r.id); return { text: t(`اتحفظ في ملفاتك: ${r.name}`, `Saved in your files: ${r.name}`) } })} />
        {made ? <Acts><Act icon="open-outline" title={t('افتحه', 'Open it')} onPress={() => act('open', () => openFile(made))} /><Act icon="share-social-outline" title={t('ابعته', 'Share it')} onPress={() => act('share', () => shareFile(made))} /></Acts> : null}</Card></Rise>
      {[...d.list].reverse().map((g, i) => <Rise key={g.id} i={Math.min(i + 2, 6)}><Card style={{ paddingVertical: 10 }}><Row style={{ gap: 12 }}>{g.file ? <View style={{ width: 64 }}><Picture id={g.file} name={g.name} /></View> : null}<View style={{ flex: 1 }}><T w={700}>{g.name}</T><T size={13} dim lines={2}>{[g.price ? cash(g.price, d.coin) : t('من غير سعر', 'No price'), g.group, g.about].filter(Boolean).join(' · ')}</T></View>
        <Act icon="create-outline" title={t('عدّل', 'Change')} disabled={!!busy} onPress={() => { setEdit(g.id); setF({ name: g.name, price: g.price ? String(g.price) : '', about: g.about, group: g.group, file: g.file }) }} /><Bin label={t(`امسح ${g.name}`, `Delete ${g.name}`)} what={t(`تمسح "${g.name}"؟`, `Delete "${g.name}"?`)} disabled={!!busy} onPress={() => act(g.id, () => api('DELETE', `/goods/${g.id}`))} /></Row></Card></Rise>)}</>
      : <Empty icon="pricetags-outline" title={t('الكتالوج فاضي', 'The catalogue is empty')} text={t('صوّر أول منتج من فوق، أو ابعت صورته في الشات وقول: "ضيفه في الكتالوج بـ 350".', 'Photograph the first product above, or send its picture in the chat: "add it to the catalogue at 350".')} />}
  </Screen>
}
