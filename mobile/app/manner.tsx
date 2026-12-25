import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Act, Acts, Button, Card, Chips, Field, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { add, useText, type Used } from '../components/used'
import { View } from 'react-native'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Key = { id: string; name: string; calls: number; cap: number | null; cap_tokens: number | null; light: string | null; strong: string | null; auto: boolean; models: string[]; over: boolean; daily: boolean; resting: number | null }
const num = (v: string) => Number(v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
/** The person's own limits for a key. When one is reached the work goes to the next key until the day renews. */
function Cap({ k, done }: { k: Key; done: () => Promise<unknown> }) {
  const [v, setV] = useState(k.cap ? String(k.cap) : ''), [w, setW] = useState(k.cap_tokens ? String(k.cap_tokens) : ''), [pick, setPick] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), n = num(v), m = num(w), good = (!v.trim() || Number.isInteger(n) && n > 0 && n <= 1_000_000) && (!w.trim() || Number.isInteger(m) && m >= 1000 && m <= 1_000_000_000), same = (v.trim() ? n : null) === k.cap && (w.trim() ? m : null) === k.cap_tokens
  const model = async (b: { light?: string | null; strong?: string | null }) => { setError(''); try { await api('POST', `/keys/${k.id}/models`, { light: k.light, strong: k.strong, ...b }); await done() } catch (e) { setError((e as Error).message) } }
  const save = async () => { setBusy(true); setError(''); try { await api('POST', `/keys/${k.id}/cap`, { cap: v.trim() ? n : null, tokens: w.trim() ? m : null }); await done() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Card style={{ gap: 10 }}><Row><T w={500} style={{ flex: 1 }}>{k.name}</T><T size={13} dim>{t(`${k.calls} طلب النهارده`, `${k.calls} requests today`)}</T></Row>
    {k.over ? <Note text={t('وصل للحد بتاع النهارده، وبيرجع بكرة لوحده.', 'It reached its limit for today and returns by itself tomorrow.')} /> : k.daily && k.resting ? <Note text={t(`خلص المجاني بتاع النهارده، وهيرجع لوحده ${when(k.resting)}`, `Its free use for today is spent; it returns by itself ${when(k.resting)}`)} /> : null}
    <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('حد الطلبات في اليوم', 'Requests a day')} placeholder={t('من غير حد', 'No limit')} keyboardType="number-pad" value={v} onChangeText={setV} maxLength={7} /></View><View style={{ flex: 1 }}><Field ltr label={t('أقصى كمية كلام في اليوم', 'Most text a day')} placeholder={t('من غير حد', 'No limit')} keyboardType="number-pad" value={w} onChangeText={setW} maxLength={10} /></View></Row>{same ? null : <Button kind="soft" busy={busy} disabled={busy || !good} title={good ? t('احفظ الحد', 'Save the limit') : t('أقل كمية كلام 1000', 'At least 1000 for text')} onPress={save} />}
    {k.auto && k.models.length > 1 ? <><Acts><Act icon="options-outline" open={pick} title={t('مين يرد؟', 'Who answers?')} onPress={() => setPick(!pick)} /></Acts>{pick ? <><T size={13} dim>{t('للردود السريعة', 'For quick replies')}</T><Chips value={k.light ?? ''} onChange={x => model({ light: x || null })} items={[{ v: '', label: t('يختار لوحده', 'By itself') }, ...k.models.slice(0, 20).map(x => ({ v: x, label: x }))]} /><T size={13} dim>{t('للشرح الأعمق والبحث والصور', 'For deeper answers, research and pictures')}</T><Chips value={k.strong ?? ''} onChange={x => model({ strong: x || null })} items={[{ v: '', label: t('يختار لوحده', 'By itself') }, ...k.models.slice(0, 20).map(x => ({ v: x, label: x }))]} /></> : null}</> : null}{error ? <Note bad text={error} /> : null}</Card>
}
/** How it works on big and important things, and what the last week used of the keys. */
export default function Manner() {
  const { usage } = useLocalSearchParams<{ usage?: string }>()
  const q = useApi<{ plan: boolean; second: boolean; meaning: boolean; maker: string | null; tasks: { id: string; title: string; chat_id: string | null; at: number; used: Used }[] }>('/manner'), d = q.data, keys = useApi<Key[]>('/keys', 15_000), [error, setError] = useState('')
  const set = async (b: { plan?: boolean; second?: boolean; meaning?: boolean }) => { setError(''); try { await api('POST', '/manner', { plan: d!.plan, second: d!.second, meaning: d!.meaning, ...b }); await q.refetch() } catch (e) { setError((e as Error).message) } }
  return <Screen copy back title={usage ? t('الاستهلاك والحد اليومي', 'Use and daily limits') : t('طريقة الشغل', 'Way of working')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    {!d ? q.error ? null : <Skeleton rows={3} /> : !usage ? <>
      <T w={700}>{t('المهام الكبيرة', 'Big tasks')}</T>
      <T dim size={14}>{t('يسألك سؤالين أو تلاتة ويوريك الخطة تعدلها، وبعدها يبدأ. لو مستعجل اكتب في الطلب "على طول".', 'It asks two or three questions and shows a plan you can change, then starts. In a hurry, write "right away" in the request.')}</T>
      <Chips value={d.plan ? 1 : 0} onChange={v => set({ plan: !!v })} items={[{ v: 1, label: t('اسألني الأول', 'Ask me first') }, { v: 0, label: t('ابدأ على طول', 'Start at once') }]} />
      <T w={700}>{t('الحاجات المهمة', 'Important things')}</T>
      <T dim size={14}>{t('الصحة والقانون والفلوس، أو لما تقول إنها مهمة: بيجاوب مرتين كل مرة لوحدها ويقارن قبل ما يرد عليك.', 'Health, law and money, or when you say it matters: it works out the answer twice, separately, and compares before replying.')}</T>
      <Chips value={d.second ? 1 : 0} onChange={v => set({ second: !!v })} items={[{ v: 1, label: t('اتأكد مرتين', 'Check twice') }, { v: 0, label: t('مرة واحدة تكفي', 'Once is enough') }]} />
      <T w={700}>{t('البحث بالمعنى في ملفاتك', 'Search your files by meaning')}</T>
      <T dim size={14}>{d.maker ? t(`يلاقي الجزء المطلوب حتى لو مكتوب بكلام مختلف عن سؤالك. لما تشغله، نص ملفاتك بيتبعت لـ ${d.maker} على حسابك. وهو مقفول البحث بيفضل على جهازك.`, `Finds the passage even when it uses other words than yours. While on, the text of your files goes to ${d.maker} on your account. While off, the search stays on your device.`) : t('يلاقي الجزء المطلوب حتى لو مكتوب بكلام مختلف. محتاج مفتاح Gemini أو Cohere.', 'Finds the passage even when it uses other words. It needs a Gemini or Cohere key.')}</T>
      {d.maker || d.meaning ? <Chips value={d.meaning ? 1 : 0} onChange={v => set({ meaning: !!v })} items={[{ v: 0, label: t('بالكلمات بس', 'By words only') }, { v: 1, label: t('بالمعنى كمان', 'By meaning too') }]} /> : null}
    </> : <>
      {keys.data?.length ? <><T w={700}>{t('حد كل مفتاح', 'A limit for each key')}</T><T dim size={14}>{t('لو مفتاح وصل للحد اللي تحدده، المساعد بيكمل بالباقي في هدوء. والعد بيبدأ من الأول كل يوم.', 'When a key reaches the limit you set, the assistant quietly goes on with the others. The count starts again each day.')}</T>{keys.data.map(k => <Cap key={k.id} k={k} done={() => keys.refetch()} />)}</> : null}
      <T w={700}>{t('آخر 7 أيام', 'The last 7 days')}</T>
      {d.tasks.length ? <><Card><T w={500}>{useText(add(d.tasks.map(x => x.used)))}</T></Card>
        {d.tasks.slice(0, 60).map((x, i) => <Card key={`${x.id}${i}`} onPress={() => (x.chat_id ? router.push({ pathname: '/chat/[id]', params: { id: x.chat_id } }) : router.push({ pathname: '/task/[id]', params: { id: x.id } }))}><T w={500} lines={1}>{x.title}</T><Row><T size={13} dim style={{ flex: 1 }}>{useText(x.used)}</T><T size={13} dim>{when(x.at)}</T></Row></Card>)}</>
        : <T dim>{t('لسه مفيش حاجة.', 'Nothing yet.')}</T>}
    </>}
  </Screen>
}
