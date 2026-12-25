import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import Native from '../modules/wakeel-native'
import { api } from './api'
import { sheetOf } from '../engine/files'

const shared = new Directory(Paths.cache, 'shared')
let timer: ReturnType<typeof setTimeout> | undefined
/** No plain copy stays on the phone: also called when the app starts. */
export const clearShared = () => { if (shared.exists) shared.delete() }
function laid({ name, data }: { name: string; data: Uint8Array }) {
  clearShared(); shared.create()
  const f = new File(shared, name)
  f.create(); f.write(data)
  clearTimeout(timer); timer = setTimeout(clearShared, 10 * 60_000) // the other app may still be reading it after the share screen closes
  return f
}
type Kept = { name: string; mime: string; data: Uint8Array }
export const saveBytes = async (k: Kept) => { await Sharing.shareAsync(laid(k).uri) }
/** In the app that reads it, or the share window when there is none. */
export const openFile = async (id: string) => { const k = await api<Kept>('GET', `/files/${id}`), f = laid(k); if (!Native.view(k.name, k.mime)) await Sharing.shareAsync(f.uri) }
export const shareFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
/** Android's picker often gives a number like "video:1000000019" for a name. */
const nameOf = async (f: File) => await Native.nameOf(f.uri).catch(() => null) ?? f.name
/** Null when the person closed the picker. */
export async function pickBytes(max = 60): Promise<{ name: string; data: Uint8Array } | null> {
  const r = await File.pickFileAsync()
  if (!r.canceled && (r.result.size ?? 0) > max * 1e6) throw new Error('الملف كبير على التطبيق. لو فيديو، قصّره أو قلل جودته، أو ابعت رابطه على يوتيوب.')
  return r.canceled ? null : { name: await nameOf(r.result), data: await r.result.bytes() }
}
/** Pictures and videos from the phone, several at once. They are read one after another, so a small phone has room. Pictures are made lighter, and what cannot be used is named and left out. */
export async function pickMedia(many: boolean, take: (f: { name: string; data: Uint8Array }) => Promise<unknown>): Promise<string[]> {
  const mimeTypes = ['image/*', 'video/*'], r = many ? await File.pickFileAsync({ mimeTypes, multipleFiles: true }) : await File.pickFileAsync({ mimeTypes }), bad: string[] = []
  if (r.canceled) return bad
  for (const f of ([] as File[]).concat(r.result).slice(0, 24)) {
    const name = await nameOf(f)
    try {
      const video = f.type?.startsWith('video/') || /\.(mp4|m4v|webm|mov|3gp|mkv)$/i.test(name); if (video && (f.size ?? 0) > 30e6) { bad.push(`${name}: أكبر من 30 ميجا`); continue }
      const d = await f.bytes(); await take(video ? { name, data: d } : { name: `${name.replace(/\.\w+$/, '') || 'photo'}.jpg`, data: await Native.shrinkPhoto(d) })
    } catch (e) { bad.push(`${name}: ${(e as Error).message}`) }
  }
  return bad
}
/** For a question about a file. Of a large video only its sound and frames are kept, so it is ready in seconds and an hour of it fits. */
export async function pickToAsk(): Promise<string | null> {
  const r = await File.pickFileAsync(); if (r.canceled) return null
  const f = r.result, name = await nameOf(f), size = f.size ?? 0, video = f.type?.startsWith('video/') || /\.(mp4|m4v|webm|mov|3gp|mkv|avi)$/i.test(name)
  if (video && size > 15e6) {
    const l = await Native.lightClip(f.uri)
    if (l.sound) { const kept = (await api<{ name: string }>('POST', '/files', { name: `${name.replace(/\.\w+$/, '').slice(0, 80)}.m4a`, data: l.sound })).name; if (l.sheet) await api('POST', '/files', { name: sheetOf(kept), data: l.sheet }); return kept }
  }
  if (size > 60e6) throw new Error(video ? 'الفيديو كبير ومفيش فيه صوت أقدر أسمعه. قصّره أو قلل جودته.' : 'الملف أكبر من 60 ميجا.')
  return (await api('POST', '/files', { name, data: await f.bytes() })).name
}
export async function pickAndUpload(space?: string): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', { ...f, space })).name }
export const hasCamera = true
/** A new photo, made lighter. Null when the person changed their mind. */
export const takePhoto = (): Promise<Uint8Array | null> => Native.takePhoto()
/** The phone's share window has its own Copy. */
export const copyText = async (s: string) => { Native.copy(s) }
/** A photo ready for a model. Null when the person changed their mind. */
export async function pickPhoto(camera: boolean): Promise<{ id: string; name: string } | null> {
  const r = camera ? null : await File.pickFileAsync({ mimeTypes: 'image/*' })
  const data = camera ? await takePhoto() : r!.canceled ? null : await Native.shrinkPhoto(await r!.result.bytes())
  return data && api('POST', '/files', { name: `photo-${Date.now()}.jpg`, data })
}
