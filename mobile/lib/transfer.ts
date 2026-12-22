import { fetch } from 'expo/fetch'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { fileRequest, uploadTarget } from './api'
import { t } from './i18n'

export async function openRemoteFile(id: string, name: string) {
  const { url, headers } = await fileRequest(id)
  const f = await File.downloadFileAsync(url, new File(Paths.cache, name), { headers, idempotent: true })
  try { await Sharing.shareAsync(f.uri) } finally { f.delete() } // no plain copy stays on the phone
}
/** Returns the stored name, or null when the person closed the picker. */
export async function pickAndUpload(): Promise<string | null> {
  const r = await File.pickFileAsync()
  if (r.canceled) return null
  const f = r.result
  if ((f.size ?? 0) > 10_000_000) throw new Error(t('الحد الأقصى 10 ميجا', 'The limit is 10 MB'))
  const { url, headers } = await uploadTarget(f.name)
  const res = await fetch(url, { method: 'POST', headers, body: await f.bytes() })
  const j = await res.json()
  if (!res.ok) throw new Error(j?.error ?? t('تعذر الرفع', 'Upload failed'))
  return j.name
}
