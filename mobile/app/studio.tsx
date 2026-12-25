import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking } from 'react-native'
import { Badge, Button, Card, Chips, Empty, Field, Icon, More, Note, Row, Screen, Skeleton, T } from '../components/ui'
import { api, uuidv7, useApi } from '../lib/api'
import { shapes, type Film } from '../lib/film'
import { t } from '../lib/i18n'

export type Films = { ready: boolean; /** The sites whose key is here. */ stock: string[]; photo: boolean; egypt: boolean; say: Record<string, string>; films: { id: string; title: string; at: number; status: string | null }[] }
/** Writes a film in scenes, and lists the films already there. */
export default function Studio() {
  const from = useLocalSearchParams<{ about?: string }>()
  const client = useQueryClient(), q = useApi<Films>('/films'), d = q.data
  const [f, set] = useState({ about: from.about ?? '', style: 'explain', kinds: 'mix', shape: 'tall' as Film['shape'], seconds: 45, man: 1, mine: 0, search: 1 }), on = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => set(o => ({ ...o, [k]: v }))
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [key, setKey] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await fn(); await client.invalidateQueries({ queryKey: ['/films'] }) } catch (e) { setError((e as Error).message) } setBusy('') }
  const write = act('write', async () => { const id = uuidv7(); await api('POST', '/films/write', { id, wish: { ...f, about: f.about.trim(), man: !!f.man, mine: !!f.mine, search: !!f.search } }); router.push(`/film/${id}`) })
  const needs = f.kinds === 'real' || f.kinds === 'mix'
  return <Screen back title={t('استوديو الفيديو', 'Video studio')} footer={<Button icon="create" busy={busy === 'write'} disabled={!!busy || f.about.trim().length < 3} title={busy === 'write' ? t('بيكتب المشاهد...', 'Writing the scenes...') : t('اكتب المشاهد', 'Write the scenes')} onPress={write} />}>
    {d && !d.ready ? <Note bad text={t('الاستوديو مش متاح على الجهاز ده', 'The studio is not available on this device')} /> : null}
    <Field multiline label={f.mine ? t('السكريبت بتاعك', 'Your script') : t('الفيديو عن إيه؟', 'What is the video about?')} placeholder={t('إزاي توفر من مرتبك من غير ما تحرم نفسك', 'How to save from your salary without suffering')} value={f.about} onChangeText={on('about')} maxLength={4000} />
    <T w={500} size={14}>{t('القالب', 'Template')}</T><Chips value={f.style} onChange={on('style')} items={[{ v: 'explain', label: t('شرح', 'Explainer') }, { v: 'ad', label: t('إعلان', 'Ad') }, { v: 'story', label: t('قصة', 'Story') }, { v: 'news', label: t('خبر', 'News') }, { v: 'tips', label: t('نصايح', 'Tips') }, { v: 'review', label: t('مراجعة', 'Review') }, { v: 'motivation', label: t('تحفيز', 'Motivation') }, { v: 'funny', label: t('كوميدي', 'Funny') }]} />
    <T w={500} size={14}>{t('نوع المشاهد', 'Kind of scenes')}</T><Chips value={f.kinds} onChange={on('kinds')} items={[{ v: 'mix', label: t('خليط', 'A mix') }, { v: 'real', label: t('ناس حقيقية', 'Real people') }, { v: 'drawn', label: t('شخصيات مرسومة', 'Drawn characters') }, { v: 'photo', label: t('صور واقعية متحركة', 'Moving realistic pictures') }, { v: 'graphic', label: t('جرافيك متحرك', 'Motion graphics') }, { v: 'own', label: t('صوري وفيديوهاتي بس', 'Only my pictures and videos') }]} />
    <T w={500} size={14}>{t('المدة', 'Length')}</T><Chips value={f.seconds} onChange={on('seconds')} items={[15, 30, 45, 60, 90, 120, 180, 300].map(v => ({ v, label: v < 120 ? t(`${v} ثانية`, `${v} s`) : t(v === 120 ? 'دقيقتين' : `${v / 60} دقايق`, `${v / 60} min`) }))} />
    <T w={500} size={14}>{t('المقاس', 'Shape')}</T><Chips value={f.shape} onChange={on('shape')} items={shapes()} />
    {needs && d && !d.stock.length ? <Card style={{ gap: 10 }}>
      <T w={700}>{t('لقطات حقيقية أكتر (اختياري)', 'More real clips (optional)')}</T>
      <T size={14} dim>{t('من غير مفتاح بجيب لقطات من Wikimedia Commons، وهي أقل وأغلبها عرضي. لاختيارات أكتر وأحلى: اعمل حساب مجاني على Pixabay، وافتح صفحة المفتاح وانسخ اللي قدام key، وحطه هنا مرة واحدة. الاستخدام التجاري مسموح.', 'With no key I use Wikimedia Commons, which has fewer clips, mostly wide. For more and better ones make a free Pixabay account, open the key page, copy what is next to "key" and put it here once. Commercial use is allowed.')}</T>
      <Button kind="soft" icon="open-outline" title={t('افتح صفحة مفتاح Pixabay', 'Open the Pixabay key page')} onPress={() => { Linking.openURL('https://pixabay.com/api/docs/#api_search_videos').catch(() => {}) }} />
      <Field ltr secureTextEntry autoCapitalize="none" autoCorrect={false} label={t('المفتاح (Pixabay، أو Pexels لو عندك)', 'The key (Pixabay, or Pexels if you have one)')} value={key} onChangeText={setKey} maxLength={200} />
      <Button kind="soft" icon="checkmark" busy={busy === 'key'} disabled={!!busy || key.trim().length < 20} title={t('جرّب واحفظ', 'Test and save')} onPress={act('key', async () => { await api('POST', '/films/key', { key: key.trim() }); setKey('') })} />
    </Card> : null}
    <More>
      <T w={500} size={14}>{t('صوت الراوي', 'Narrator')}</T><Chips value={f.man} onChange={on('man')} items={[{ v: 1, label: t('راجل', 'A man') }, { v: 0, label: t('ست', 'A woman') }]} />
      <T w={500} size={14}>{t('الكلام', 'The words')}</T><Chips value={f.mine} onChange={on('mine')} items={[{ v: 0, label: t('اكتبه لي', 'Write it for me') }, { v: 1, label: t('ده السكريبت بتاعي زي ما هو', 'This is my script, as it is') }]} />
      {f.mine ? null : <><T w={500} size={14}>{t('المعلومات', 'Facts')}</T><Chips value={f.search} onChange={on('search')} items={[{ v: 1, label: t('ابحث في مصادر موثوقة الأول', 'Search trusted sources first') }, { v: 0, label: t('من غير بحث', 'No search') }]} /></>}
      {d?.stock.length ? <Button kind="soft" icon="key-outline" title={t('امسح مفتاح اللقطات', 'Remove the clips key')} disabled={!!busy} onPress={act('key', () => api('POST', '/films/key', { key: '' }))} /> : null}
    </More>
    {error ? <Note bad text={error} /> : null}
    <T w={700}>{t('فيديوهاتي', 'My videos')}</T>
    {!d ? <Skeleton rows={2} /> : d.films.map(x => <Card key={x.id} label={x.title} onPress={() => router.push(`/film/${x.id}`)}><Row><Icon name="film" /><T w={500} lines={2} style={{ flex: 1 }}>{x.title}</T>{x.status ? <Badge status={x.status} /> : null}</Row></Card>)}
    {d && !d.films.length ? <Empty icon="videocam-outline" title={t('لسه مفيش فيديوهات', 'No videos yet')} text={t('اكتب الموضوع فوق. الفيديو كله بيتعمل على جهازك ومجاناً.', 'Write the subject above. The whole video is made on your device, free.')} /> : null}
    {d && Object.keys(d.say).length ? <More title={t(`قاموس النطق (${Object.keys(d.say).length})`, `Pronunciations (${Object.keys(d.say).length})`)}>
      {Object.entries(d.say).map(([word, as]) => <Card key={word}><Row><T style={{ flex: 1 }}>{word} ← {as}</T><Button kind="bad" icon="trash-outline" title={t('امسح', 'Remove')} disabled={!!busy} onPress={act('say', () => api('POST', '/films/say', { word, as: null }))} /></Row></Card>)}
    </More> : null}
  </Screen>
}
