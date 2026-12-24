import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi, uuidv7 } from '../lib/api'
import { getLang, t } from '../lib/i18n'

/** A room for each client or project, with its own chats, files, tasks and goals. */
export default function Spaces() {
  const c = useColors(), client = useQueryClient(), q = useApi<{ id: string; title: string; locked: number; work: number; files: number }[]>('/spaces'), [title, setTitle] = useState(''), [about, setAbout] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const make = async () => { setBusy(true); setError(''); try { const id = uuidv7(); await api('POST', '/spaces', { id, title: title.trim(), about: about.trim() }); setTitle(''); setAbout(''); await client.invalidateQueries({ queryKey: ['/spaces'] }); router.push(`/space/${id}`) } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('العملاء والمشاريع', 'Clients and projects')}>
    <Card label={t('الفواتير وعروض السعر', 'Invoices and quotes')} onPress={() => router.push('/bills')}><Row><Icon name="receipt" color={c.accent} /><View style={{ flex: 1 }}><T w={500}>{t('الفواتير وعروض السعر', 'Invoices and quotes')}</T><T size={13} dim>{t('مين دفع ومين متأخر', 'Who paid and who is late')}</T></View><Icon name={getLang() === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row></Card>
    <T dim>{t('كل عميل أو مشروع في مكان لوحده: محادثاته وملفاته ومهامه، والوكيل عارف تفاصيله من غير ما تعيدها.', 'Each client or project in its own place: chats, files and tasks, with details the agent already knows.')}</T>
    <Card style={{ gap: 12 }}><Field label={t('اسم العميل أو المشروع', 'Client or project name')} placeholder={t('مطعم الشرق', 'East Restaurant')} value={title} onChangeText={setTitle} maxLength={100} />
      <Field multiline label={t('تفاصيله (اختياري)', 'Its details (optional)')} placeholder={t('3 فروع في القاهرة، بيحب الشغل الرسمي، الميزانية 15 ألف في الشهر', '3 branches, likes a formal tone, $500 a month')} value={about} onChangeText={setAbout} maxLength={3000} />
      {error ? <Note bad text={error} /> : null}
      <Button icon="add" busy={busy} disabled={busy || !title.trim()} title={t('اعمل المساحة', 'Make the space')} onPress={make} /></Card>
    {q.isLoading ? <Skeleton rows={2} /> : q.data?.length ? q.data.map(s => <Card key={s.id} label={s.title} onPress={() => router.push(`/space/${s.id}`)}><Row><Icon name={s.locked ? 'lock-closed' : 'briefcase'} color={c.accent} /><View style={{ flex: 1 }}><T w={500}>{s.title}</T><T size={13} dim>{s.locked ? t('مقفولة', 'Locked') : t(`${s.work} شغل · ${s.files} ملف`, `${s.work} items · ${s.files} files`)}</T></View></Row></Card>)
      : <Empty icon="briefcase-outline" title={t('لسه مفيش مساحات', 'No spaces yet')} text={t('ابدأ بأول عميل أو مشروع من فوق.', 'Start with your first client or project above.')} />}
  </Screen>
}
