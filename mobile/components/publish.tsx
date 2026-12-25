import { router } from 'expo-router'
import { useState } from 'react'
import { Image } from 'react-native'
import { api, uuidv7 } from '../lib/api'
import { picture, shapes, type Film } from '../lib/film'
import { t } from '../lib/i18n'
import { shareFile } from '../lib/transfer'
import { Button, Card, Chips, Field, Note, T } from './ui'

type Post = { titles: string[]; about: string; tags: string[]; cover: string }
/** What goes with the video when it is published, and the same video in another shape. */
export function Publish({ film, id, flush }: { film: Film; id: string; flush: () => Promise<unknown> }) {
  const [post, setPost] = useState<Post | null>(null), [words, setWords] = useState(film.title.slice(0, 40)), [scene, setScene] = useState(film.scenes[0].id), [cover, setCover] = useState<{ id: string; uri: string } | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState('')
  const act = (k: string, fn: () => Promise<unknown>) => async () => { setBusy(k); setError(''); try { await flush(); await fn() } catch (e) { setError((e as Error).message) } setBusy('') }
  return <>
    <Card style={{ gap: 10 }}>
      <T w={700}>{t('الغلاف', 'Cover')}</T>
      <Field label={t('الكلام على الغلاف', 'Words on the cover')} value={words} onChangeText={setWords} maxLength={60} />
      <T w={500} size={14}>{t('من أنهي مشهد', 'From which scene')}</T><Chips value={scene} onChange={setScene} items={film.scenes.map((s, i) => ({ v: s.id, label: t(`مشهد ${i + 1}`, `Scene ${i + 1}`) }))} />
      {cover ? <Image accessibilityLabel={t('الغلاف', 'Cover')} source={{ uri: cover.uri }} style={{ width: film.shape === 'wide' ? '100%' : '55%', aspectRatio: film.shape === 'tall' ? 9 / 16 : film.shape === 'wide' ? 16 / 9 : 1, borderRadius: 14, alignSelf: 'center' }} /> : null}
      <Button kind="soft" icon="image" busy={busy === 'cover'} disabled={!!busy} title={cover ? t('اعمله تاني', 'Make it again') : t('اعمل الغلاف', 'Make the cover')} onPress={act('cover', async () => { const file = uuidv7(), r = await api<{ data: Uint8Array }>('POST', `/films/${id}/cover`, { id: file, scene, words: words.trim() }); setCover({ id: file, uri: picture(r.data) }) })} />
      {cover ? <Button kind="soft" icon="share-social" title={t('احفظ الغلاف أو شاركه', 'Save or share the cover')} onPress={act('share', () => shareFile(cover.id))} /> : null}
    </Card>
    <Card style={{ gap: 10 }}>
      <T w={700}>{t('العنوان والوصف', 'Title and description')}</T>
      <Button kind="soft" icon="create" busy={busy === 'post'} disabled={!!busy} title={post ? t('اكتب غيرهم', 'Write others') : t('اكتبهم لي', 'Write them for me')} onPress={act('post', async () => { const r = await api<Post>('POST', `/films/${id}/post`); setPost(r); if (r.cover) setWords(r.cover) })} />
      {post ? <><T size={13} dim>{t('اضغط ضغطة طويلة على أي نص عشان تنسخه', 'Press and hold any text to copy it')}</T>{post.titles.map(x => <T key={x} w={700} selectable>{x}</T>)}<T selectable>{post.about}</T><T selectable>{post.tags.join(' ')}</T></> : null}
    </Card>
    <Card style={{ gap: 10 }}>
      <T w={700}>{t('ملف الترجمة', 'Subtitle file')}</T><T size={14} dim>{t('ملف SRT بمواعيد الكلام، ليوتيوب وفيسبوك.', 'An SRT file with the times of the words, for YouTube and Facebook.')}</T>
      <Button kind="soft" icon="text" busy={busy === 'srt'} disabled={!!busy} title={t('طلّع ملف الترجمة', 'Make the subtitle file')} onPress={act('srt', async () => { const file = uuidv7(); await api('POST', `/films/${id}/srt`, { id: file }); await shareFile(file) })} />
    </Card>
    <Card style={{ gap: 10 }}>
      <T w={700}>{t('نفس الفيديو بمقاس تاني', 'The same video in another shape')}</T><T size={14} dim>{t('بيعمل نسخة جديدة بنفس المشاهد والأصوات، والأصلي بيفضل زي ما هو.', 'Makes a new copy with the same scenes and voices. This one stays as it is.')}</T>
      {shapes().filter(x => x.v !== film.shape).map(x => <Button key={x.v} kind="soft" icon="resize" busy={busy === x.v} disabled={!!busy} title={t(`نسخة ${x.label}`, `${x.label} copy`)} onPress={act(x.v, async () => { const to = uuidv7(); await api('POST', `/films/${id}/copy`, { id: to, shape: x.v }); router.push(`/film/${to}`) })} />)}
    </Card>
    {error ? <Note bad text={error} /> : null}
  </>
}
