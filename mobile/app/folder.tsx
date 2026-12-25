import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'

type Folder = { can: boolean; name: string | null; auto: number; state: { at: number; error: string | null } | null; undo: { id: string; path: string; at: number; made: number }[] }
export default function FolderScreen() {
  const c = useColors(), client = useQueryClient(), d = useApi<Folder>('/folder', 10_000).data
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [days, setDays] = useState(7), [pw, setPw] = useState('')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const pick = () => act('pick', () => api('POST', '/folder/pick'))
  return <Screen copy back title={t('فولدر على الجهاز', 'A folder on this device')}>
    {error ? <Note bad text={error} /> : null}
    {!d ? <Skeleton rows={2} /> : <>
      <Card style={{ gap: 12 }}>{d.name ? <><Row><Icon name="folder-open" color={c.accent} /><T w={700} style={{ flex: 1 }}>{d.name}</T></Row><T dim>{t('الوكيل بيقرأ الملفات هنا، وأي تعديل أو حذف بيوريهولك الأول. الملفات السرية زي ‎.env والمفاتيح ممنوعة عليه.', 'The agent reads files here, and shows you every change or deletion first. Secret files such as .env and keys are off limits.')}</T>
        <Row><Button style={{ flex: 1 }} kind="soft" busy={busy === 'pick'} title={t('غيّره', 'Change')} onPress={pick} /><Button style={{ flex: 1 }} kind="bad" busy={busy === 'del'} title={t('اقفل الوصول', 'Stop access')} onPress={() => act('del', () => api('DELETE', '/folder'))} /></Row></>
        : <><T dim>{t('اختار فولدر واحد يشتغل عليه: يدوّر فيه، يلخص، يعدل، ويحلل ملفات اللوج. مش هيشوف أي حاجة براه.', 'Choose one folder to work in: search, summarize, edit and analyze logs. It sees nothing outside it.')}</T><Button icon="folder-open" busy={busy === 'pick'} title={t('اختار فولدر', 'Choose a folder')} onPress={pick} /></>}</Card>
      {d.name ? <><T w={700}>{t('نسخ احتياطي تلقائي', 'Automatic backup')}</T>
        <Card style={{ gap: 12 }}>{d.auto ? <><T>{t(`شغال كل ${d.auto === 1 ? 'يوم' : `${d.auto} أيام`} في الفولدر ده.`, `On, every ${d.auto === 1 ? 'day' : `${d.auto} days`}, into this folder.`)}</T>{d.state ? <T size={13} color={d.state.error ? c.bad : undefined} dim={!d.state.error}>{d.state.error ? `${t('آخر محاولة فشلت:', 'Last try failed:')} ${d.state.error}` : `${t('آخر نسخة سليمة:', 'Last good copy:')} ${when(d.state.at)}`}</T> : null}<Button kind="bad" busy={busy === 'auto'} title={t('وقّفه', 'Turn off')} onPress={() => act('auto', () => api('POST', '/autobackup', { days: 0 }))} /></>
          : <><T dim>{t('بيحفظ حسابك كله متشفر في الفولدر، ويفتح النسخة بعدها للتأكد إنها سليمة. بيحتفظ بآخر 5.', 'Saves your whole account encrypted into the folder, then opens the copy to make sure it is sound. Keeps the last 5.')}</T><Chips value={days} onChange={setDays} items={[{ v: 1, label: t('كل يوم', 'Daily') }, { v: 7, label: t('كل أسبوع', 'Weekly') }]} /><Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور للنسخ', 'Backup password')} hint={t('10 خانات على الأقل. من غيرها النسخة مش هتفتح.', 'At least 10 characters. The copy cannot be opened without it.')} value={pw} onChangeText={setPw} />
            <Button busy={busy === 'auto'} disabled={!!busy || pw.length < 10} title={t('شغّله', 'Turn on')} onPress={() => act('auto', async () => { await api('POST', '/autobackup', { days, password: pw }); setPw('') })} /></>}</Card>
        {d.undo.length ? <><T w={700}>{t('آخر التعديلات', 'Latest changes')}</T>{d.undo.map(u => <Card key={u.id} style={{ paddingVertical: 12 }}><Row><View style={{ flex: 1 }}><T w={500} lines={1}>{u.path}</T><T size={12} dim>{when(u.at)}</T></View><Button kind="soft" icon="arrow-undo" busy={busy === u.id} disabled={!!busy} title={u.made ? t('احذف الجديد', 'Remove it') : t('رجّع القديم', 'Undo')} onPress={() => act(u.id, () => api('POST', `/undo/${u.id}`))} /></Row></Card>)}</> : null}</> : null}</>}
  </Screen>
}
