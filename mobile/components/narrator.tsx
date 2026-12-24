import { useState } from 'react'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { playBytes } from '../lib/voice'
import { Button, Card, Chips, More, Note, Row, Skeleton, T } from './ui'

type Voice = { id: string; name: string; man: boolean; tone: string; egypt: boolean }
/** Samples heard since the app was opened, so hearing one again asks for nothing. */
const heard = new Map<string, Uint8Array>()
function Voices({ value, man, none, onChange }: { value: string; man: boolean; none: string; onChange: (id: string, man: boolean) => void }) {
  const q = useApi<Voice[]>('/films/voices'), [who, setWho] = useState(man ? 1 : 0), [busy, setBusy] = useState(''), [error, setError] = useState('')
  if (q.error) return <Note bad text={(q.error as Error).message} />
  if (!q.data) return <Skeleton />
  const hear = async (v: Voice) => { setBusy(v.id); setError(''); try { let d = heard.get(v.id); if (!d) { d = (await api<{ data: Uint8Array }>('POST', '/films/hear', { text: 'إزيك يا صاحبي؟ أنا هحكيلك حكاية هتعجبك أوي.', by: 'egypt', man: v.man, voice: v.id })).data; heard.set(v.id, d) } await playBytes(d) } catch (e) { setError((e as Error).message) } setBusy('') }
  return <>
    <Chips value={who} onChange={setWho} items={[{ v: 1, label: t('رجالي', 'Men') }, { v: 0, label: t('ستاتي', 'Women') }]} />
    <T size={12} dim>{t('كلها مجانية من حصة مفتاح Gemini. كل عينة جديدة بتاخد طلب واحد من الحصة. أصوات "مصري" لهجتها مصرية من الأصل، والباقي بيقرا العامية زي ما هي مكتوبة.', 'All are free within the share of your Gemini key. Each new sample uses one request. Those marked Egyptian have the accent themselves; the others read the dialect as it is written.')}</T>
    {error ? <Note bad text={error} /> : null}
    {value ? <Button kind="soft" icon="refresh" title={none} onPress={() => onChange('', man)} /> : null}
    {q.data.filter(v => v.man === !!who).map(v => <Card key={v.id} style={{ gap: 8 }}><T w={700}>{[v.name, v.egypt ? t('مصري', 'Egyptian') : '', v.tone].filter(Boolean).join(' · ')}</T>
      <Row><Button kind="soft" icon="volume-medium" busy={busy === v.id} disabled={!!busy} title={t('عينة', 'Sample')} style={{ flex: 1 }} onPress={() => { hear(v) }} /><Button kind={v.id === value ? undefined : 'soft'} icon="checkmark" title={v.id === value ? t('مختار', 'Chosen') : t('اختاره', 'Choose')} style={{ flex: 1 }} onPress={() => onChange(v.id, v.man)} /></Row></Card>)}
  </>
}
/** Chooses who reads: for the whole video, one character or one scene. */
export const Narrator = ({ title, ...p }: { title: string; value: string; man: boolean; none: string; onChange: (id: string, man: boolean) => void }) => <More title={title}><Voices {...p} /></More>
