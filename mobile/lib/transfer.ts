import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import Native, { type Picked } from '../modules/wakeel-native'
import { api } from './api'
import { sheetOf } from '../engine/files'

const shared = new Directory(Paths.cache, 'shared')
let timer: ReturnType<typeof setTimeout> | undefined
/** No plain copy stays on the phone: also called when the app starts. */
export const clearShared = () => { if (shared.exists) shared.delete() }
async function laid({ name, data }: { name: string; data: Uint8Array }) {
  clearShared(); shared.create()
  const f = new File(shared, name)
  f.create(); await f.write(data) // opened only once it is all there
  clearTimeout(timer); timer = setTimeout(clearShared, 10 * 60_000) // the other app may still be reading it after the share screen closes
  return f
}
type Kept = { name: string; mime: string; data: Uint8Array }
export const saveBytes = async (k: Kept) => { await Sharing.shareAsync((await laid(k)).uri) }
/** In the app that reads it, or the share window when there is none. */
export const openFile = async (id: string) => { const k = await api<Kept>('GET', `/files/${id}`), f = await laid(k); if (!Native.view(k.name, k.mime)) await Sharing.shareAsync(f.uri) }
export const shareFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
const VIDEO = /\.(mp4|m4v|webm|mov|3gp|mkv|avi)$/i, isVideo = (f: Picked) => f.mime.startsWith('video/') || VIDEO.test(f.name)
export const isPhoto = (f: { name: string; mime?: string }) => !!f.mime?.startsWith('image/') && f.mime !== 'image/svg+xml' || /\.(jpe?g|png|webp|heic|heif|gif|bmp|jfif|avif)$/i.test(f.name)
const jpg = (name: string) => `${name.replace(/\.\w+$/, '').slice(0, 80) || 'photo'}.jpg`
/** Null when the person closed the window. */
const one = async (kind: 'photo' | 'file') => (await Native.pick(kind, false))?.[0] ?? null
export async function pickBytes(max = 60): Promise<{ name: string; data: Uint8Array } | null> {
  const f = await one('file'); if (!f) return null
  if (f.size > max * 1e6) throw new Error('الملف كبير على التطبيق. لو فيديو، قصّره أو قلل جودته، أو ابعت رابطه على يوتيوب.')
  return { name: f.name, data: await Native.readPicked(f.uri, max * 1e6) }
}
/** Pictures and videos from the phone, several at once. They are read one after another, so a small phone has room. Pictures are made lighter, and what cannot be used is named and left out. */
export async function pickMedia(many: boolean, take: (f: { name: string; data: Uint8Array }) => Promise<unknown>): Promise<string[]> {
  const bad: string[] = []
  for (const f of (await Native.pick('media', many) ?? []).slice(0, 24)) try {
    const video = isVideo(f); if (video && f.size > 30e6) { bad.push(`${f.name}: أكبر من 30 ميجا`); continue }
    await take(video ? { name: f.name, data: await Native.readPicked(f.uri, 30e6) } : { name: jpg(f.name), data: await Native.photoPicked(f.uri) })
  } catch (e) { bad.push(`${f.name}: ${(e as Error).message}`) }
  return bad
}
export type Photo = { id: string; name: string; /** To be looked at, not only read. */ photo?: boolean }
/** For a question about a file. A picture is kept light, and of a large video only its sound and frames, so an hour of it fits. */
export async function pickToAsk(): Promise<Photo | null> {
  const f = await one('file'); if (!f) return null
  const up = (name: string, data: Uint8Array) => api<Photo>('POST', '/files', { name, data })
  if (isPhoto(f)) return { ...await up(jpg(f.name), await Native.photoPicked(f.uri)), photo: true }
  if (isVideo(f) && f.size > 15e6) {
    const l = await Native.lightClip(f.uri)
    if (l.sound) { const kept = await up(`${f.name.replace(/\.\w+$/, '').slice(0, 80)}.m4a`, l.sound); if (l.sheet) await up(sheetOf(kept.name), l.sheet); return kept }
  }
  if (f.size > 60e6) throw new Error(isVideo(f) ? 'الفيديو كبير ومفيش فيه صوت أقدر أسمعه. قصّره أو قلل جودته.' : 'الملف أكبر من 60 ميجا.')
  return up(f.name, await Native.readPicked(f.uri, 60e6))
}
/** A picture that the app keeps as it is stays as it is; one of another kind or too large becomes a light JPEG. */
export async function pickAndUpload(space?: string): Promise<string | null> {
  const f = await one('file'); if (!f) return null
  const light = isPhoto(f) && (f.size > 9e6 || !/^image\/(jpeg|png|webp)$/.test(f.mime))
  if (!light && f.size > 60e6) throw new Error('الملف أكبر من 60 ميجا. لو فيديو، قصّره أو قلل جودته، أو ابعت رابطه على يوتيوب.')
  return (await api('POST', '/files', { ...(light ? { name: jpg(f.name), data: await Native.photoPicked(f.uri) } : { name: f.name, data: await Native.readPicked(f.uri, 60e6) }), space })).name
}
export const hasCamera = true
/** A new photo, made lighter. Null when the person changed their mind. */
export const takePhoto = (): Promise<Uint8Array | null> => Native.takePhoto()
/** The phone's share window has its own Copy. */
export const copyText = async (s: string) => { Native.copy(s) }
/** Photos ready for a model, from the camera or the gallery. Empty when the person changed their mind. */
export async function pickPhotos(camera: boolean, many = true): Promise<Photo[]> {
  const out: Photo[] = [], put = async (data: Uint8Array) => { out.push(await api('POST', '/files', { name: `photo-${Date.now()}.jpg`, data })) }
  if (camera) { const d = await takePhoto(); if (d) await put(d); return out }
  for (const f of (await Native.pick('photo', many) ?? []).slice(0, 5)) await put(await Native.photoPicked(f.uri))
  return out
}
