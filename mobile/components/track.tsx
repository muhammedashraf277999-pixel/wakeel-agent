import { useState } from 'react'
import { api, uuidv7 } from '../lib/api'
import { effects, type Film, type Track } from '../lib/film'
import { t } from '../lib/i18n'
import { pickBytes } from '../lib/transfer'
import { Recorder } from './scene'
import { Button, Card, Chips, Field, Icon, More, Note, Row, T, useColors } from './ui'

type Lies = Pick<Track, 'scene' | 'at' | 'long' | 'fadeIn' | 'fadeOut' | 'duck'>
/** A number that may be empty while it is written. */
function Seconds({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [s, setS] = useState(value ? String(value) : '')
  return <Field label={label} value={s} keyboardType="decimal-pad" ltr maxLength={5} style={{ flex: 1 }} onChangeText={v => { const w = v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٫]/g, '.'); setS(w); const n = Number(w); if (Number.isFinite(n)) onChange(Math.max(0, Math.min(600, n))) }} />
}
/** When a sound starts and ends, how it comes and goes, and whether it steps back for the voice. */
export function Lie({ film, v, set }: { film: Film; v: Lies; set: (p: Partial<Lies>) => void }) {
  const fades = [{ v: 0, label: t('من غير', 'None') }, { v: 0.8, label: t('قصير', 'Short') }, { v: 1.6, label: t('متوسط', 'Medium') }, { v: 3, label: t('طويل', 'Long') }]
  return <>
    <T w={500} size={14}>{t('يبدأ مع', 'Starts with')}</T><Chips value={v.scene ?? ''} onChange={s => set({ scene: s || null })} items={[{ v: '', label: t('أول الفيديو', 'The start') }, ...film.scenes.map((s, i) => ({ v: s.id, label: t(`مشهد ${i + 1}`, `Scene ${i + 1}`) }))]} />
    <Row><Seconds label={t('بعد كام ثانية', 'After how many seconds')} value={v.at} onChange={at => set({ at })} /><Seconds label={t('مدته بالثواني (فاضي = لآخره)', 'Its length in seconds (empty = to its end)')} value={v.long} onChange={long => set({ long })} /></Row>
    <T w={500} size={14}>{t('يدخل بالتدريج', 'Fades in')}</T><Chips value={v.fadeIn} onChange={fadeIn => set({ fadeIn })} items={fades} />
    <T w={500} size={14}>{t('يخرج بالتدريج', 'Fades out')}</T><Chips value={v.fadeOut} onChange={fadeOut => set({ fadeOut })} items={fades} />
    <T w={500} size={14}>{t('وقت الكلام', 'While someone talks')}</T><Chips value={v.duck ? 1 : 0} onChange={d => set({ duck: !!d })} items={[{ v: 1, label: t('يوطى لوحده', 'Steps back') }, { v: 0, label: t('يفضل زي ما هو', 'Stays as it is') }]} />
  </>
}
export function TrackCard({ film, k, set, onRemove, onHear }: { film: Film; k: Track; set: (p: Partial<Track>) => void; onRemove: () => void; onHear: () => Promise<unknown> }) {
  const c = useColors(), [busy, setBusy] = useState(false), [error, setError] = useState(''), n = film.scenes.findIndex(s => s.id === k.scene) + 1
  return <Card style={{ gap: 10 }}>
    <Row><Icon name={k.fx ? 'sparkles' : 'musical-note'} color={c.accent} /><T w={700} style={{ flex: 1 }}>{k.fx ? effects().find(e => e.v === k.fx)!.label : k.name || t('ملف صوت', 'Sound file')}</T><T size={13} dim>{k.scene ? (n ? t(`مشهد ${n}`, `Scene ${n}`) : t('مشهده اتمسح', 'Its scene is gone')) : t('من الأول', 'From the start')}</T></Row>
    {k.fx ? <Chips value={k.fx} onChange={fx => set({ fx })} items={effects()} /> : null}
    <T w={500} size={14}>{t('علو الصوت', 'Volume')}</T><Chips value={k.volume} onChange={volume => set({ volume })} items={[{ v: 2, label: t('واطي جداً', 'Very low') }, { v: 3, label: t('واطي', 'Low') }, { v: 5, label: t('متوسط', 'Medium') }, { v: 7, label: t('عالي', 'High') }, { v: 10, label: t('أعلى حاجة', 'Highest') }]} />
    <More title={t('البداية والنهاية والتلاشي', 'Start, end and fades')}><Lie film={film} v={k} set={set} /></More>
    <Row><Button kind="soft" icon="volume-medium" busy={busy} disabled={busy} title={t('اسمع', 'Hear')} style={{ flex: 1 }} onPress={async () => { setBusy(true); setError(''); try { await onHear() } catch (e) { setError((e as Error).message) } setBusy(false) }} /><Button kind="bad" icon="trash-outline" title={t('امسح', 'Delete')} style={{ flex: 1 }} onPress={onRemove} /></Row>
    {error ? <Note bad text={error} /> : null}
  </Card>
}
const usual = (): Track => ({ id: uuidv7(), fx: null, file: null, name: '', scene: null, at: 0, long: 0, volume: 5, fadeIn: 0, fadeOut: 0.8, duck: true })
/** Adds an effect made here, a sound file, or a recording. */
export function AddTrack({ onAdd }: { onAdd: (k: Track) => void }) {
  const [busy, setBusy] = useState(''), [error, setError] = useState('')
  const put = async (k: string, f: { name: string; data: Uint8Array } | null) => { if (!f) return; setBusy(k); try { onAdd({ ...usual(), file: (await api<{ id: string }>('POST', '/files', f)).id, name: f.name.slice(0, 80) }) } finally { setBusy('') } }
  return <>
    <Row style={{ flexWrap: 'wrap' }}>
      <Button kind="soft" icon="sparkles" title={t('ضيف مؤثر', 'Add an effect')} disabled={!!busy} onPress={() => onAdd({ ...usual(), fx: 'whoosh', duck: false })} />
      <Button kind="soft" icon="folder-open" title={t('ضيف ملف صوت', 'Add a sound file')} busy={busy === 'file'} disabled={!!busy} onPress={async () => { setError(''); try { await put('file', await pickBytes()) } catch (e) { setError((e as Error).message) } }} />
    </Row>
    <Recorder title={t('سجّل تراك بصوتك', 'Record a track')} busy={busy === 'rec'} onDone={data => put('rec', { name: `track-${uuidv7().slice(-6)}.${data[0] === 0x1a ? 'webm' : 'm4a'}`, data })} />
    {error ? <Note bad text={error} /> : null}
  </>
}
