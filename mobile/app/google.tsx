import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Button, Card, Field, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { api, useApi } from '../lib/api'
import { askCalendar } from '../lib/background'
import { t, when } from '../lib/i18n'

type Google = { mail: string | null; canMail: boolean; phoneCalendar: boolean | null; ical: boolean }
export default function GoogleScreen() {
  const q = useApi<Google>('/google'), client = useQueryClient(), d = q.data
  const [f, set] = useState({ user: '', pass: '', url: '' }), [busy, setBusy] = useState(''), [error, setError] = useState(''), [week, setWeek] = useState<{ title: string; at: number }[] | null>(null)
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const linked = d?.phoneCalendar || d?.ical
  return <Screen back title={t('Gmail وتقويم جوجل', 'Gmail and Google Calendar')}>
    {error ? <Note bad text={error} /> : null}
    {!d ? <Skeleton rows={2} /> : <>
      <T w={700}>Gmail</T>
      <Card style={{ gap: 12 }}>{d.mail ? <><T>{t('مربوط:', 'Linked:')} {d.mail}</T><T dim>{t('اطلب منه مثلاً: "لخص الإيميلات الجديدة" أو "رد على محمد وقوله تمام". هيوريك أي رسالة قبل ما يبعتها.', 'Ask for "summarize new email" or "tell Sam it is fine". You see every message before it is sent.')}</T><Button kind="bad" busy={busy === 'mail'} title={t('فك الربط', 'Unlink')} onPress={() => act('mail', () => api('DELETE', '/google/mail'))} /></>
        : <><T dim>{t('1. فعّل التحقق بخطوتين في حساب جوجل.\n2. اعمل "كلمة مرور تطبيقات" من الزرار ده.\n3. انسخ الـ 16 حرف وحطهم هنا. تقدر تلغيها من حساب جوجل في أي وقت.', '1. Turn on 2-Step Verification in your Google account.\n2. Create an "app password" with this button.\n3. Paste its 16 letters here. You can cancel it from your Google account at any time.')}</T>
          <Button kind="soft" icon="open-outline" title={t('افتح كلمات مرور التطبيقات', 'Open app passwords')} onPress={() => { Linking.openURL('https://myaccount.google.com/apppasswords') }} />
          <Field ltr autoCapitalize="none" keyboardType="email-address" label={t('إيميل Gmail', 'Gmail address')} placeholder="name@gmail.com" value={f.user} onChangeText={user => set({ ...f, user })} />
          <Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور التطبيقات', 'App password')} placeholder="xxxx xxxx xxxx xxxx" value={f.pass} onChangeText={pass => set({ ...f, pass })} />
          <Button busy={busy === 'mail'} disabled={!!busy || !f.user.trim() || !f.pass.trim()} title={t('اربط Gmail', 'Link Gmail')} onPress={() => act('mail', async () => { await api('POST', '/google/mail', { user: f.user, pass: f.pass }); set({ ...f, pass: '' }) })} /></>}</Card>
      <T w={700}>{t('تقويم جوجل', 'Google Calendar')}</T>
      <Card style={{ gap: 12 }}>{d.phoneCalendar !== null ? d.phoneCalendar ? <T>{t('شغال: بيقرأ تقويم الموبايل ويضيف عليه، وجوجل بيزامنه لوحده.', 'On: reads and adds to the phone\u2019s calendar, which Google syncs by itself.')}</T>
        : <><T dim>{t('بيستخدم تقويم الموبايل المربوط بحساب جوجل. محتاج إذنك علشان يقرأ مواعيدك ويضيف اللي تطلبه.', 'Uses the phone calendar linked to your Google account. It needs your permission to read events and add the ones you ask for.')}</T><Button busy={busy === 'cal'} icon="calendar" title={t('اسمح بالتقويم', 'Allow the calendar')} onPress={() => act('cal', askCalendar)} /></>
        : d.ical ? <><T>{t('مربوط للقراءة. الإضافة متاحة من نسخة الموبايل.', 'Linked for reading. Adding events works in the phone version.')}</T><Button kind="bad" busy={busy === 'cal'} title={t('فك الربط', 'Unlink')} onPress={() => act('cal', () => api('POST', '/google/ical', { url: null }))} /></>
          : <><T dim>{t('من تقويم جوجل: الإعدادات، اختار التقويم، وانسخ "العنوان السري بتنسيق iCal".', 'In Google Calendar: Settings, choose the calendar, and copy "Secret address in iCal format".')}</T><Button kind="soft" icon="open-outline" title={t('افتح إعدادات التقويم', 'Open calendar settings')} onPress={() => { Linking.openURL('https://calendar.google.com/calendar/r/settings') }} />
            <Field ltr secureTextEntry autoCapitalize="none" label={t('العنوان السري', 'Secret address')} placeholder="https://calendar.google.com/calendar/ical/..." value={f.url} onChangeText={url => set({ ...f, url })} />
            <Button busy={busy === 'cal'} disabled={!!busy || !f.url.trim()} title={t('اربط التقويم', 'Link calendar')} onPress={() => act('cal', async () => { await api('POST', '/google/ical', { url: f.url.trim() }); set({ ...f, url: '' }) })} /></>}
        {linked ? <Button kind="soft" busy={busy === 'week'} title={t('اعرض الأسبوع الجاي', 'Show the next week')} onPress={() => act('week', async () => setWeek(await api('POST', '/google/week')))} /> : null}
        {week ? week.length ? week.map((e, i) => <Row key={i}><T style={{ flex: 1 }}>{e.title}</T><T size={13} dim>{when(e.at)}</T></Row>) : <T dim>{t('مفيش مواعيد الأسبوع ده', 'Nothing this week')}</T> : null}</Card></>}
  </Screen>
}
