import { useState } from 'react'
import { Switch, View } from 'react-native'
import { Bin, Head, useAct } from '../components/care'
import { Choose } from '../components/free'
import { Act, Acts, Button, Card, Chips, Field, More, Note, Rise, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'

/** Learns how the person writes from their own messages, kept on this device, and writes their messages that way. */
export default function Style() {
  const c = useColors(), q = useApi<{ on: boolean; samples: string[]; about: string }>('/style'), d = q.data, { busy, error, ok, act } = useAct(), [text, setText] = useState(''), [file, setFile] = useState(''), [who, setWho] = useState<{ who: string; n: number }[]>([]), [say, setSay] = useState('')
  return <Screen back title={t('يكتب بأسلوبك', 'Writes like you')} onRefresh={() => q.refetch()}>
    {error || q.error ? <Note bad text={error || q.error!.message} /> : ok ? <Note good text={ok} /> : null}
    {!d ? q.error ? null : <Skeleton rows={3} /> : <>
      {d.samples.length ? <Rise><Card style={{ gap: 12 }}><Head icon="create" title={t(`متعلم من ${d.samples.length} رسالة`, `Learned from ${d.samples.length} messages`)} sub={t('أي رسالة أو رد أو بوست أكتبهولك هيطلع بكلامك.', 'Any message, reply or post I write for you comes out in your words.')}><Switch accessibilityLabel={t('اكتب بأسلوبي', 'Write in my style')} value={d.on} disabled={!!busy} onValueChange={on => act('on', () => api('PATCH', '/style', { on }))} trackColor={{ true: c.accent, false: c.line }} /></Head>
        {d.about ? <T size={14} dim>{d.about}</T> : null}
        <Field multiline label={t('جرّبه', 'Try it')} placeholder={t('رسالة للعميل إن التسليم هيتأخر يومين', 'Tell a client the delivery is two days late')} value={say} onChangeText={setSay} maxLength={2000} />
        <Button icon="sparkles" busy={busy === 'try'} disabled={!!busy || say.trim().length < 3} title={t('اكتبها بأسلوبي', 'Write it my way')} onPress={() => act('try', () => startChat(`اكتب بأسلوبي: ${say.trim()}`, say.trim()))} /></Card></Rise> : null}
      <Rise i={1}><Card style={{ gap: 12 }}><Head icon="chatbubbles" title={d.samples.length ? t('علّمه أكتر', 'Teach it more') : t('علّمه أسلوبك', 'Teach it your style')} sub={t('10 رسايل عادية بتكفي. أي رسالة فيها لينك أو رقم سري بتتشال لوحدها.', 'Ten ordinary messages are enough. Any with links or codes are left out by themselves.')} />
        <Field multiline label={t('الصق رسايل كتبتها، كل واحدة في سطر', 'Paste messages you wrote, one on each line')} value={text} onChangeText={setText} maxLength={20_000} />
        <Button icon="checkmark" busy={busy === 'text'} disabled={!!busy || text.trim().length < 12} title={t('اتعلم منها', 'Learn from them')} onPress={() => act('text', async () => { const r = await api<{ text: string }>('POST', '/style/learn', { text }); setText(''); return r })} />
        <More title={t('أو من محادثة واتساب', 'Or from a WhatsApp chat')}><T size={14} dim>{t('من المحادثة: القايمة، المزيد، تصدير الدردشة من غير وسائط، واختار وكيلي. وبعدها اختار الملف هنا.', 'In the chat: menu, more, export chat without media, choose Wakeel. Then pick the file here.')}</T>
          <Choose ends={/\.(txt|zip)$/i} value={file ? [file] : []} onChange={l => { setFile(l[0] ?? ''); setWho([]); if (l[0]) void act('who', async () => { setWho(await api('POST', '/style/people', { file: l[0] })) }) }} />
          {who.length ? <View style={{ gap: 8 }}><T w={500} size={14}>{t('انت مين فيهم؟', 'Which one are you?')}</T><Chips value="" onChange={w => act('learn', async () => { const r = await api<{ text: string }>('POST', '/style/learn', { file, who: w }); setWho([]); setFile(''); return r })} items={who.slice(0, 12).map(p => ({ v: p.who, label: `${p.who} (${p.n})` }))} /></View> : null}</More></Card></Rise>
      {d.samples.length ? <Card style={{ gap: 8 }}><Head icon="lock-closed" title={t('محفوظ هنا بس', 'Kept here only')} sub={t('الأمثلة متشفرة على الجهاز. وقت الكتابة بيتبعت كام مثال منها للخدمة اللي موصّلها.', 'The samples are encrypted on this device. While writing, a few go to the service you connected.')}><Bin label={t('انسى أسلوبي', 'Forget my style')} what={t('أنسى أسلوبك وأمسح الأمثلة؟', 'Forget your style and delete the samples?')} disabled={!!busy} onPress={() => act('del', () => api('DELETE', '/style'))} /></Head>
        <More title={t('شوف الأمثلة', 'See the samples')}>{d.samples.map(s => <T key={s} size={14} dim>{s}</T>)}</More></Card> : <Acts><Act icon="lock-closed" title={t('كل حاجة بتتحفظ متشفرة على جهازك', 'All of it is kept encrypted on your device')} onPress={() => {}} disabled /></Acts>}</>}
  </Screen>
}
