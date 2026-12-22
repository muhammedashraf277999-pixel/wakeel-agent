import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { api } from './api'

export async function saveBytes({ name, data }: { name: string; mime: string; data: Uint8Array }) {
  const f = new File(Paths.cache, name)
  f.create({ overwrite: true })
  try { f.write(data); await Sharing.shareAsync(f.uri) } finally { f.delete() } // no plain copy stays on the phone
}
export const openFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
/** Null when the person closed the picker. */
export async function pickBytes(): Promise<{ name: string; data: Uint8Array } | null> {
  const r = await File.pickFileAsync()
  return r.canceled ? null : { name: r.result.name, data: await r.result.bytes() }
}
export async function pickAndUpload(): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', f)).name }
