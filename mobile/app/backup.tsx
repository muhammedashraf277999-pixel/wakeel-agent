import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { t, when } from '../lib/i18n'
import { pickBytes, saveBytes } from '../lib/transfer'

type Holds = { chats: number; tasks: number; files: number; spaces: number; keys: number }
const say = (h: Holds) => t(`${h.chats} محادثة، ${h.tasks} مهمة، ${h.files} ملف، ${h.spaces} مساحة، ${h.keys} مفتاح`, `${h.chats} chats, ${h.tasks} tasks, ${h.files} files, ${h.spaces} spaces, ${h.keys} keys`)
/** The whole account in one sealed file: kept somewhere safe, or opened on another device. */
export default function Backup() {
  const c = useColors(), client = useQueryClient(), last = useApi<{ at: number | null }>('/backup'), [mode, setMode] = useState<'save' | 'open'>('save'), [pw, setPw] = useState(''), [again, setAgain] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState(''), [done, setDone] = useState(''), [sure, setSure] = useState(false), [file, setFile] = useState<{ name: string; data: Uint8Array; holds?: Holds } | null>(null)
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); setDone(''); try { await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  const save = act('save', async () => {
    if (pw !== again) throw new Error(t('كلمتين المرور مش زي بعض', 'The two passwords differ'))
    const r = await api<{ name: string; mime: string; data: Uint8Array; skipped: number; holds: Holds }>('POST', '/backup', { password: pw }); await saveBytes(r); setPw(''); setAgain('')
    setDone(t(`النسخة اتعملت واتجربت وبتفتح سليمة: ${say(r.holds)}.${r.skipped ? ` من غير ${r.skipped} فيديو أو ملف كبير، احفظهم لوحدهم.` : ''}`, `The copy is made, and was opened once to check it: ${say(r.holds)}.${r.skipped ? ` Without ${r.skipped} videos or large files; save them separately.` : ''}`)); await last.refetch()
  })
  const pick = act('pick', async () => { const f = await pickBytes(200); if (f) setFile(f) })
  const look = act('look', async () => setFile({ ...file!, holds: await api<Holds>('POST', '/backup/open', { password: pw, data: file!.data, look: true }) }))
  const open = (how: 'merge' | 'replace') => act(how, async () => { const r = await api<{ added?: number; updated?: number; clashes?: number; skipped?: number }>('POST', '/backup/open', { password: pw, data: file!.data, mode: how }); setFile(null); setPw(''); setSure(false); await client.invalidateQueries(); setDone(how === 'merge' ? t(`اتدمجت: ${r.added} جديد و${r.updated} اتحدث.${r.clashes ? ` ${r.clashes} ملاحظة ليها نسختين، اختار بينهم من صفحة ذاكرتك.` : ''}${r.skipped ? ` ${r.skipped} ما اتضافش لأن اللي مرتبط بيه مش موجود هنا.` : ''}`, `Merged: ${r.added} new, ${r.updated} updated.${r.clashes ? ` ${r.clashes} notes have two versions; choose on the memory page.` : ''}${r.skipped ? ` ${r.skipped} were left out, since what they belong to is not here.` : ''}`) : t('كل بياناتك رجعت هنا. لو الجهاز القديم لسه شغال، سجّل خروج منه علشان المهام ما تتنفذش مرتين.', 'All your data is here. If the old device still runs, sign out there so tasks do not run twice.')) })
  const step = (n: number, s: string) => <Row key={n} style={{ alignItems: 'flex-start' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><T w={700} size={13} color={c.accent}>{n}</T></View><T style={{ flex: 1 }}>{s}</T></Row>
  return <Screen copy back title={t('نقل ونسخ احتياطي', 'Transfer and backup')}>
    <Chips value={mode} onChange={v => { setMode(v); setPw(''); setAgain(''); setError(''); setDone(''); setFile(null) }} items={[{ v: 'save', label: t('اعمل نسخة', 'Make a copy') }, { v: 'open', label: t('افتح نسخة هنا', 'Open a copy here') }]} />
    {mode === 'save' ? <>
      <Card style={{ gap: 12 }}>{step(1, t('اكتب كلمة مرور للنسخة واعملها.', 'Choose a password for the copy and make it.'))}{step(2, t('انقل الملف للجهاز التاني: كابل أو درايف أو رسالة لنفسك. الملف مقفول ومحدش يفتحه من غير كلمة المرور.', 'Move the file to the other device by cable, a drive or a message to yourself. It is sealed and cannot be opened without the password.'))}{step(3, t('على الجهاز التاني افتح "نقل ونسخ احتياطي" واختار "افتح نسخة هنا".', 'On the other device open "Transfer and backup" and choose "Open a copy here".'))}</Card>
      <Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور للنسخة', 'Backup password')} hint={t('10 خانات على الأقل. لو نسيتها مفيش طريقة نفتح النسخة.', 'At least 10 characters. If you forget it, the copy cannot be opened.')} value={pw} onChangeText={setPw} />
      <Field ltr secureTextEntry autoCapitalize="none" label={t('اكتبها تاني', 'Repeat it')} value={again} onChangeText={setAgain} />
      <Button icon="archive" busy={busy === 'save'} disabled={!!busy || pw.length < 10 || !again} title={t('اعمل النسخة', 'Make the copy')} onPress={save} />
      <T size={13} dim>{last.data?.at ? `${t('آخر نسخة', 'Last copy')}: ${when(last.data.at)}` : t('لسه ما عملتش نسخة من الجهاز ده.', 'No copy was made on this device yet.')}</T>
    </> : <>
      <Note text={t('هتشوف اللي جواها الأول. الدمج بيضيف الناقص ويخلي آخر تعديل من كل حاجة.', 'You see what is inside first. Merging adds what is missing and keeps the latest edit of each thing.')} />
      <Button kind="soft" icon="document-attach" busy={busy === 'pick'} disabled={!!busy} title={file ? file.name : t('اختار ملف النسخة', 'Choose the copy')} onPress={pick} />
      {file && !file.holds ? <><Field ltr secureTextEntry autoCapitalize="none" label={t('كلمة مرور النسخة', 'Password of the copy')} value={pw} onChangeText={setPw} /><Button icon="search" busy={busy === 'look'} disabled={!!busy || !pw} title={t('شوف اللي جواها', 'See what is inside')} onPress={look} /></> : null}
      {file?.holds ? <Card style={{ gap: 12 }}><Row><Icon name="checkmark-circle" color={c.accent} /><T w={500} style={{ flex: 1 }}>{say(file.holds)}</T></Row><Button icon="git-merge" busy={busy === 'merge'} disabled={!!busy} title={t('ادمجها مع اللي هنا', 'Merge with what is here')} onPress={open('merge')} /><Button kind="bad" icon="refresh" busy={busy === 'replace'} disabled={!!busy} title={sure ? t('متأكد؟ كل اللي هنا هيتمسح', 'Sure? All that is here goes') : t('حطها هنا بدل الموجود', 'Put it here instead of what is there')} onPress={() => (sure ? open('replace')() : setSure(true))} /></Card> : null}
    </>}
    {error ? <Note bad text={error} /> : done ? <Note text={done} /> : null}
    <Card label={t('مزامنة مباشرة', 'Direct sync')} onPress={() => router.push('/sync')} style={{ paddingVertical: 12 }}><Row><Icon name="sync" color={c.accent} /><T size={14} style={{ flex: 1 }}>{t('الجهازين على نفس الواي فاي؟ المزامنة بتخليهم زي بعض من غير ملفات', 'Both on the same Wi-Fi? Sync keeps them alike without files')}</T></Row></Card>
    <Card label={t('نسخة تلقائية', 'Automatic copy')} onPress={() => router.push('/folder')} style={{ paddingVertical: 12 }}><Row><Icon name="folder-open" color={c.accent} /><T size={14} style={{ flex: 1 }}>{t('نسخة لوحدها كل كام يوم في فولدر الشغل', 'A copy by itself every few days in your work folder')}</T></Row></Card>
  </Screen>
}
