import { useState } from 'react'
import { Linking } from 'react-native'
import { Button, Card, Field, Note, Row, Screen, T } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'

export default function Images() {
  const me = useApi<{ images: { cloudflare: boolean; public: boolean } }>('/me'), on = me.data?.images
  const [account, setAccount] = useState(''), [token, setToken] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const act = async (body: object) => { setBusy(true); setError(''); try { await api('POST', '/images', body); setAccount(''); setToken(''); await me.refetch() } catch (e) { setError((e as Error).message) } setBusy(false) }
  return <Screen back title={t('إنشاء الصور', 'Making pictures')}>
    <Card style={{ gap: 12 }}><T w={700}>{t('Cloudflare بحسابك (الأفضل)', 'Your Cloudflare account (best)')}</T>
      <T dim>{t('مجاني، من غير علامة مائية وأدق في فهم الوصف: حوالي 90 صورة في اليوم حسب حصتهم الحالية. على الخطة المجانية لما الحصة تخلص بيقف ومابيسحبش فلوس.', 'Free, no watermark, and follows the description better: about 90 pictures a day at their current allowance. On the free plan it stops at the limit and never charges.')}</T>
      {on?.cloudflare ? <><Note text={t('متوصل وجاهز.', 'Connected and ready.')} /><Button kind="bad" busy={busy} title={t('افصله', 'Disconnect')} onPress={() => act({ off: 'cloudflare' })} /></> : <>
        <T size={14}>{t('1. اعمل حساب مجاني وافتح Workers AI، واضغط Use REST API.\n2. اضغط Create a Workers AI API Token وانسخ المفتاح.\n3. انسخ Account ID من نفس الصفحة.', '1. Create a free account, open Workers AI and press Use REST API.\n2. Press Create a Workers AI API Token and copy it.\n3. Copy the Account ID from the same page.')}</T>
        <Field ltr autoCapitalize="none" label="Account ID" value={account} onChangeText={setAccount} maxLength={60} />
        <Field ltr secureTextEntry autoCapitalize="none" label={t('المفتاح (API Token)', 'API Token')} value={token} onChangeText={setToken} maxLength={300} />
        <Row><Button style={{ flex: 1 }} kind="soft" title={t('افتح Cloudflare', 'Open Cloudflare')} onPress={() => { Linking.openURL('https://dash.cloudflare.com/?to=/:account/ai/workers-ai') }} /><Button style={{ flex: 1 }} busy={busy} disabled={!account.trim() || !token.trim()} title={t('جرّب واحفظ', 'Test and save')} onPress={() => act({ account, token })} /></Row></>}</Card>
    <Card style={{ gap: 12 }}><T w={700}>{t('من غير مفتاح (Pollinations)', 'Without a key (Pollinations)')}</T>
      <T dim>{t('مجاني على طول، بس أبطأ: صورة كل 45 ثانية وبمقاس أصغر وعليها علامة الموقع. وصف الصورة بيتبعت لموقع عام، والصورة ممكن يشوفها أي حد معاه رابطها. الوكيل هيستأذنك أول مرة.', 'Free right away but slower: one smaller picture every 45 seconds, with the site\'s mark on it. The description goes to a public site, and anyone with the address can see the picture. The agent asks you the first time.')}</T>
      {on?.public ? <Button kind="bad" busy={busy} title={t('الغي موافقتي', 'Withdraw my permission')} onPress={() => act({ off: 'image_public' })} /> : null}</Card>
    {error ? <Note bad text={error} /> : null}
  </Screen>
}
