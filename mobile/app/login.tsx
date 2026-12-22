import { useState } from 'react'
import { View } from 'react-native'
import { Button, Field, Icon, Note, Screen, T, useColors } from '../components/ui'
import { signIn } from '../lib/api'
import { getLang, setLang, t } from '../lib/i18n'
import { useSession } from './_layout'

export default function Login() {
  const { setSignedIn } = useSession(), c = useColors()
  const [f, set] = useState({ server: '', email: '', password: '', code: '' })
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const on = (k: keyof typeof f) => (v: string) => set(p => ({ ...p, [k]: v }))
  const go = async () => {
    setBusy(true); setError('')
    try { await signIn(f.server, f.email, f.password, f.code.trim()); setSignedIn(true) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Screen title="">
    <View style={{ gap: 6, marginBottom: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="flash" size={30} color={c.onAccent} /></View>
      <T size={28} w={700}>{t('وكيلي', 'Wakeel')}</T>
      <T dim>{t('اكتب المهمة، وهو ينفذها ويبعتلك النتيجة.', 'Write the task. It does the work and sends you the result.')}</T>
    </View>
    <Field ltr label={t('عنوان السيرفر', 'Server address')} placeholder="agent.example.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={f.server} onChangeText={on('server')} />
    <Field ltr label={t('الإيميل', 'Email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={f.email} onChangeText={on('email')} />
    <Field ltr label={t('كلمة المرور', 'Password')} secureTextEntry autoComplete="current-password" value={f.password} onChangeText={on('password')} />
    <Field ltr label={t('كود التحقق', 'Verification code')} hint={t('6 أرقام من تطبيق Google Authenticator', '6 digits from Google Authenticator')} keyboardType="number-pad" maxLength={6} value={f.code} onChangeText={on('code')} />
    {error ? <Note bad text={error} /> : null}
    <Button title={t('دخول', 'Sign in')} busy={busy} disabled={!f.server || !f.email || !f.password || f.code.trim().length !== 6} onPress={go} />
    <Button kind="soft" title={t('English', 'العربية')} onPress={() => setLang(getLang() === 'ar' ? 'en' : 'ar')} />
  </Screen>
}
