import type { Q } from './db'
import { ApiError } from './platform'

export const MAX_FILE = 10_000_000
const TEXT: Record<string, string> = { txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html' }
for (const e of 'js mjs ts tsx jsx css py sh ps1 sql xml svg yml yaml toml ini env log java kt c h cpp hpp cs go rs php rb swift dart lua r vue svelte ics srt'.split(' ')) TEXT[e] = 'text/plain'
const OPEN = 'application/vnd.openxmlformats-officedocument.'
const ZIP: Record<string, string> = { zip: 'application/zip', docx: `${OPEN}wordprocessingml.document`, xlsx: `${OPEN}spreadsheetml.sheet`, pptx: `${OPEN}presentationml.presentation` }
const MEDIA: Record<string, [string, (h: string, d: Uint8Array) => boolean]> = {
  mp4: ['video/mp4', h => h.slice(4, 8) === 'ftyp'], m4v: ['video/mp4', h => h.slice(4, 8) === 'ftyp'], mov: ['video/quicktime', h => /^(ftyp|moov|mdat|wide|free)$/.test(h.slice(4, 8))], '3gp': ['video/3gpp', h => h.slice(4, 8) === 'ftyp'], m4a: ['audio/mp4', h => h.slice(4, 8) === 'ftyp'],
  webm: ['video/webm', h => h.startsWith('\x1aE\xdf\xa3')], avi: ['video/avi', h => h.startsWith('RIFF') && h.slice(8, 11) === 'AVI'], wav: ['audio/wav', h => h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE'],
  mp3: ['audio/mpeg', (h, d) => h.startsWith('ID3') || (d[0] === 0xff && (d[1] & 0xe0) === 0xe0)], ogg: ['audio/ogg', h => h.startsWith('OggS')], opus: ['audio/ogg', h => h.startsWith('OggS')],
}
/** The frames of a video that is kept as its sound only. */
export const sheetOf = (sound: string) => `${sound.replace(/\.\w+$/, '')} - لقطات.jpg`
export const isMedia = (mime: string) => /^(video|audio)\//.test(mime)
/** The type comes from the bytes, not from the name alone. */
export function detectMime(name: string, d: Uint8Array) {
  const ext = name.split('.').at(-1)!.toLowerCase(), media = Object.hasOwn(MEDIA, ext) ? MEDIA[ext] : null
  if (media) return media[1](String.fromCharCode(...d.slice(0, 12)), d) ? media[0] : null
  if (String.fromCharCode(...d.slice(0, 5)) === '%PDF-') return ext === 'pdf' ? 'application/pdf' : null
  if (d[0] === 0x50 && d[1] === 0x4b && d[2] === 3 && d[3] === 4) return ZIP[ext] ?? null
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return ext === 'png' ? 'image/png' : null
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null
  if (String.fromCharCode(...d.slice(0, 4), ...d.slice(8, 12)) === 'RIFFWEBP') return ext === 'webp' ? 'image/webp' : null
  if (!Object.hasOwn(TEXT, ext) || d.includes(0)) return null
  try { new TextDecoder('utf-8', { fatal: true }).decode(d) } catch { return null }
  return TEXT[ext]
}
export async function saveFile(q: Q, id: string, name: string, data: Uint8Array, runId: string | null = null, mediaMax = MAX_FILE) {
  const given = name.replace(/[\u0000-\u001f/\\:*?"<>|]/g, '_').slice(-120), end = given.match(/\.(\w+)$/)?.[1].toLowerCase() ?? '', real = ['jpg', 'png', 'webp'].find(e => detectMime(`a.${e}`, data))
  // Phones and other apps often name a picture by the wrong kind, or by none.
  const clean = real && !detectMime(given, data) && !['pdf', 'zip', ...Object.keys(TEXT), ...Object.keys(ZIP), ...Object.keys(MEDIA)].includes(end) ? `${/^(jpe?g|png|webp|gif|bmp|hei[cf]|jfif|avif|img|tmp|bin)$/.test(end) ? given.slice(0, -end.length - 1) : given}.${real}` : given, mime = detectMime(clean, data)
  const max = mime && (isMedia(mime) || (runId && mime === 'application/pdf')) ? mediaMax : MAX_FILE
  if (!data.length || data.length > max) throw new ApiError(400, `الحد الأقصى للملف ${max / 1e6} ميجا`)
  if (!mime) throw new ApiError(400, 'الأنواع المسموحة: ملفات نصية وأكواد، وcsv وjson وhtml وpdf وWord وExcel وPowerPoint وzip، وصور jpg وpng وwebp، وفيديو mp4 وmov وwebm وavi و3gp، وصوت mp3 وm4a وwav وogg')
  const used = (await q.one<{ n: number }>('select coalesce(sum(size), 0) as n from main.file'))!.n
  if (used + data.length > 500_000_000) throw new ApiError(400, 'مساحة الملفات امتلأت')
  await q.run('insert into file (id, run_id, name, mime, size, data, created_at) values (?,?,?,?,?,?,?)', id, runId, clean, mime, data.length, data, Date.now())
  return clean
}
