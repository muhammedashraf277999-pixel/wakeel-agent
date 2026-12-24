import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Chips, Field, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { add, UsedLine, useText, type Used } from '../components/used'
import { View } from 'react-native'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Key = { id: string; name: string; calls: number; tokens: number; cap: number | null }
/** The person's own limit for a key: a word near it and another when it is reached. Nothing stops by itself. */
function Cap({ k, done }: { k: Key; done: () => Promise<unknown> }) {
  const [v, setV] = useState(k.cap ? String(k.cap) : ''), [busy, setBusy] = useState(false), [error, setError] = useState(''), n = Number(v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))), good = !v.trim() || Number.isInteger(n) && n > 0 && n <= 1_000_000, same = (v.trim() ? n : null) === k.cap
  const save = async () => { setBusy(true); setError(''); try { await api('POST', `/keys/${k.id}/cap`, { cap: v.trim() ? n : null }); await done() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Card style={{ gap: 10 }}><Row><T w={500} style={{ flex: 1 }}>{k.name}</T><T size={13} dim>{k.cap ? t(`${k.calls} من ${k.cap} النهارده`, `${k.calls} of ${k.cap} today`) : t(`${k.calls} طلب النهارده`, `${k.calls} requests today`)}</T></Row>
    <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field ltr label={t('نبهني عند كام طلب في اليوم', 'Warn me at this many requests a day')} placeholder={t('من غير حد', 'No limit')} keyboardType="number-pad" value={v} onChangeText={setV} maxLength={7} /></View><Button kind="soft" busy={busy} disabled={busy || !good || same} title={t('احفظ', 'Save')} onPress={save} /></Row>{error ? <Note bad text={error} /> : null}</Card>
}
/** How it works on big and important things, and what the last week used of the keys. */
export default function Manner() {
  const q = useApi<{ plan: boolean; second: boolean; meaning: boolean; maker: string | null; tasks: { id: string; title: string; chat_id: string | null; at: number; used: Used }[] }>('/manner'), d = q.data, keys = useApi<Key[]>('/keys', 15_000), [error, setError] = useState('')
  const set = async (b: { plan?: boolean; second?: boolean; meaning?: boolean }) => { setError(''); try { await api('POST', '/manner', { plan: d!.plan, second: d!.second, meaning: d!.meaning, ...b }); await q.refetch() } catch (e) { setError((e as Error).message) } }
  return <Screen back title={t('طريقة الشغل والاستهلاك', 'Way of working and usage')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : null}
    {!d ? q.error ? null : <Skeleton rows={3} /> : <>
      <T w={700}>{t('المهام الكبيرة', 'Big tasks')}</T>
      <T dim size={14}>{t('يسألك سؤالين أو تلاتة ويوريك الخطة تعدلها، وبعدها يبدأ. لو مستعجل اكتب في الطلب "على طول".', 'It asks two or three questions and shows a plan you can change, then starts. In a hurry, write "right away" in the request.')}</T>
      <Chips value={d.plan ? 1 : 0} onChange={v => set({ plan: !!v })} items={[{ v: 1, label: t('اسألني الأول', 'Ask me first') }, { v: 0, label: t('ابدأ على طول', 'Start at once') }]} />
      <T w={700}>{t('الحاجات المهمة', 'Important things')}</T>
      <T dim size={14}>{t('الصحة والقانون والفلوس، أو لما تقول إنها مهمة: موديل تاني يجاوب لوحده ويقارن بين الردين. بياخد طلبين زيادة من مفاتيحك.', 'Health, law and money, or when you say it matters: another model answers by itself and the two are compared. It takes two more requests of your keys.')}</T>
      <Chips value={d.second ? 1 : 0} onChange={v => set({ second: !!v })} items={[{ v: 1, label: t('رأي موديلين', 'Two models') }, { v: 0, label: t('موديل واحد', 'One model') }]} />
      <T w={700}>{t('البحث بالمعنى في ملفاتك', 'Search your files by meaning')}</T>
      <T dim size={14}>{d.maker ? t(`يلاقي الجزء المطلوب حتى لو مكتوب بكلام مختلف عن سؤالك. لما تشغله، نص ملفاتك بيتبعت لـ ${d.maker} بمفتاحك. وهو مقفول البحث بيفضل بالكلمات على جهازك.`, `Finds the passage even when it uses other words than yours. While on, the text of your files goes to ${d.maker} with your key. While off, the search is by words, on your device.`) : t('يلاقي الجزء المطلوب حتى لو مكتوب بكلام مختلف. محتاج مفتاح Gemini أو Cohere.', 'Finds the passage even when it uses other words. It needs a Gemini or Cohere key.')}</T>
      {d.maker || d.meaning ? <Chips value={d.meaning ? 1 : 0} onChange={v => set({ meaning: !!v })} items={[{ v: 0, label: t('بالكلمات بس', 'By words only') }, { v: 1, label: t('بالمعنى كمان', 'By meaning too') }]} /> : null}
      {keys.data?.length ? <><T w={700}>{t('حد كل مفتاح', 'A limit for each key')}</T><T dim size={14}>{t('هيجيلك تنبيه عند 80% من الحد ولما توصله. تنبيه بس، والشغل ما بيقفش.', 'You get a warning at 80% of the limit and when it is reached. It only warns; the work goes on.')}</T>{keys.data.map(k => <Cap key={k.id} k={k} done={() => keys.refetch()} />)}</> : null}
      <T w={700}>{t('استهلاك آخر 7 أيام', 'Used in the last 7 days')}</T>
      {d.tasks.length ? <><Card><UsedLine used={add(d.tasks.map(x => x.used))} /></Card>
        {d.tasks.slice(0, 60).map((x, i) => <Card key={`${x.id}${i}`} onPress={() => (x.chat_id ? router.push({ pathname: '/chat/[id]', params: { id: x.chat_id } }) : router.push({ pathname: '/task/[id]', params: { id: x.id } }))}><T w={500} lines={1}>{x.title}</T><Row><T size={13} dim style={{ flex: 1 }}>{useText(x.used)}</T><T size={13} dim>{when(x.at)}</T></Row></Card>)}</>
        : <T dim>{t('لسه مفيش استهلاك.', 'Nothing used yet.')}</T>}
      <T dim size={13}>{t('العدد من المزود نفسه، ولو ما قالهوش بيبقى تقريبي.', 'The count comes from the provider, and is an estimate when it gives none.')}</T>
    </>}
  </Screen>
}
