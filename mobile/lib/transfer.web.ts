import { api } from './api'

export async function openFile(id: string) {
  const { name, mime, data } = await api<{ name: string; mime: string; data: Uint8Array<ArrayBuffer> }>('GET', `/files/${id}`)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export const pickAndUpload = () => new Promise<string | null>((ok, no) => {
  const i = document.createElement('input')
  i.type = 'file'; i.accept = '.txt,.md,.csv,.json,.html,.pdf'
  i.oncancel = () => ok(null)
  i.onchange = async () => { const f = i.files?.[0]; if (!f) return ok(null); try { ok((await api('POST', '/files', { name: f.name, data: new Uint8Array(await f.arrayBuffer()) })).name) } catch (e) { no(e) } }
  i.click()
})
