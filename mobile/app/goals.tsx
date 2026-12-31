import { useState } from 'react'
import { View } from 'react-native'
import { Bin, cash, dateText, digits, Fill, Head, isDate, useKeep } from '../components/care'
import { Say } from '../components/say'
import { Button, Card, Empty, Field, Note, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { DateField } from '../components/time'
import { t } from '../lib/i18n'

type Goal = { id: string; name: string; target: number; coin: string; by: string | null; saved: number; month: number | null; tip: string }
/** What to put aside each month to reach a sum in time. */
export default function Goals() {
  const c = useColors(), { q, d, busy, ok, wrong, send } = useKeep<{ goals: Goal[] }>(), [name, setName] = useState(''), [target, setTarget] = useState(''), [by, setBy] = useState(''), [have, setHave] = useState(''), [put, setPut] = useState<Record<string, string>>({}), no = (s: string) => Number(digits(s))
  return <Screen back title={t('هدف التحويش', 'Saving goal')} onRefresh={() => q.refetch()}>
    {wrong ? <Note bad text={wrong} /> : ok ? <Note good text={ok} /> : null}
    <Say area="saving_goal" hint={t('عايز أحوش 20 ألف للابتوب', 'Save 20,000 for a laptop')} />
    {!d ? q.error ? null : <Skeleton rows={1} /> : d.goals.map((g, i) => { const v = put[g.id] ?? '', add = (sign: number) => send('goals', g.id, { action: 'save', name: g.id, amount: sign * no(v) }, () => setPut({ ...put, [g.id]: '' })); return <Rise key={g.id} i={i}><Card style={{ gap: 12 }}><Head icon="flag" title={g.name} sub={g.by ? t(`لحد \u2066${g.by}\u2069`, `By ${g.by}`) : undefined}><Bin label={t(`امسح ${g.name}`, `Delete ${g.name}`)} what={t(`تمسح هدف "${g.name}"؟`, `Delete "${g.name}"?`)} disabled={!!busy} onPress={() => send('goals', g.id, { action: 'remove', name: g.id })} /></Head>
      <Row style={{ alignItems: 'baseline' }}><T size={28} w={700} style={{ lineHeight: 40 }}>{cash(g.saved, g.coin)}</T><T dim>{t('من', 'of')} {cash(g.target, g.coin)}</T></Row><Fill part={g.saved / g.target} label={g.name} />
      <T w={500} color={c.accent}>{g.saved >= g.target ? t('وصلت 🎉', 'You made it 🎉') : g.month ? t(`حوّش ${cash(g.month, g.coin)} في الشهر علشان توصل في ميعادك.`, `Put aside ${cash(g.month, g.coin)} a month to be on time.`) : t(`فاضل ${cash(g.target - g.saved, g.coin)}`, `${cash(g.target - g.saved, g.coin)} to go`)}</T>
      {g.tip && g.saved < g.target ? <T size={13} dim>{g.tip}</T> : null}
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('حوشت كام؟', 'How much now?')} keyboardType="decimal-pad" value={v} onChangeText={s => setPut({ ...put, [g.id]: s })} maxLength={15} /></View><Button kind="soft" icon="add" title={t('ضيف', 'Add')} disabled={!!busy || !(no(v) > 0)} onPress={() => add(1)} /><Button kind="soft" icon="remove" title={t('سحبت', 'Took out')} disabled={!!busy || !(no(v) > 0)} onPress={() => add(-1)} /></Row></Card></Rise> })}
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="add-circle" title={t('هدف جديد', 'New goal')} sub={t('وأنا أحسبلك المطلوب كل شهر، وأقولك منين توفره.', 'I work out the monthly sum, and where it could come from.')} />
      <Field label={t('بتحوش لإيه؟', 'What for?')} placeholder={t('لابتوب جديد', 'A new laptop')} value={name} onChangeText={setName} maxLength={100} />
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Field ltr label={t('المبلغ', 'Sum')} placeholder="20000" keyboardType="decimal-pad" value={target} onChangeText={setTarget} maxLength={15} /></View><View style={{ flex: 1 }}><Field ltr label={t('معاك منه', 'Have already')} placeholder="0" keyboardType="decimal-pad" value={have} onChangeText={setHave} maxLength={15} /></View></Row>
      <DateField optional label={t('عايزه يوم (اختياري)', 'Wanted by (optional)')} value={by} onChange={setBy} />
      <Button icon="checkmark" busy={busy === 'add'} disabled={!!busy} need={[name.trim().length < 2 && t('بتحوش لإيه', 'what for'), !(no(target) > 0) && t('المبلغ', 'the sum'), !!by.trim() && !isDate(by) && t('اليوم', 'the day')]} title={t('احسب وابدأ', 'Work it out')} onPress={() => send('goals', 'add', { action: 'add', name: name.trim(), target: no(target), ...(by.trim() ? { by: dateText(by) } : {}), ...(no(have) > 0 ? { amount: no(have) } : {}) }, () => { setName(''); setTarget(''); setBy(''); setHave('') })} /></Card></Rise>
    {d && !d.goals.length ? <Empty icon="flag-outline" title={t('لسه مفيش هدف', 'No goal yet')} text={t('سجل مصاريفك بالأيام، والنصيحة هتبقى على صرفك انت.', 'Record your spending, and the advice follows your own numbers.')} /> : null}
  </Screen>
}
