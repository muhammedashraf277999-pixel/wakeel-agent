import { useState } from 'react'
import { View } from 'react-native'
import { digits, Snap, useAct } from '../components/care'
import { Button, Card, Field, Glyph, Note, Rise, Row, Screen, T } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

type Got = { code: string; product: { name: string; brand: string; size: string; kind: string; by: string } | null }
/** A barcode photographed or typed, and the product behind it. */
export default function Barcode() {
  const { busy, error, ok, act } = useAct(), [code, setCode] = useState(''), [got, setGot] = useState<Got | null>(null), typed = digits(code)
  const find = (k: string, body: () => Promise<object | null>) => act(k, async () => { setGot(null); const b = await body(); if (b) setGot(await api<Got>('POST', '/barcode', b)) }), p = got?.product, list = (into: string) => act(into, () => api('POST', '/life/notes', { id: uuidv7(), text: p!.name.replace(/[،,]/g, ' '), list: into }))
  return <Screen back title={t('قارئ الباركود', 'Barcode reader')}>
    {error ? <Note bad text={error} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 12 }}><Row><Glyph icon="barcode" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('صوّر الباركود', 'Photograph the barcode')}</T><T size={13} dim>{t('قرّب الكاميرا وخليه مفرود وفي نور كويس. الصورة بتتقري على جهازك.', 'Close, flat and well lit. The picture is read on your device.')}</T></View></Row>
      <Snap title={t('صوّر', 'Take a photo')} busy={busy === 'photo'} disabled={!!busy} onPhoto={take => find('photo', async () => { const file = await take(); return file ? { file } : null })} />
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('أو اكتب الرقم اللي تحته', 'Or type the number under it')} keyboardType="number-pad" value={code} onChangeText={setCode} maxLength={20} /></View><Button kind="soft" icon="search" title={t('دوّر', 'Find')} busy={busy === 'code'} disabled={!!busy || !/^\d{8,14}$/.test(typed)} onPress={() => find('code', async () => ({ code: typed }))} /></Row></Card></Rise>
    {got ? <Rise><Card style={{ gap: 12 }}><T size={13} dim>{got.code}</T>
      {p ? <><T size={20} w={700} selectable style={{ lineHeight: 30 }}>{p.name}</T>{[p.brand, p.size, p.kind].filter(Boolean).map(s => <T key={s} dim>{s}</T>)}<T size={12} dim>{t('المصدر: ', 'Source: ')}{p.by.match(/\[(.+?)\]/)?.[1]}</T></> : <T>{t('الرقم ده مش في قوايم المنتجات المفتوحة، وده بيحصل كتير مع المنتجات المحلية. دوّر عليه في النت من تحت.', 'This number is not in the open product lists, as happens with local products. Search the web for it below.')}</T>}
      <Button icon="pricetag" title={p ? t('دوّر على سعره', 'Find its price') : t('دوّر عليه في النت', 'Search the web')} onPress={() => void startChat(p ? `سعر "${[p.name, p.brand, p.size].filter(Boolean).join(' ')}" كام دلوقتي؟ الباركود ${got.code}. دوّر في متاجر بلدي الأول، وهات جدول فيه المتجر والسعر والرابط وتاريخ السعر. لو مالقيتش سعر للمنتج ده بالظبط قول كده، وماتحطش سعر منتج شبهه من غير ما توضح.` : `المنتج اللي الباركود بتاعه ${got.code} اسمه إيه وسعره كام؟ دوّر على الرقم نفسه في النت، وهات المصدر. لو مالقيتوش قول كده وماتخمنش.`, p?.name ?? got.code)} />
      {p ? <Row><Button style={{ flex: 1 }} kind="soft" icon="cart" title={t('للمشتريات', 'To shopping')} busy={busy === 'المشتريات'} disabled={!!busy} onPress={() => list('المشتريات')} /><Button style={{ flex: 1 }} kind="soft" icon="home" title={t('عندي في البيت', 'I have it')} busy={busy === 'في البيت'} disabled={!!busy} onPress={() => list('في البيت')} /></Row> : null}</Card></Rise> : null}
  </Screen>
}
