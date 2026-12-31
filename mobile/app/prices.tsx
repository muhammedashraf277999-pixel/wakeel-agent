import { useState } from 'react'
import { Linking, View } from 'react-native'
import { Bin, digits, useAct } from '../components/care'
import { Button, Card, Empty, Field, Glyph, Icon, Note, Press, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Item = { id: string; url: string; name: string; coin: string; target: number | null; now: number; first: number; low: number; at: number; days: [string, number][]; why: string }
const money = (n: number, c: string) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${c === 'EGP' ? t('جنيه', 'EGP') : c}`
/** Products whose price is followed from the page of the shop. */
export default function Prices() {
  const c = useColors(), q = useApi<{ prices: Item[] }>('/care', 60_000), { id, busy, error, ok, act } = useAct(), [url, setUrl] = useState(''), [target, setTarget] = useState(''), want = Number(digits(target)), l = q.data?.prices
  return <Screen back title={t('متابعة سعر منتج', 'Price watch')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    <Rise><Card style={{ gap: 12 }}><Row><Glyph icon="pricetag" size={36} /><View style={{ flex: 1 }}><T w={700}>{t('منتج جديد', 'A new product')}</T><T size={13} dim>{t('الصق رابطه من المتجر، وهنبهك لما ينزل.', 'Paste its link from the shop. You are told when it drops.')}</T></View></Row>
      <Field ltr label={t('رابط المنتج', 'Product link')} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={url} onChangeText={setUrl} maxLength={2000} />
      <Field ltr label={t('نبهني لما يوصل لكام؟ (اختياري)', 'Tell me at what price? (optional)')} hint={t('سيبه فاضي وهنبهك مع أي نزول.', 'Leave it empty to hear of any drop.')} keyboardType="decimal-pad" value={target} onChangeText={setTarget} maxLength={15} />
      <Button icon="eye" busy={busy === 'add'} disabled={!!busy || url.trim().length < 4 || (!!target.trim() && !(want > 0))} title={t('تابع السعر', 'Follow the price')} onPress={() => act('add', async () => { const r = await api<{ text: string }>('POST', '/care/prices', { id, url: url.trim(), target: target.trim() ? want : null }); setUrl(''); setTarget(''); return r })} />
      <T size={12} dim>{t('أمازون والمتاجر اللي بتمنع القراية الآلية مش بتتابع، وهيقولك وقتها.', 'Amazon and shops that forbid automatic reading are not followed, and you are told so.')}</T></Card></Rise>
    {!l ? q.error ? null : <Skeleton rows={2} /> : l.length ? l.map((x, i) => { const top = Math.max(...x.days.map(d => d[1])), low = Math.min(...x.days.map(d => d[1])), diff = Math.round((x.now / x.first - 1) * 100); return <Rise key={x.id} i={i + 1}><Card style={{ gap: 10 }}>
      <Row><View style={{ flex: 1 }}><T w={700} lines={2}>{x.name}</T><T size={12} dim>{t('آخر مرة', 'Seen')} {when(x.at)}</T></View><Bin label={t(`بطّل متابعة ${x.name}`, `Stop following ${x.name}`)} what={t(`تبطّل متابعة "${x.name}"؟`, `Stop following "${x.name}"?`)} disabled={!!busy} onPress={() => act(x.id, () => api('DELETE', `/care/prices/${x.id}`))} /></Row>
      <Row><T size={26} w={700} style={{ flex: 1, lineHeight: 38 }}>{money(x.now, x.coin)}</T>{diff ? <T w={700} color={diff < 0 ? c.accent : c.dim}>{diff < 0 ? t(`نزل ${-diff}%`, `Down ${-diff}%`) : t(`زاد ${diff}%`, `Up ${diff}%`)}</T> : null}</Row>
      {x.days.length > 1 ? <View accessible accessibilityLabel={t(`من ${low} لـ ${top}`, `From ${low} to ${top}`)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 44 }}>{x.days.slice(-30).map(d => <View key={d[0]} style={{ flex: 1, maxWidth: 14, borderRadius: 3, height: `${top === low ? 50 : 25 + (d[1] - low) / (top - low) * 75}%`, backgroundColor: d[1] === low ? c.accent : c.soft }} />)}</View> : null}
      <T size={13} dim>{[x.target ? t(`مستني ${money(x.target, x.coin)}`, `Waiting for ${money(x.target, x.coin)}`) : t('هنبهك مع أي نزول', 'Any drop is told'), t(`أقل سعر ${money(x.low, x.coin)}`, `Lowest ${money(x.low, x.coin)}`)].join(' · ')}</T>
      {x.why ? <T size={13} color={c.bad}>{x.why}</T> : null}
      <Press accessibilityRole="link" accessibilityLabel={t(`افتح ${x.name} في المتجر`, `Open ${x.name} in the shop`)} onPress={() => void Linking.openURL(x.url)} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="open-outline" size={17} color={c.accent} /><T size={14} w={500} color={c.accent}>{t('افتحه في المتجر', 'Open in the shop')}</T></Press></Card></Rise> })
      : <Empty icon="pricetag-outline" title={t('مش بتابع حاجة دلوقتي', 'Nothing followed yet')} text={t('أو ابعت الرابط في الشات أو تيليجرام وقول: "نبهني لو نزل عن 5000".', 'Or send the link in the chat or Telegram: "tell me when it drops below 5000".')} />}
  </Screen>
}
