import * as Crypto from 'expo-crypto'
import * as SQLite from 'expo-sqlite'
import { createEngine } from '../engine'
import { Directory, File, FileMode } from 'expo-file-system'
import { ApiError, bytes, LockedError, NetworkError, StoppedByUser, type Platform, type Wire } from '../engine/platform'
import Native from '../modules/wakeel-native'
import { delSecret, getSecret, setSecret } from './secure'

const phone = <T>(p: Promise<T>) => p.catch((e: { code?: string; message: string }): never => { throw e.code === 'ERR_LOCKED' ? new LockedError(e.message) : e.code === 'ERR_STOPPED' ? new StoppedByUser(e.message) : new Error(e.message) })
const net = <T>(p: Promise<T>) => p.catch((e: { code?: string; message: string }): never => { throw e.code === 'ERR_NETWORK' ? new NetworkError('لا يوجد اتصال') : new Error(e.message) })
const mimeOf = (path: string) => ({ txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html', pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime' })[path.split('.').at(-1)!.toLowerCase()] ?? 'application/octet-stream' // an unknown type keeps the name as written
function find(root: string, path: string) {
  let at: Directory | File = new Directory(root)
  for (const name of path.split('/')) { const hit: Directory | File | undefined = at instanceof Directory ? at.list().find(x => x.name === name) : undefined; if (!hit) return null; at = hit }
  return at
}
/** The file itself, made with the folders above it when it is not there. */
function made(root: string, path: string): File {
  const parts = path.split('/'), name = parts.pop()!
  let d = new Directory(root)
  for (const p of parts) { const hit = d.list().find(x => x.name === p); if (hit instanceof File) throw new Error('فيه ملف بنفس اسم الفولدر'); d = hit ?? d.createDirectory(p) }
  const old = d.list().find(x => x.name === name)
  if (old instanceof Directory) throw new Error('فيه فولدر بنفس الاسم')
  return old ?? d.createFile(name, mimeOf(path))
}
/** Any folder the person opened to the app, on the phone or a memory card. */
const folder: NonNullable<Platform['folder']> = {
  async pick() { try { const d = await Directory.pickDirectoryAsync(); return { root: d.uri, name: d.name.replace(/^.*[:/]/, '') || d.name } } catch (e) { if (/cancel/i.test((e as Error).message)) return null; throw e } },
  async list(root) {
    const out: { path: string; size: number; at: number }[] = [], walk: [Directory, string][] = [[new Directory(root), '']]
    for (let n; out.length < 3000 && (n = walk.shift());) {
      await new Promise(r => setTimeout(r)) // the screens stay smooth while a large folder is read
      for (const x of n[0].list()) { const path = n[1] ? `${n[1]}/${x.name}` : x.name; if (x instanceof Directory) walk.push([x, path]); else if (out.length < 3000) out.push({ path, size: x.size ?? 0, at: x.modificationTime ?? 0 }) }
    }
    return out
  },
  async read(root, path, tail) {
    const f = find(root, path)
    if (!(f instanceof File)) throw new Error('الملف غير موجود')
    const size = f.size ?? 0
    if (!tail || size <= tail) { if (size > 50_000_000) throw new Error('الملف كبير جداً'); return f.bytes() }
    const h = f.open(FileMode.ReadOnly)
    try { h.offset = size - tail; return h.readBytesSync(tail) } finally { h.close() }
  },
  async write(root, path, data) { await made(root, path).write(data) },
  async size(root, path) { const f = find(root, path); return f instanceof File ? f.size ?? 0 : null },
  async append(root, path, data, fresh) { const h = made(root, path).open(fresh ? FileMode.Truncate : FileMode.Append); try { await h.writeBytes(data) } finally { h.close() } },
  async remove(root, path) { const f = find(root, path); if (!(f instanceof File)) throw new Error('الملف غير موجود'); f.delete() },
}
const saying = new Map<number, (piece: string) => void>()
let calls = 0
Native.addListener('said', e => saying.get(e.id)?.(e.text))
const wire = (id: number): Wire => ({ write: b => net(Native.wireWrite(id, b)), read: () => net(Native.wireRead(id)), close: () => Native.wireClose(id) })
/** The engine on Android. One copy serves the screens and the background service. */
export const engine = createEngine({
  async openDb(name, key) {
    const d = await SQLite.openDatabaseAsync(name)
    await d.execAsync(`pragma key = "x'${key}'"`)
    return { exec: s => d.execAsync(s), run: async (s, p) => (await d.runAsync(s, p)).changes, all: (s, p) => d.getAllAsync(s, p), close: () => d.closeAsync() }
  },
  deleteDb: name => SQLite.deleteDatabaseAsync(name),
  argon2: Native.argon2, random: n => Crypto.getRandomBytes(n), mediaMax: 60_000_000, finger: true, pdfText: Native.pdfText, notify: (title, text, loud) => Native.notify(title, text, !!loud), wakeAt: at => Native.wakeAt(at),
  getSecret: k => getSecret(k), setSecret, delSecret,
  // React Native's own request, which keeps the range when the site sends it elsewhere. Used for fixed public addresses only.
  slice: (url, from, size) => new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.timeout = 120_000; x.setRequestHeader('Range', `bytes=${from}-${from + size - 1}`)
    x.onerror = x.ontimeout = () => no(new NetworkError('لا يوجد اتصال'))
    x.onload = () => { const total = Number(x.getResponseHeader('content-range')?.match(/\/(\d+)$/)?.[1]); if (x.status === 206 && total) ok({ data: new Uint8Array(x.response as ArrayBuffer), total }); else if (x.status === 200) { const data = new Uint8Array(x.response as ArrayBuffer); ok({ data, total: data.length }) } else no(new ApiError(502, `التحميل ما كملش (${x.status}). جرب تاني`)) }
    x.send()
  }),
  runPage: (h, s, sec) => net(Native.runPage(h, s, sec ?? 12)), sayFile: (s, man) => net(Native.sayFile(s, man)), pdf: h => net(Native.pdf(h)), photo: Native.shrinkPhoto, health: Native.health, online: async () => !(await Native.health()).includes('الاتصال: مفيش'), folder, glance: Native.widget,
  tls: async (host, port) => wire(await net(Native.wireOpen(host, port))),
  lan: { name: Native.deviceName(), addresses: Native.lanAddresses, connect: async (h, port, t) => wire(await net(Native.lanConnect(h, port, t))), async listen(port) { const id = await net(Native.lanListen(port)); return { accept: async () => wire(await net(Native.lanAccept(id))), close: () => Native.lanShut(id) } } },
  calendar: { ready: Native.calendarReady, read: (a, b) => net(Native.calendarRead(a, b)), add: (t, n, a, b) => net(Native.calendarAdd(t, n, a, b)) },
  phone: !Native.hasControl() ? undefined : { allow: Native.allowApps, ready: Native.canControl, installed: () => Native.installedApps(), open: a => phone(Native.openApp(a)), screen: () => phone(Native.readScreen()), about: i => phone(Native.aboutItem(i)), act: (k, i, x) => phone(Native.act(k, i, x)) },
  async fetch(url, r, loopback = false) {
    const body = typeof r.body === 'string' ? bytes(r.body) : r.body, id = r.onText && body ? ++calls : 0
    if (id) saying.set(id, r.onText!)
    try { return id ? await Native.fetchLive(id, url, r.headers ?? {}, body!, r.timeout ?? 25_000, r.max ?? 5_000_000, loopback) : await Native.fetch(url, r.method ?? 'GET', r.headers ?? {}, body ?? null, r.timeout ?? 25_000, r.max ?? 5_000_000, loopback) } catch (e) {
      const { code, message } = e as { code?: string; message: string }
      if (code === 'ERR_NETWORK') throw new NetworkError('لا يوجد اتصال')
      throw new ApiError(502, message)
    } finally { saying.delete(id) }
  },
})
