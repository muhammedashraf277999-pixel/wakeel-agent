import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Empty, Field, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, uuidv7, useApi } from '../lib/api'
import { t } from '../lib/i18n'

type P = { id: string; title: string; auto: number; closed: number; items: number; done: number; late: number; now: string | null }
export function Bar({ share }: { share: number }) { const c = useColors(); return <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ width: `${Math.round(share * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: c.accent }} /></View> }
/** Goals and projects: the agent plans them, and does them to the end by itself when asked to. */
export default function Projects() {
  const c = useColors(), client = useQueryClient(), q = useApi<P[]>('/projects', d => (d?.some(p => p.auto) ? 4000 : false)), [goal, setGoal] = useState(useLocalSearchParams<{ goal?: string }>().goal ?? ''), [auto, setAuto] = useState(1), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const start = async () => { setBusy(true); setError(''); try { const id = uuidv7(); await api('POST', '/projects', { id, goal: goal.trim(), auto: auto === 1, plan: auto !== 2 }); setGoal(''); await client.invalidateQueries({ queryKey: ['/projects'] }); router.push(`/project/${id}`) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('المشاريع والأهداف', 'Projects and goals')} footer={<Button icon={auto === 1 ? 'rocket' : 'list'} busy={busy} disabled={busy || goal.trim().length < 5} title={auto === 1 ? t('ابدأ ونفّذ لحد الآخر', 'Start and work to the end') : t('اعمل المشروع', 'Make the project')} onPress={start} />}>
    <Field multiline label={t('الهدف', 'Goal')} placeholder={t('عايز أفتح متجر أونلاين لهدوم أطفال بميزانية 20 ألف: دراسة سوق، ومنافسين، وخطة، وملف Excel بالميزانية', 'Open an online shop for kids clothes with $1,000: market, competitors, plan and a budget sheet')} value={goal} onChangeText={setGoal} maxLength={6000} />
    <Chips value={auto} onChange={setAuto} items={[{ v: 1, label: t('الوكيل ينفذه لوحده', 'The agent does it alone') }, { v: 0, label: t('يخطط وأنا أتابع', 'It plans, I follow') }, { v: 2, label: t('مشروع فاضي', 'An empty project') }]} />
    {auto === 1 ? <Note text={t('هيقسم الهدف لخطوات، وينفذها واحدة واحدة في الخلفية، ويراجع النتيجة في الآخر. لو النت أو الحصة خلصت بيكمل من مكانه. وأي إرسال أو مسح بيستنى موافقتك.', 'It cuts the goal into steps, does them one by one in the background and checks the result at the end. When the internet or the free share runs out it goes on from the same place. Anything that sends or deletes waits for your yes.')} /> : null}
    {error ? <Note bad text={error} /> : null}
    {!q.data ? <Skeleton rows={3} /> : q.data.map(p => <Card key={p.id} label={p.title} onPress={() => router.push(`/project/${p.id}`)} style={{ gap: 8 }}>
      <Row><T w={500} lines={2} style={{ flex: 1 }}>{p.title}</T><T size={13} color={p.closed || p.auto ? c.accent : c.dim}>{p.closed ? t('خلص', 'Finished') : p.auto ? t('الوكيل شغال', 'Working') : `${p.done}/${p.items}`}</T></Row>
      <Bar share={p.closed ? 1 : p.items ? p.done / p.items : 0} />
      {p.now ? <T size={13} dim lines={1}>{t('دلوقتي', 'Now')}: {p.now}</T> : null}{p.late && !p.closed ? <T size={13} color={c.warn}>{t(`${p.late} خطوة فات ميعادها`, `${p.late} overdue`)}</T> : null}</Card>)}
    {q.data && !q.data.length ? <Empty icon="flag-outline" title={t('لسه مفيش مشاريع', 'No projects yet')} text={t('اكتب هدف كبير فوق، والوكيل يقسمه ويمشي فيه.', 'Write a large goal above. The agent cuts it into steps and works on it.')} /> : null}
  </Screen>
}
