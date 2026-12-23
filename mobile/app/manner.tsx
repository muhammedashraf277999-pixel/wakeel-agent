import { router } from 'expo-router'
import { useState } from 'react'
import { Card, Chips, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { add, UsedLine, useText, type Used } from '../components/used'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

/** How it works on big and important things, and what the last week used of the keys. */
export default function Manner() {
  const q = useApi<{ plan: boolean; second: boolean; meaning: boolean; maker: string | null; tasks: { id: string; title: string; chat_id: string | null; at: number; used: Used }[] }>('/manner'), d = q.data, [error, setError] = useState('')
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
      <T w={700}>{t('استهلاك آخر 7 أيام', 'Used in the last 7 days')}</T>
      {d.tasks.length ? <><Card><UsedLine used={add(d.tasks.map(x => x.used))} /></Card>
        {d.tasks.slice(0, 60).map((x, i) => <Card key={`${x.id}${i}`} onPress={() => (x.chat_id ? router.push({ pathname: '/chat/[id]', params: { id: x.chat_id } }) : router.push({ pathname: '/task/[id]', params: { id: x.id } }))}><T w={500} lines={1}>{x.title}</T><Row><T size={13} dim style={{ flex: 1 }}>{useText(x.used)}</T><T size={13} dim>{when(x.at)}</T></Row></Card>)}</>
        : <T dim>{t('لسه مفيش استهلاك.', 'Nothing used yet.')}</T>}
      <T dim size={13}>{t('العدد من المزود نفسه، ولو ما قالهوش بيبقى تقريبي.', 'The count comes from the provider, and is an estimate when it gives none.')}</T>
    </>}
  </Screen>
}
