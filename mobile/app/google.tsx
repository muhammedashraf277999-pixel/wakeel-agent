import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Button, Card, Field, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { api, useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { askCalendar } from '../lib/background'
import { t, when } from '../lib/i18n'
import { router } from 'expo-router'
import { uuidv7 } from '../lib/api'

type Google = { mail: string | null; undo: { id: string; title: string; at: number }[]; canMail: boolean; phoneCalendar: boolean | null; ical: boolean }
export default function GoogleScreen() {
  const q = useApi<Google>('/google'), client = useQueryClient(), d = q.data
  const [f, set] = useState({ user: '', pass: '', url: '', drop: '' }), [done, setDone] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState(''), [week, setWeek] = useState<{ title: string; at: number }[] | null>(null)
  const [daily] = useState(uuidv7), SUM = t('لخص إيميلاتي الجديدة: هات بـ search_email غير المقروء من آخر يومين واقرا المهم منه. رتبهم: محتاج رد أو فعل مني (والمطلوب وآخر ميعاد)، وللعلم، وإعلانات في سطر واحد. ونبهني لأي رسالة شكلها نصب.', 'Sum up my new email: get the unread of the last two days with search_email and read what matters. Sort them: needs my reply or action (what and by when), for information, and adverts in one line. Warn me of any message that looks like a scam.')
  const act = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } setBusy('') }
  const linked = d?.phoneCalendar || d?.ical
  return <Screen copy back title={t('Gmail وتقويم جوجل', 'Gmail and Google Calendar')}>
    {error ? <Note bad text={error} /> : null}
    {!d ? <Skeleton rows={2} /> : <>
      <T w={700}>Gmail</T>
      <Card style={{ gap: 12 }}>{d.mail ? <><T>{t('مربوط:', 'Linked:')} {d.mail}</T><T dim>{t('اطلب منه مثلاً: "لخص الإيميلات الجديدة" أو "رد على محمد وقوله تمام". هيوريك أي رسالة قبل ما يبعتها.', 'Ask for "summarize new email" or "tell Sam it is fine". You see every message before it is sent.')}</T><Button icon="mail-unread" busy={busy === 'new'} disabled={!!busy} title={t('لخص الجديد', 'Sum up what is new')} onPress={() => act('new', () => startChat(SUM, t('ملخص الإيميل', 'Mail summary')))} />
          <Button kind="soft" icon="create" busy={busy === 'draft'} disabled={!!busy} title={t('جهّز ردود في المسودات', 'Prepare replies in Drafts')} onPress={() => act('draft', () => startChat(t('شوف إيميلات آخر 3 أيام اللي محتاجة رد مني بـ search_email واقراها. اكتب رد مناسب لكل واحدة مهمة (لحد 5) وحطه في المسودات بـ draft_email، وما تبعتش حاجة. الناقص سيبه [كمّل هنا]. وبعدها قول لي: الرسالة من مين، وعايز إيه، والرد اللي جهزته.', 'Find the emails of the last 3 days that need my reply with search_email and read them. Write a fitting reply to each important one (up to 5) and put it in Drafts with draft_email. Send nothing. Leave [fill in] where something is missing. Then tell me who wrote, what they want and the reply you prepared.'), t('ردود جاهزة', 'Prepared replies')))} />
          <Button kind="soft" icon="alarm" busy={busy === 'daily'} disabled={!!busy} title={t('ملخص كل يوم 8 الصبح', 'A summary every day at 8')} onPress={() => act('daily', async () => { await api('POST', '/tasks', { id: daily, title: t('ملخص الإيميل والمواعيد', 'Mail and calendar summary'), prompt: `${SUM}\n${t('وفي الآخر مواعيد النهارده من التقويم لو متاح، ونبهني لو إيميل فيه ميعاد مش متسجل.', 'End with today\u2019s events from the calendar if it is linked, and tell me if an email has an appointment that is not saved.')}`, cron: '0 8 * * *' }); router.push(`/task/${daily}`) })} />
          <Button kind="bad" busy={busy === 'mail'} title={t('فك الربط', 'Unlink')} onPress={() => act('mail', () => api('DELETE', '/google/mail'))} /></>
        : <><T dim>{t('1. فعّل التحقق بخطوتين في حساب جوجل.\n2. اعمل "كلمة مرور تطبيقات" من الزرار ده.\n3. انسخ الـ 16 حرف وحطهم هنا. تقدر تلغيها من حساب جوجل في أي وقت.', '1. Turn on 2-Step Verification in your Google account.\n2. Create an "app password" with this button.\n3. Paste its 16 letters here. You can cancel it from your Google account at any time.')}</T>
          <Button kind="soft" icon="open-outline" title={t('افتح كلمات مرور التطبيقات', 'Open app passwords')} onPress={() => { Linking.openURL('https://myaccount.google.com/apppasswords') }} />
          <Field ltr autoCapitalize="none" keyboardType="email-address" label={t('إيميل Gmail', 'Gmail address')} placeholder="name@gmail.com" value={f.user} onChangeText={user => set({ ...f, user })} />
          <Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور التطبيقات', 'App password')} placeholder="xxxx xxxx xxxx xxxx" value={f.pass} onChangeText={pass => set({ ...f, pass })} />
          <Button busy={busy === 'mail'} disabled={!!busy || !f.user.trim() || !f.pass.trim()} title={t('اربط Gmail', 'Link Gmail')} onPress={() => act('mail', async () => { await api('POST', '/google/mail', { user: f.user, pass: f.pass }); set({ ...f, pass: '' }) })} /></>}</Card>
      {d.mail ? <><T w={700}>{t('تنظيف وترتيب', 'Clean and sort')}</T>
        <Card style={{ gap: 12 }}><T dim>{t('هيعرض عليك الفولدرات وعدد الإيميلات وعينة منهم، ومش هيغير حاجة قبل موافقتك.', 'You see the folders, the number of emails and a sample first. Nothing changes before you agree.')}</T>
          <Button icon="folder-open" busy={busy === 'sort'} disabled={!!busy} title={t('رتب كل الإيميلات في فولدرات', 'Sort all mail into folders')} onPress={() => act('sort', () => startChat(t('رتب كل إيميلات Gmail بتاعتي، القديمة والجديدة، في فولدرات: شوف mail_overview الأول، وبعدها اقترح التقسيمة بـ sort_email.', 'Sort all my Gmail, old and new, into folders: look at mail_overview first, then propose the folders with sort_email.'), t('ترتيب الإيميل', 'Sort my mail')))} />
          <Field label={t('عايز تحذف إيه؟', 'What do you want to delete?')} placeholder={t('إعلانات أقدم من 6 شهور', 'Adverts older than 6 months')} value={f.drop} maxLength={300} onChangeText={drop => set({ ...f, drop })} />
          <Button kind="soft" icon="trash" busy={busy === 'drop'} disabled={!!busy || !f.drop.trim()} title={t('اعرضهم عليا قبل الحذف', 'Show them before deleting')} onPress={() => act('drop', () => startChat(`${t('احذف من إيميلات Gmail بتاعتي بـ delete_email', 'Delete from my Gmail with delete_email')}: ${f.drop.trim()}`, t('حذف إيميلات', 'Delete mail')))} />
          <T size={13} dim>{t('الحذف بينقل لسلة مهملات Gmail، وجوجل بيمسحها نهائياً بعد 30 يوم.', 'Deleted mail goes to the Gmail trash, which Google empties after 30 days.')}</T>
          {done ? <Note text={done} /> : null}
          {d.undo.map(u => <Row key={u.id}><T style={{ flex: 1 }}>{u.title}{'\n'}<T size={13} dim>{when(u.at)}</T></T><Button kind="soft" icon="arrow-undo" busy={busy === u.id} disabled={!!busy} title={t('تراجع', 'Undo')} onPress={() => act(u.id, async () => setDone((await api<{ text: string }>('POST', '/google/mail/undo', { id: u.id })).text))} /></Row>)}
        </Card></> : null}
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
