import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, signIn } from '../lib/api'
import { getLang, setLang, t } from '../lib/i18n'
import { useSession } from './_layout'

export default function Login() {
  const { setSignedIn } = useSession(), c = useColors()
  const q = useQuery({ queryKey: ['accounts'], queryFn: () => api<{ accounts: { id: string; name: string }[] }>('GET', '/accounts'), gcTime: 0 })
  const all = q.data?.accounts ?? []
  const [picked, setPicked] = useState(''), [adding, setAdding] = useState(false)
  const [name, setName] = useState(''), [password, setPassword] = useState(''), [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const creating = adding || !all.length, who = picked || all[0]?.id
  const reset = () => { setPassword(''); setAgain(''); setError('') }
  const go = async () => {
    if (creating && password !== again) return setError(t('كلمتين المرور مش زي بعض', 'The passwords do not match'))
    setBusy(true); setError('')
    try { await signIn(creating ? { name, password } : { id: who, password }); setSignedIn(true) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Screen title="">
    <View style={{ gap: 6, marginBottom: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="flash" size={30} color={c.onAccent} /></View>
      <T size={28} w={700}>{t('وكيلي', 'Wakeel')}</T>
      <T dim>{creating ? t('اعمل حسابك على الجهاز ده. بياناتك بتفضل عليه، متشفرة بكلمة مرورك.', 'Create your account on this device. Your data stays here, encrypted with your password.') : t('اختار حسابك واكتب كلمة المرور.', 'Choose your account and enter its password.')}</T>
    </View>
    {q.isLoading ? <Skeleton rows={2} /> : <>
      {creating ? <Field label={t('اسمك', 'Your name')} maxLength={40} value={name} onChangeText={setName} />
        : all.map(a => <Card key={a.id} label={a.name} onPress={() => { setPicked(a.id); reset() }} style={who === a.id ? { borderColor: c.accent, backgroundColor: c.soft } : undefined}><Row><Icon name={who === a.id ? 'radio-button-on' : 'radio-button-off'} color={c.accent} /><T w={500} lines={1} style={{ flex: 1 }}>{a.name}</T></Row></Card>)}
      <Field ltr label={t('كلمة المرور', 'Password')} secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} onSubmitEditing={creating ? undefined : go} hint={creating ? t('10 خانات على الأقل، فيها حروف وأرقام', 'At least 10 characters, with letters and numbers') : undefined} />
      {creating ? <><Field ltr label={t('اكتبها تاني', 'Repeat it')} secureTextEntry autoCapitalize="none" value={again} onChangeText={setAgain} />
        <Note text={t('احفظها كويس: مفيش سيرفر يرجّعها لك، ومن غيرها بياناتك مش بتتفتح.', 'Keep it safe: no server can restore it, and your data cannot be opened without it.')} /></> : null}
      {error ? <Note bad text={error} /> : null}
      <Button title={creating ? t('اعمل الحساب', 'Create account') : t('دخول', 'Sign in')} busy={busy} disabled={busy || !password || (creating && (!name.trim() || !again))} onPress={go} />
      {all.length ? <Button kind="soft" icon={adding ? undefined : 'person-add-outline'} title={adding ? t('عندي حساب', 'I have an account') : t('حساب جديد لشخص تاني', 'New account for someone else')} onPress={() => { setAdding(!adding); reset() }} /> : null}
    </>}
    <Button kind="soft" title={t('English', 'العربية')} onPress={() => setLang(getLang() === 'ar' ? 'en' : 'ar')} />
  </Screen>
}
