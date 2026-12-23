import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import Native from '../modules/wakeel-native'
import { api } from './api'

const shared = new Directory(Paths.cache, 'shared')
let timer: ReturnType<typeof setTimeout> | undefined
/** No plain copy stays on the phone: also called when the app starts. */
export const clearShared = () => { if (shared.exists) shared.delete() }
export async function saveBytes({ name, data }: { name: string; mime: string; data: Uint8Array }) {
  clearShared(); shared.create()
  const f = new File(shared, name)
  f.create(); f.write(data)
  clearTimeout(timer); timer = setTimeout(clearShared, 10 * 60_000) // the other app may still be reading it after the share screen closes
  await Sharing.shareAsync(f.uri)
}
export const openFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
/** Null when the person closed the picker. */
export async function pickBytes(max = 60): Promise<{ name: string; data: Uint8Array } | null> {
  const r = await File.pickFileAsync()
  if (!r.canceled && (r.result.size ?? 0) > max * 1e6) throw new Error('الملف كبير على التطبيق. لو فيديو، قصّره أو قلل جودته، أو ابعت رابطه على يوتيوب.')
  return r.canceled ? null : { name: r.result.name, data: await r.result.bytes() }
}
export async function pickAndUpload(space?: string): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', { ...f, space })).name }
/** A photo ready for a model. Null when the person changed their mind. */
export async function pickPhoto(camera: boolean): Promise<{ id: string; name: string } | null> {
  const r = camera ? null : await File.pickFileAsync({ mimeTypes: 'image/*' })
  const data = camera ? await Native.takePhoto() : r!.canceled ? null : await Native.shrinkPhoto(await r!.result.bytes())
  return data && api('POST', '/files', { name: `photo-${Date.now()}.jpg`, data })
}
