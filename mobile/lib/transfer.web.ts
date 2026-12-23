import { api } from './api'

export async function saveBytes({ name, mime, data }: { name: string; mime: string; data: Uint8Array }) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: mime })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export const openFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
export const pickBytes = (accept: string | number = '') => new Promise<{ name: string; data: Uint8Array } | null>((ok, no) => {
  const i = document.createElement('input')
  i.type = 'file'; i.accept = typeof accept === 'string' ? accept : ''
  i.oncancel = () => ok(null)
  i.onchange = () => { const f = i.files?.[0]; if (!f) return ok(null); f.arrayBuffer().then(b => ok({ name: f.name, data: new Uint8Array(b) }), no) }
  i.click()
})
export async function pickAndUpload(space?: string): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', { ...f, space })).name }
/** A photo ready for a model. Null when the person changed their mind. */
export async function pickPhoto(_camera: boolean): Promise<{ id: string; name: string } | null> {
  const f = await pickBytes('image/*')
  if (!f) return null
  const pic = await createImageBitmap(new Blob([f.data as Uint8Array<ArrayBuffer>])).catch(() => { throw new Error('الملف ده مش صورة') }), s = Math.min(1, 1800 / Math.max(pic.width, pic.height))
  const c = new OffscreenCanvas(Math.round(pic.width * s), Math.round(pic.height * s))
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height)
  return api('POST', '/files', { name: `photo-${Date.now()}.jpg`, data: new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer()) })
}
export const clearShared = () => {}
