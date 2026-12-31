import { useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { cash, dateText, digits, Head, isDate, useKeep } from '../components/care'
import { Button, Card, Field, More, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api } from '../lib/api'
import { t } from '../lib/i18n'

type Sums = { cash: number; g24: number; g21: number; g18: number; trade: number; owed: number; debts: number }; type Result = { total: number; least: number; due: number; gram21: number }
const LINK = /\[([^\]]+)\]\((https:[^)]+)\)/
/** Zakat on money and gold, at the price of gold today. */
export default function Zakat() {
  const c = useColors(), { q, d, busy, ok, wrong, act } = useKeep<{ zakat: { sums: Sums; on: string | null; note: string } }>(), [f, setF] = useState<Record<keyof Sums, string> | null>(null), [r, setR] = useState<Result | null>(null), [on, setOn] = useState(''), no = (s: string) => Number(digits(s)) || 0
  useEffect(() => { if (d && !f) setF(Object.fromEntries(Object.entries(d.zakat.sums).map(([k, v]) => [k, v ? String(v) : ''])) as Record<keyof Sums, string>) }, [d, f])
  const field = (k: keyof Sums, label: string) => <View style={{ flex: 1 }}><Field ltr label={label} placeholder="0" keyboardType="decimal-pad" value={f![k]} onChangeText={v => { setF({ ...f!, [k]: v }); setR(null) }} maxLength={15} /></View>, note = d?.zakat.note ?? '', link = note.match(LINK)
  if (!d || !f) return <Screen back title={t('حاسبة الزكاة', 'Zakat')}>{wrong ? <Note bad text={wrong} /> : <Skeleton rows={2} />}</Screen>
  return <Screen back title={t('حاسبة الزكاة', 'Zakat')}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    {r ? <Rise><Card style={{ gap: 6, backgroundColor: c.soft, borderColor: c.soft }}><T dim>{r.due ? t('الزكاة الواجبة', 'Zakat due') : t('مفيش زكاة على المبلغ ده', 'No zakat is due on this sum')}</T><T size={34} w={700} style={{ lineHeight: 48 }}>{cash(r.due)}</T>
      <Row><T dim style={{ flex: 1 }}>{t('المجموع', 'Total')}</T><T w={700}>{cash(r.total)}</T></Row><Row><T dim style={{ flex: 1 }}>{t('النصاب دلوقتي', 'Threshold today')}</T><T w={700}>{cash(r.least)}</T></Row><Row><T dim style={{ flex: 1 }}>{t('جرام عيار 21', 'Gram of 21k')}</T><T w={700}>{cash(r.gram21)}</T></Row></Card></Rise> : null}
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="calculator" title={t('اللي عندك', 'What you have')} sub={t('بالجنيه، واللي فات عليه سنة هجرية. الدهب بالجرام.', 'In EGP, held for a lunar year. Gold in grams.')} />
      {field('cash', t('فلوس (كاش وبنك وشهادات)', 'Money (cash, bank, certificates)'))}
      <Row style={{ alignItems: 'flex-start' }}>{field('g21', t('دهب 21', '21k gold'))}{field('g18', t('دهب 18', '18k gold'))}{field('g24', t('دهب 24', '24k gold'))}</Row>
      <Row style={{ alignItems: 'flex-end' }}>{field('owed', t('فلوس ليك هترجع', 'Owed to you'))}{field('debts', t('ديون عليك دلوقتي', 'Debts due now'))}</Row>
      {field('trade', t('بضاعة للبيع (بسعر البيع)', 'Goods for sale, at their price'))}
      <Button icon="calculator" busy={busy === 'count'} disabled={!!busy} title={t('احسب بسعر الدهب دلوقتي', "Work it out at today's gold price")} onPress={() => act('count', async () => { const x = await api<{ result: Result }>('POST', '/keep/zakat', { action: 'count', ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, no(v)])) }); setR(x.result) })} />
      <T size={13} dim>{note.replace(LINK, '$1')}</T>{link ? <Button kind="soft" icon="open-outline" title={t('المصدر: دار الإفتاء المصرية', 'Source: Dar al-Ifta')} onPress={() => void Linking.openURL(link[2])} /> : null}</Card></Rise>
    <Card style={{ gap: 12 }}><Head icon="notifications" title={t('فكرني كل سنة', 'Remind me each year')} sub={d.zakat.on ? t(`الجاي \u2066${d.zakat.on}\u2069، وبعدها كل سنة هجرية تقريباً`, `Next on ${d.zakat.on}, then about every lunar year`) : t('اكتب ميعاد زكاتك الجاي بالميلادي.', 'Write the date of your next zakat.')} />
      <More title={d.zakat.on ? t('غيّر الميعاد', 'Change the date') : t('اختار الميعاد', 'Choose the date')}><Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('الميعاد', 'Date')} placeholder="2027-02-08" keyboardType="numbers-and-punctuation" value={on} onChangeText={setOn} maxLength={10} /></View><Button kind="soft" title={t('احفظ', 'Save')} disabled={!!busy || !isDate(on)} onPress={() => act('on', () => api('POST', '/keep/zakat', { action: 'remind', on: dateText(on) }))} /></Row>{d.zakat.on ? <Button kind="soft" title={t('بطّل التذكير', 'Stop reminding')} disabled={!!busy} onPress={() => act('off', () => api('POST', '/keep/zakat', { action: 'stop' }))} /> : null}</More></Card>
  </Screen>
}
