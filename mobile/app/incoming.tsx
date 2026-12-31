import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Empty, Field, Icon, Note, Row, Screen, T, useColors, type IconName } from '../components/ui'
import { sheetOf } from '../engine/files'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'
import { asPhoto, dropGift, gift } from '../lib/incoming'

/** Something shared from another app. Nothing is read, sent or saved until the person picks what to do with it. */
export default function Incoming() {
  const c = useColors(), client = useQueryClient(), [g] = useState(gift), [own, setOwn] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('')
  if (!g) return <Screen back title={t('اللي شاركته', 'Shared with me')}><Empty icon="share-social-outline" title={t('مفيش حاجة', 'Nothing here')} text={t('من أي تطبيق دوس مشاركة واختار وكيلي.', 'Tap share in any app and choose Wakeel.')} /></Screen>
  const link = g.text.match(/https?:\/\/\S+/)?.[0] ?? null, image = !!g.mime?.startsWith('image/'), media = /^(video|audio)\//.test(g.mime ?? ''), subject = (g.name ?? g.text.split('\n')[0]).slice(0, 80)
  const leave = () => { dropGift(); client.invalidateQueries() }
  const save = async () => { const f = await api<{ id: string; name: string }>('POST', '/files', image ? { name: `photo-${Date.now()}.jpg`, data: await asPhoto(g.data!) } : { name: g.name, data: g.data }); if (g.sheet) await api('POST', '/files', { name: sheetOf(f.name), data: g.sheet }); return f }
  const ask = async (k: string, what: string) => {
    setBusy(k); setError('')
    try {
      const f = g.data ? await save() : null, chat = uuidv7()
      await api('POST', `/chats/${chat}`, { id: uuidv7(), title: subject || undefined, text: `${what}${f && !image ? `\n${t('الملف', 'File')}: ${f.name}` : ''}${g.text ? `\n\n${g.text}` : ''}`.slice(0, 20_000), ...(f && image ? { images: [f.id] } : {}) })
      leave(); router.replace(`/chat/${chat}`)
    } catch (e) { setError((e as Error).message); setBusy('') }
  }
  const keep = async () => { setBusy('keep'); setError(''); try { await save(); leave(); router.replace('/files') } catch (e) { setError((e as Error).message); setBusy('') } }
  const chat = !!g.name && /\.(txt|zip)$/i.test(g.name) || /^\[\d{1,2}\/\d{1,2}/m.test(g.text)
  const does: [string, IconName, string, string][] = [
    ...(chat ? [['split', 'people', t('مين دفع كام؟', 'Who paid what?'), t('احسب المصاريف المشتركة من محادثة واتساب دي بـ shared_expenses: كل واحد دفع كام باسمه، ومين عليه لمين، واقرا الفواتير اللي فيها.', 'Work out the shared costs of this WhatsApp chat with shared_expenses: who paid how much by name, and who owes whom. Read the receipts in it too.')] as [string, IconName, string, string]] : []),
    ['sum', 'document-text', t('لخصه', 'Summarize it'), chat ? t('لخص لي محادثة واتساب دي بـ read_chat: أهم اللي اتقال والقرارات، ومين قال إيه، والمواعيد، والأسئلة المفتوحة، واللي مطلوب مني.', 'Summarize this WhatsApp chat with read_chat: what matters, decisions and who said them, dates, open questions, and what is asked of me.') : media || /youtu\.?be/.test(link ?? '') ? t('لخص لي الفيديو أو التسجيل ده بأهم نقاطه وتوقيتها.', 'Summarize this video or recording with its key points and times.') : image ? t('طلع لي كل المهم اللي في الصورة دي مرتب.', 'List everything important in this picture.') : t('لخص لي ده بأهم نقاطه وأرقامه.', 'Summarize this with its key points and numbers.')],
    ['why', 'bulb', t('اشرحه لي', 'Explain it'), t('اشرح لي ده ببساطة خطوة خطوة، ولو فيه مسألة حلها ووضح ليه.', 'Explain this simply, step by step. If it holds a problem, solve it and say why.')],
    ...(g.text && !g.data ? [['reply', 'chatbubble-ellipses', t('اكتبلي رد عليه', 'Write my reply'), t('اكتبلي رد جاهز للنسخ على الرسالة دي بأسلوبي، قصير وطبيعي، وبعده رد تاني بنبرة مختلفة. ماتبعتوش لحد.', 'Write a reply to this message in my style, short and natural, ready to copy, and a second one in another tone. Send it to nobody.')], ['tr', 'language', t('ترجمه', 'Translate it'), t('ترجم ده للعربي، ولو هو عربي ترجمه للإنجليزي. الترجمة بس.', 'Translate this into English, or into Arabic if it is English. Only the translation.')], ['scam', 'shield-half', t('نصب ولا حقيقي؟', 'Is it a scam?'), t('شوف الرسالة دي نصب ولا حقيقي بـ scam_check، وأتأكد إزاي.', 'Is this message a scam? Use scam_check and say how I can make sure.')]] as [string, IconName, string, string][] : []),
    ['cards', 'albums', t('اعمل منه كروت مراجعة', 'Make study cards'), t('اقرا ده واعمل لي منه كروت مراجعة بـ make_cards.', 'Read this and make study cards from it with make_cards.')],
    ['facts', 'shield-checkmark', t('صح ولا إشاعة؟', 'True or rumour?'), t('راجع أهم الادعاءات اللي هنا من مصادر منفصلة بـ check_facts، وقول لي إيه المؤكد وإيه لأ، بالروابط.', 'Check the main claims here in separate sources with check_facts. Say what is confirmed and what is not, with links.')],
  ]
  return <Screen back title={t('أعمل إيه بده؟', 'What shall I do with it?')}>
    <Card><Row><Icon name={image ? 'image' : media ? 'videocam' : g.name ? 'document' : link ? 'link' : 'text'} color={c.accent} /><T w={500} lines={3} style={{ flex: 1 }}>{g.name ?? g.text.slice(0, 300)}</T></Row>{g.name && g.text ? <T size={13} dim lines={2}>{g.text}</T> : null}</Card>
    {g.error ? <Note bad text={g.error === 'big' ? t('الملف أكبر من 60 ميجا. لو فيديو على يوتيوب ابعت رابطه بدل الملف.', 'The file is over 60 MB. If the video is on YouTube, share its link instead.') : t('التطبيق التاني ما سمحش بقراية الملف. احفظه على الموبايل الأول وأرفقه من هنا.', 'The other app did not allow reading the file. Save it to the phone first, then attach it here.')} /> : null}
    {error ? <Note bad text={error} /> : null}
    {g.data || g.text ? <>{does.map(([k, icon, label, what]) => <Button key={k} kind={k === 'sum' ? 'main' : 'soft'} icon={icon} busy={busy === k} disabled={!!busy} title={label} onPress={() => ask(k, what)} />)}
      {g.data ? <Button kind="soft" icon="save" busy={busy === 'keep'} disabled={!!busy} title={t('احفظه في ملفاتي بس', 'Only save it to my files')} onPress={keep} /> : null}
      <Field multiline label={t('أو اكتب طلبك', 'Or write what you want')} value={own} onChangeText={setOwn} maxLength={4000} /><Button kind="soft" icon="send" busy={busy === 'own'} disabled={!!busy || !own.trim()} title={t('ابعت', 'Send')} onPress={() => ask('own', own.trim())} /></> : null}
  </Screen>
}
