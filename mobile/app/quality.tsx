import { useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Empty, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import type { Marks } from '../engine/quality'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Q = { tests: { id: string; title: string }[]; marks: Marks; keys: { id: string; name: string; paid: boolean; models: string[] }[] }
/** The same requests to each model on the person's own keys, marked by fixed rules. */
export default function Quality() {
  const c = useColors(), q = useApi<Q>('/quality'), d = q.data, [off, setOff] = useState<Record<string, boolean>>({}), [at, setAt] = useState<{ n: number; all: number; name: string } | null>(null), [error, setError] = useState(''), [open, setOpen] = useState(''), stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])
  if (!d) return <Screen back title={t('اختبار الجودة', 'Quality test')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton rows={3} />}</Screen>
  const all = d.keys.flatMap(k => k.models.map((model, i) => ({ key: `${k.id}|${model}`, provider: k.id, name: k.name, model, paid: k.paid, start: !k.paid && i === 0 }))), on = (x: (typeof all)[number]) => !(off[x.key] ?? !x.start), chosen = all.filter(on), need = chosen.length * d.tests.length
  const run = async () => {
    stop.current = false; setError(''); let n = 0
    for (const x of chosen) for (const z of d.tests) {
      if (stop.current) return setAt(null)
      setAt({ n, all: need, name: x.model })
      try { await api('POST', '/quality', { provider: x.provider, model: x.model, test: z.id }) } catch (e) { setError((e as Error).message); stop.current = true }
      n++; void q.refetch()
    }
    setAt(null)
  }
  const list = Object.entries(d.marks).map(([key, m]) => { const l = d.tests.map(z => ({ ...z, mark: m.tests[z.id] })), done = l.filter(z => z.mark); return { key, ...m, l, ok: done.filter(z => z.mark.ok).length, of: done.length, secs: done.length ? done.reduce((s, z) => s + z.mark.ms, 0) / done.length / 1000 : 0 } }).filter(x => x.of).sort((a, b) => b.ok / b.of - a.ok / a.of || a.secs - b.secs)
  return <Screen back title={t('اختبار الجودة', 'Quality test')} footer={d.keys.length ? at ? <Button kind="bad" icon="stop" title={t('وقّف', 'Stop')} onPress={() => { stop.current = true }} /> : <Button icon="play" disabled={!need} title={t(`ابدأ (${need} طلب)`, `Start (${need} requests)`)} onPress={run} /> : null}>
    <T dim>{t(`${d.tests.length} طلبات بالعامية بتتبعت لكل موديل على مفاتيحك: حساب، واتباع التعليمات، واستخدام الأدوات، وتلخيص، وكود. التصحيح بقواعد ثابتة، والوكيل بيستخدم النتيجة بعد كده علشان يختار الموديل الأنسب.`, `${d.tests.length} everyday requests go to each model on your keys: sums, instructions, tools, summaries and code. Fixed rules mark them, and the agent then uses the result to choose the right model.`)}</T>
    {!d.keys.length ? <Empty icon="key-outline" title={t('اربط مفتاح الأول', 'Connect a key first')} text={t('الاختبار بيقارن الموديلات اللي على مفاتيحك.', 'The test compares the models on your keys.')} /> : <Card style={{ gap: 2 }}><T w={700}>{t('أختبر مين؟', 'Which ones?')}</T>
      {all.map(x => <Pressable key={x.key} disabled={!!at} accessibilityRole="checkbox" accessibilityLabel={`${x.name} ${x.model}`} accessibilityState={{ checked: on(x) }} onPress={() => setOff(o => ({ ...o, [x.key]: on(x) }))} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name={on(x) ? 'checkbox' : 'square-outline'} color={on(x) ? c.accent : c.dim} /><View style={{ flex: 1 }}><T w={500} lines={1}>{x.name}</T><T size={12} dim lines={1}>{x.model}{x.paid ? t(' · بيتحاسب على رصيدك', ' · charged to your balance') : ''}</T></View></Pressable>)}
      <T size={13} dim>{t(`هيستهلك ${need} طلب من حصة النهارده (حوالي ${Math.ceil(need * 0.4)} ألف توكن).`, `Uses ${need} requests of today's share (about ${Math.ceil(need * 0.4)}k tokens).`)}</T></Card>}
    {at ? <Card style={{ gap: 8 }}><T w={500} lines={1}>{t(`بيجرب ${at.name}: ${at.n} من ${at.all}`, `Trying ${at.name}: ${at.n} of ${at.all}`)}</T><View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: at.all, now: at.n }} style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${(at.n / at.all) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: c.accent }} /></View></Card> : null}
    {error ? <Note bad text={error} /> : null}
    {list.length ? <T w={700}>{t('النتايج', 'Results')}</T> : null}
    {list.map(x => <Card key={x.key} label={`${x.name} ${x.model}`} onPress={() => setOpen(open === x.key ? '' : x.key)}><Row><View style={{ flex: 1 }}><T w={700} lines={1}>{x.model}</T><T size={12} dim>{x.name} · {when(x.at)}</T></View><View style={{ alignItems: 'flex-end' }}><T w={700} size={18} color={x.ok === x.of ? c.accent : c.text}>{x.ok}/{x.of}</T><T size={12} dim>{t(`${x.secs.toFixed(1)} ثانية للطلب`, `${x.secs.toFixed(1)}s each`)}</T></View></Row>
      {open === x.key ? x.l.filter(z => z.mark).map(z => <View key={z.id} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 8, gap: 2 }}><Row><Icon name={z.mark.error ? 'alert-circle-outline' : z.mark.ok ? 'checkmark-circle' : 'close-circle'} size={18} color={z.mark.error ? c.warn : z.mark.ok ? c.accent : c.bad} /><T size={14} w={500} style={{ flex: 1 }}>{z.title}</T></Row><T size={13} dim lines={6}>{z.mark.error ?? z.mark.said}</T></View>) : null}</Card>)}
  </Screen>
}
