import { api } from './api'

export async function saveBytes({ name, mime, data }: { name: string; mime: string; data: Uint8Array }) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: mime })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export const openFile = async (id: string) => saveBytes(await api('GET', `/files/${id}`))
export const pickBytes = () => new Promise<{ name: string; data: Uint8Array } | null>((ok, no) => {
  const i = document.createElement('input')
  i.type = 'file'
  i.oncancel = () => ok(null)
  i.onchange = () => { const f = i.files?.[0]; if (!f) return ok(null); f.arrayBuffer().then(b => ok({ name: f.name, data: new Uint8Array(b) }), no) }
  i.click()
})
export async function pickAndUpload(): Promise<string | null> { const f = await pickBytes(); return f && (await api('POST', '/files', f)).name }
