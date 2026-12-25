import { api } from './api'

export async function saveBytes({ name, mime, data }: { name: string; mime: string; data: Uint8Array }) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: mime })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export const openFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
export const shareFile = openFile
export const pickBytes = (accept: string | number = '') => new Promise<{ name: string; data: Uint8Array } | null>((ok, no) => {
  const i = document.createElement('input')
  i.type = 'file'; i.accept = typeof accept === 'string' ? accept : ''
  i.oncancel = () => ok(null)
  i.onchange = () => { const f = i.files?.[0]; if (!f) return ok(null); f.arrayBuffer().then(b => ok({ name: f.name, data: new Uint8Array(b) }), no) }
  i.click()
})
export async function pickAndUpload(space?: string): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', { ...f, space })).name }
export const pickToAsk = () => pickAndUpload()
const lighter = async (d: Uint8Array) => {
  const pic = await createImageBitmap(new Blob([d as Uint8Array<ArrayBuffer>])).catch(() => { throw new Error('الملف ده مش صورة') }), s = Math.min(1, 1800 / Math.max(pic.width, pic.height))
  const c = new OffscreenCanvas(Math.round(pic.width * s), Math.round(pic.height * s))
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height)
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer())
}
/** Pictures and videos, several at once. Pictures are made lighter, and what cannot be used is named and left out. */
export async function pickMedia(many: boolean, take: (f: { name: string; data: Uint8Array }) => Promise<unknown>): Promise<string[]> {
  const files = await new Promise<File[]>(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,video/*'; i.multiple = many; i.oncancel = () => ok([]); i.onchange = () => ok([...i.files ?? []]); i.click() }), bad: string[] = []
  for (const f of files.slice(0, 24)) try {
    const video = f.type.startsWith('video/') || /\.(mp4|m4v|webm|mov|3gp|mkv)$/i.test(f.name); if (video && f.size > 30e6) { bad.push(`${f.name}: أكبر من 30 ميجا`); continue }
    const d = new Uint8Array(await f.arrayBuffer()); await take(video ? { name: f.name, data: d } : { name: `${f.name.replace(/\.\w+$/, '') || 'photo'}.jpg`, data: await lighter(d) })
  } catch (e) { bad.push(`${f.name}: ${(e as Error).message}`) }
  return bad
}
/** A photo ready for a model. Null when the person changed their mind. */
export async function pickPhoto(_camera: boolean): Promise<{ id: string; name: string } | null> {
  const f = await pickBytes('image/*')
  if (!f) return null
  return api('POST', '/files', { name: `photo-${Date.now()}.jpg`, data: await lighter(f.data) })
}
export const hasCamera = false
export const takePhoto = async (): Promise<Uint8Array | null> => null
export async function copyText(s: string) {
  const a = document.createElement('textarea'); a.value = s; document.body.append(a); a.select()
  const ok = document.execCommand('copy'); a.remove(); if (!ok) throw new Error('النسخ ما اشتغلش. ظلل النص وانسخه')
}
export const clearShared = () => {}
