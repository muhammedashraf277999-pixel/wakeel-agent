import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Choose } from '../components/free'
import { Button, Card, Field, Note, Screen, Skeleton, T, useSecret } from '../components/ui'
import { api, useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'
import { copyText } from '../lib/transfer'

/** Notion and Google Drive, each linked by the person's own hand with something they can cancel at any time. */
export default function Services() {
  const client = useQueryClient(), q = useApi<{ notion: string | null; drive: boolean }>('/services'), d = q.data, [token, setToken] = useState(''), [url, setUrl] = useState(''), [ask, setAsk] = useState({ notion: '', drive: '' }), [code, setCode] = useState(''), [file, setFile] = useState<string[]>([]), [busy, setBusy] = useState(''), [error, setError] = useState(''), [said, setSaid] = useState('')
  useSecret(!!code)
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); setSaid(''); try { await fn(); await client.invalidateQueries({ queryKey: ['/services'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  const find = (k: 'notion' | 'drive', name: string) => <><Field label={t(`عايز إيه من ${name}؟`, `What do you need from ${name}?`)} placeholder={k === 'notion' ? t('لخص صفحة خطة التسويق', 'Sum up the marketing plan page') : t('هات ملف الميزانية وقول أكبر 3 بنود', 'Find the budget file and name its three largest items')} value={ask[k]} onChangeText={v => setAsk({ ...ask, [k]: v })} maxLength={1000} />
    <Button icon="arrow-up" busy={busy === `${k}ask`} disabled={!!busy || ask[k].trim().length < 3} title={t('اطلب', 'Ask')} onPress={act(`${k}ask`, () => startChat(`${ask[k].trim()}\n\n${t(`(من ${name})`, `(from ${name})`)}`, ask[k].trim()))} /></>
  const off = (k: 'notion' | 'drive') => <Button kind="bad" busy={busy === k} disabled={!!busy} title={t('فك الربط', 'Unlink')} onPress={act(k, () => api('DELETE', `/services/${k}`))} />
  return <Screen copy back title={t('Notion وGoogle Drive', 'Notion and Google Drive')}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : said ? <Note text={said} /> : null}
    {!d ? q.error ? null : <Skeleton rows={2} /> : <>
      <T w={700}>Notion</T>
      <Card style={{ gap: 12 }}>{d.notion ? <><T>{t('مربوط:', 'Linked:')} {d.notion}</T><T dim size={14}>{t('بيشوف الصفحات اللي شاركتها معاه بس، وبيسألك قبل أي إضافة أو تعديل أو مسح. ينشئ مهام وصفحات وجداول، ويعدلها وينقلها ويمسحها ويرجّعها ويكتب تعليقات. قوله مثلاً: "أنشئ مهمة في نوشن: مكالمة العميل، ونبهني بكرة 5 العصر" أو "امسح مهمة مكالمة العميل من نوشن".', 'It sees only the pages you shared with it, and asks before it adds, changes or deletes anything. It makes tasks, pages and tables, changes, moves, deletes and restores them, and writes comments. Try: "Create a Notion task: call the client, and alert me tomorrow at 5 pm" or "Delete the task call the client from Notion".')}</T>{find('notion', 'Notion')}<Button kind="soft" icon="trash-outline" title={t('امسح مهام من نوشن', 'Delete Notion tasks')} onPress={() => router.push('/notion')} />{off('notion')}</>
        : <><T dim>{t('1. افتح صفحة الربط، ودوس New connection واكتب اسم، واختار API token، وبعدها Create connection. لازم تكون صاحب مساحة العمل.\n2. من Configuration علّم على Read content وUpdate content وInsert content، ولو عايز التعليقات وأسماء الناس علّم كمان على Read comments وInsert comments وRead user information، واحفظ، وانسخ API token وحطه هنا.\n3. من Content access دوس Edit access واختار جدول المهام والصفحات اللي عايزه يشوفها.', '1. Open the page below, press New connection, give it a name, choose API token, then Create connection. You must own the workspace.\n2. Under Configuration tick Read, Update and Insert content, and also Read comments, Insert comments and Read user information if you want comments and people, save, then copy the API token and paste it here.\n3. Under Content access press Edit access and choose the tasks table and the pages it may see.')}</T>
          <Button kind="soft" icon="open-outline" title={t('افتح صفحة الربط', 'Open the connections page')} onPress={() => { Linking.openURL('https://app.notion.com/developers/connections') }} />
          <Field ltr secureTextEntry autoCapitalize="none" label={t('مفتاح Notion', 'Notion token')} value={token} onChangeText={setToken} maxLength={200} />
          <Button busy={busy === 'notion'} disabled={!!busy || !token.trim()} title={t('اربط Notion', 'Link Notion')} onPress={act('notion', async () => { await api('POST', '/services/notion', { token }); setToken('') })} /></>}</Card>
      <T w={700}>Google Drive</T>
      <Card style={{ gap: 12 }}>{d.drive ? <><T>{t('مربوط بحسابك.', 'Linked to your account.')}</T><T dim size={14}>{t('بيدور ويقرا ويحفظ ملفات جديدة بس. ما يقدرش يمسح ولا يعدل ولا يشارك.', 'It finds, reads and saves new files only. It cannot delete, change or share.')}</T>{find('drive', 'Google Drive')}
          <T w={500}>{t('احفظ ملف من التطبيق على Drive', 'Save a file of the app to Drive')}</T><Choose ends={/./} value={file} onChange={setFile} />
          {file.length ? <Button kind="soft" icon="cloud-upload-outline" busy={busy === 'save'} disabled={!!busy} title={t('احفظه على Drive', 'Save it to Drive')} onPress={act('save', async () => { setSaid((await api<{ text: string }>('POST', '/services/drive/save', { file: file[0] })).text); setFile([]) })} /> : null}{off('drive')}</>
        : <><T dim>{t('الربط بيتم بسكريبت صغير جوه حسابك إنت، فمفيش طرف تالت بيشوف ملفاتك. أسهل من الكمبيوتر، ومرة واحدة بس:\n1. انسخ الكود من الزرار ده.\n2. افتح Apps Script واعمل New project، وامسح اللي فيه والصق الكود واحفظ.\n3. Deploy، بعدها New deployment، والنوع Web app. خلي Execute as: Me، وWho has access: Anyone، ودوس Deploy ووافق على الإذن لحسابك.\n4. انسخ الرابط اللي آخره exec وحطه هنا.', 'The link is a small script inside your own account, so no third party sees your files. It is easier on a computer, and done once:\n1. Copy the code with this button.\n2. Open Apps Script, make a new project, replace what is there with the code and save.\n3. Deploy, New deployment, of type Web app. Execute as: Me. Who has access: Anyone. Press Deploy and allow it for your account.\n4. Copy the address that ends in exec and paste it here.')}</T>
          <T size={13} dim>{t('الكود فيه رقم سري خاص بيك، ومن غيره الرابط ما بيردش على حد. ما تبعتش الكود ولا الرابط لحد. ممكن جوجل تقول إن السكريبت مش متراجع لأنه بتاعك إنت.', 'The code holds a secret of yours, without which the address answers no one. Do not share the code or the address. Google may say the script is not verified, since it is your own.')}</T>
          <Button kind="soft" icon="copy-outline" busy={busy === 'code'} disabled={!!busy} title={t('انسخ الكود', 'Copy the code')} onPress={act('code', async () => { const r = await api<{ code: string }>('POST', '/services/drive/code', {}); setCode(r.code); await copyText(r.code); setSaid(t('الكود جاهز للصق.', 'The code is ready to paste.')) })} />
          {code ? <T selectable size={12} dim lines={6} style={{ direction: 'ltr', textAlign: 'left' }}>{code}</T> : null}
          <Button kind="soft" icon="open-outline" title={t('افتح Apps Script', 'Open Apps Script')} onPress={() => { Linking.openURL('https://script.google.com/home') }} />
          <Field ltr secureTextEntry autoCapitalize="none" label={t('رابط السكريبت', 'Address of the script')} placeholder="https://script.google.com/macros/s/.../exec" value={url} onChangeText={setUrl} maxLength={300} />
          <Button busy={busy === 'drive'} disabled={!!busy || !url.trim()} title={t('اربط Drive', 'Link Drive')} onPress={act('drive', async () => { await api('POST', '/services/drive', { url }); setUrl(''); setCode('') })} /></>}</Card></>}
  </Screen>
}
