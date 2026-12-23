import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Choose, Result, useFree } from '../components/free'
import { Dots, type Brand } from '../components/looks'
import { Button, Chips, Field, More, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { palette } from '../engine/brand'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'

const COLORS = ['0E7A5F', '1D4ED8', '6D28D9', 'C2410C', 'BE123C', '0F766E', '92400E', '111827'], empty: Brand = { on: true, name: '', line: '', phone: '', email: '', site: '', address: '', tax: '', color: COLORS[0], about: '', logo: '' }
/** The person's business: set here once, then on every file, design and video made in the app. */
export default function BrandScreen() {
  const client = useQueryClient(), q = useApi<{ brand: Brand | null }>('/brand'), files = useApi<{ id: string; name: string }[]>('/files').data ?? [], free = useFree()
  const [f, setF] = useState<Brand | null>(null), [logo, setLogo] = useState<string[]>([]), [off, setOff] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false)
  useEffect(() => { if (q.data && !f) setF(q.data.brand ?? empty) }, [q.data])
  if (!f) return <Screen back title={t('هوية البراند', 'Brand identity')}>{q.error ? <Note bad text={q.error.message} /> : <Skeleton />}</Screen>
  const on = (k: keyof Brand) => (v: string) => { setF({ ...f, [k]: v }); setSaved(false) }, hex = f.color.replace(/^#/, ''), fine = /^[0-9a-fA-F]{6}$/.test(hex)
  const save = async () => {
    setBusy(true); setError('')
    try {
      const { logo: _old, ...rest } = f, file = files.find(x => x.name === logo[0])
      await api('POST', '/brand', { ...rest, color: hex, ...(file ? { logo: file.id } : off ? { logo: '' } : {}) })
      const now = await api<{ brand: Brand }>('GET', '/brand'); setF(now.brand); setLogo([]); setOff(false); setSaved(true); await client.invalidateQueries({ queryKey: ['/brand'] })
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return <Screen back title={t('هوية البراند', 'Brand identity')} footer={<Button icon="checkmark" busy={busy} disabled={busy || !f.name.trim() || !fine} title={t('احفظ البراند', 'Save the brand')} onPress={save} />}>
    <T dim>{t('اكتبها مرة واحدة، واللوجو والألوان وبياناتك هينزلوا لوحدهم على كل ملف وتصميم وفيديو.', 'Write it once. Your logo, colors and details then go on every file, design and video.')}</T>
    <Chips value={f.on ? 1 : 0} onChange={v => { setF({ ...f, on: !!v }); setSaved(false) }} items={[{ v: 1, label: t('استخدمها في كل حاجة', 'Use it everywhere') }, { v: 0, label: t('وقّفها', 'Off') }]} />
    <Field label={t('اسم النشاط', 'Business name')} placeholder={t('استوديو النور', 'Nour Studio')} value={f.name} onChangeText={on('name')} maxLength={80} />
    <Field label={t('جملة تحت الاسم (اختياري)', 'A line under the name (optional)')} placeholder={t('تصميم يبيع', 'Design that sells')} value={f.line} onChangeText={on('line')} maxLength={120} />
    <Dots label={t('اللون الأساسي', 'Main color')} value={hex.toUpperCase()} onChange={on('color')} items={COLORS.map(v => ({ v, name: `#${v}`, color: v }))} />
    <Field ltr autoCapitalize="none" autoCorrect={false} label={t('أو كود لونك', 'Or your color code')} hint={fine ? undefined : t('ست خانات، زي 0E7A5F', 'Six characters, such as 0E7A5F')} value={hex} onChangeText={v => on('color')(v.replace(/[^0-9a-fA-F]/g, '').slice(0, 6))} maxLength={7} />
    {fine ? <Dots label={t('الألوان اللي هتطلع منه', 'The set made from it')} value="" onChange={() => {}} items={palette(hex).slice(0, 5).map((color, i) => ({ v: String(i), name: `#${color}`, color }))} /> : null}
    <T w={500} size={14}>{t('اللوجو (PNG أو JPG)', 'Logo (PNG or JPG)')}</T>
    {f.logo && !off ? <Row><T size={14} dim style={{ flex: 1 }}>{logo[0] ? t('هيتغير باللي اخترته لما تحفظ.', 'Your choice replaces it when you save.') : t('اللوجو محفوظ.', 'The logo is saved.')}</T><Button kind="soft" icon="trash-outline" title={t('شيل اللوجو', 'Remove the logo')} onPress={() => { setOff(true); setLogo([]); setSaved(false) }} /></Row> : null}
    <More title={f.logo && !off ? t('غيّر اللوجو', 'Change the logo') : t('اختار اللوجو', 'Choose the logo')}><Choose ends={/\.(png|jpe?g)$/i} value={logo} onChange={v => { setLogo(v); setSaved(false) }} /></More>
    <T w={700}>{t('بيانات التواصل (اللي تكتبه بس بيظهر)', 'Contact details (only what you write is shown)')}</T>
    <Field label={t('التليفون أو واتساب', 'Phone or WhatsApp')} ltr value={f.phone} onChangeText={on('phone')} maxLength={60} />
    <Field label={t('الإيميل', 'Email')} ltr autoCapitalize="none" value={f.email} onChangeText={on('email')} maxLength={120} />
    <Field label={t('الموقع أو الصفحة', 'Site or page')} ltr autoCapitalize="none" value={f.site} onChangeText={on('site')} maxLength={120} />
    <Field label={t('العنوان', 'Address')} value={f.address} onChangeText={on('address')} maxLength={160} />
    <Field label={t('الرقم الضريبي (للفواتير)', 'Tax number (for invoices)')} ltr value={f.tax} onChangeText={on('tax')} maxLength={40} />
    <Field multiline label={t('نبذة للوكيل: بتبيع إيه ولمين وأسلوبك', 'For the agent: what you sell, to whom, and your tone')} value={f.about} onChangeText={on('about')} maxLength={600} />
    {error ? <Note bad text={error} /> : null}
    {saved ? <><Note text={t('اتحفظت. أي ملف جديد هيطلع بيها.', 'Saved. New files come out with it.')} />
      <Row><Button style={{ flex: 1 }} kind="soft" icon="eye-outline" busy={free.busy} disabled={free.busy || !f.on} title={t('شوفها على ملف', 'See it on a file')} onPress={() => free.run('make_document', { name: `${t('تجربة البراند', 'Brand sample')}.pdf`, theme: 'brand', plain: true, content: t('عرض سعر تجريبي\n\nالخدمات\n- تصميم هوية كاملة\n- إدارة صفحات لمدة شهر', 'Sample quote\n\nServices\n- Full identity design\n- One month of page management') })} />
        <Button style={{ flex: 1 }} kind="soft" icon="documents-outline" title={t('قوالب الملفات', 'File templates')} onPress={() => router.push('/templates')} /></Row><Result of={free} /></> : null}
  </Screen>
}
