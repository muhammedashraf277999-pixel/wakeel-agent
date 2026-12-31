import { useState } from 'react'
import { Head, useAct } from '../components/care'
import { Act, Acts, Button, Card, Field, Note, Rise, Screen, T } from '../components/ui'
import { api } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

/** Signs of a scam in a message or a link, found by rules at once and with no key. The link is never opened. */
export default function Scam() {
  const { busy, error, act } = useAct(), [text, setText] = useState(''), [got, setGot] = useState<{ level: 'high' | 'some' | 'none'; text: string } | null>(null), lines = got?.text.split('\n') ?? []
  return <Screen back title={t('كاشف النصب', 'Scam check')}>
    {error ? <Note bad text={error} /> : null}
    <Rise><Card style={{ gap: 12 }}><Head icon="shield-half" title={t('الصق الرسالة أو الرابط', 'Paste the message or link')} sub={t('مش بفتح الرابط. بفحص اسمه وعمره والكلام اللي معاه، ومن غير ما حاجة تتبعت غير اسم الموقع.', 'The link is not opened. Its name, its age and the words are checked, and only the site name is looked up.')} />
      <Field multiline label={t('الرسالة أو العرض', 'The message or offer')} placeholder={t('مبروك كسبت... ادخل على الرابط ده', 'You have won... open this link')} value={text} onChangeText={v => { setText(v); setGot(null) }} maxLength={8000} />
      <Button icon="search" busy={busy === 'go'} disabled={!!busy || text.trim().length < 4} title={t('افحصها', 'Check it')} onPress={() => act('go', async () => { setGot(await api('POST', '/scam', { text: text.trim() })) })} /></Card></Rise>
    {got ? <Rise i={1}><Card style={{ gap: 10 }}><Head icon={got.level === 'high' ? 'warning' : got.level === 'some' ? 'alert-circle' : 'help-circle'} tone={got.level === 'high' ? 'bad' : got.level === 'some' ? 'warn' : 'soft'} title={lines[0].replace(/^\S+\s/, '')} />
      {lines.slice(1).map(l => <T key={l}>{l.replace(/^- /, '')}</T>)}
      <T size={14} dim>{got.level === 'none' ? t('اتأكد من الجهة نفسها برقمها الرسمي قبل ما تدفع أو تبعت أي بيانات.', 'Check with the company on its official number before you pay or send any details.') : t('ماتفتحش الرابط وماتدفعش. كلم الجهة على رقمها الرسمي اللي تجيبه انت. لو دفعت أو اديت كود: كلم البنك حالاً، وبلّغ مباحث الإنترنت على 108.', 'Do not open the link or pay. Call the company on a number you find yourself. If you already paid or gave a code, call your bank now, and in Egypt report it to 108.')}</T>
      <Acts><Act icon="chatbubbles-outline" title={t('اشرحلي وأتأكد إزاي', 'Explain, and how to be sure')} busy={busy === 'ask'} disabled={!!busy} onPress={() => act('ask', () => startChat(`الرسالة دي نصب ولا حقيقي؟ افحصها بـ scam_check وقولي أتأكد إزاي من الجهة الرسمية.\n\n${text.trim()}`, t('كاشف النصب', 'Scam check')))} /></Acts></Card></Rise> : null}
  </Screen>
}
