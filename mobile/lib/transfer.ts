import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { api } from './api'

export async function openFile(id: string) {
  const { name, data } = await api<{ name: string; data: Uint8Array }>('GET', `/files/${id}`)
  const f = new File(Paths.cache, name)
  f.create({ overwrite: true })
  try { f.write(data); await Sharing.shareAsync(f.uri) } finally { f.delete() } // no plain copy stays on the phone
}
/** Returns the stored name, or null when the person closed the picker. */
export async function pickAndUpload(): Promise<string | null> {
  const r = await File.pickFileAsync()
  if (r.canceled) return null
  return (await api('POST', '/files', { name: r.result.name, data: await r.result.bytes() })).name
}
