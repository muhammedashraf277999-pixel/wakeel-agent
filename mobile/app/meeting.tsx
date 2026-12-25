import { useState } from 'react'
import { Choose } from '../components/free'
import { Button, Chips, Field, More, Note, Screen, T } from '../components/ui'
import { api } from '../lib/api'
import { startChat } from '../lib/ask'
import { t } from '../lib/i18n'
import { manualStop, record, stopListening } from '../lib/voice'

/** Minutes, decisions and to-do items from a recording or from notes. */
export default function Meeting() {
  const [file, setFile] = useState<string[]>([]), [notes, setNotes] = useState(''), [about, setAbout] = useState(''), [out, setOut] = useState('docx'), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const rec = act('rec', async () => { const d = await record(); if (d) setFile([(await api<{ name: string }>('POST', '/files', { name: `meeting-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.${manualStop ? 'webm' : 'm4a'}`, data: d })).name]) })
  const go = act('go', () => startChat([`اعمل محضر اجتماع.${about.trim() ? ` عن الاجتماع: ${about.trim()}` : ''}`,
    file[0] ? `التسجيل في الملف "${file[0]}": اسمعه كله بـ watch_video، ولو طويل على أجزاء.` : '', notes.trim() ? `الملاحظات:\n${notes.trim()}` : '',
    'المطلوب: الملخص في 3 سطور، وبعده القرارات، وبعدها جدول المهام (المهمة، المسؤول، الميعاد)، وبعدها اللي لسه مفتوح ومحتاج رد. اكتب اللي اتقال بس، واللي مش واضح مين قاله أو إمتى قول إنه مش واضح.',
    out === 'chat' ? '' : `احفظ المحضر ملف .${out}.`, 'والمهام اللي عليّا أنا ضيفها بـ projects في مشروع باسم الاجتماع. ولو في رسالة متابعة للحاضرين اكتبها جاهزة وماتبعتهاش.'].filter(Boolean).join('\n\n'), t('محضر اجتماع', 'Meeting minutes')))
  return <Screen back title={t('مساعد الاجتماعات', 'Meeting assistant')} footer={busy === 'rec' && manualStop ? <Button kind="bad" icon="stop" title={t('خلص التسجيل', 'Stop recording')} onPress={() => stopListening()} /> : <Button icon="document-text" busy={busy === 'go'} disabled={!!busy || (!file.length && notes.trim().length < 10)} title={t('اعمل المحضر', 'Write the minutes')} onPress={go} />}>
    <T dim>{t('سجّل أو اختار تسجيل، أو الصق ملاحظاتك. هيطلع ملخص وقرارات ومهام بمواعيد.', 'Record or choose a recording, or paste your notes. You get a summary, decisions and dated tasks.')}</T>
    <Button kind="soft" icon="mic" busy={busy === 'rec' && !manualStop} disabled={!!busy} title={t('سجّل دلوقتي', 'Record now')} onPress={rec} />
    <Choose ends={/\.(mp3|m4a|wav|ogg|opus|webm|aac|amr|3gp|flac|mp4|mov)$/i} value={file} onChange={setFile} />
    <Field multiline label={t('أو ملاحظاتك', 'Or your notes')} value={notes} onChangeText={setNotes} maxLength={15_000} />
    <More>
      <Field label={t('عن إيه ومين حضر (اختياري)', 'About what, and who was there (optional)')} value={about} onChangeText={setAbout} maxLength={500} />
      <T w={500} size={14}>{t('المحضر', 'Minutes as')}</T><Chips value={out} onChange={setOut} items={[{ v: 'docx', label: 'Word' }, { v: 'pdf', label: 'PDF' }, { v: 'chat', label: t('في الشات بس', 'In the chat only') }]} />
    </More>
    {error ? <Note bad text={error} /> : null}
    <Note text={t('قول للحاضرين إنك بتسجل. والتسجيل بيتبعت لجوجل أو Groq على حسابك علشان يتكتب.', 'Tell everyone you are recording. The recording goes to Google or Groq, on your account, to be written down.')} />
  </Screen>
}
