import { hashRaw } from '@node-rs/argon2'
import Database from 'better-sqlite3-multiple-ciphers'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir, open, readdir, realpath, rename, stat, statfs, unlink, writeFile } from 'node:fs/promises'
import { cpus, freemem, homedir, hostname, loadavg, networkInterfaces, totalmem, uptime } from 'node:os'
import { connect } from 'node:tls'
import http from 'node:http'
import https from 'node:https'
import { StringDecoder } from 'node:string_decoder'
import { BlockList, connect as dial, createServer, isIP, type LookupFunction, type Socket } from 'node:net'
import { dirname, join, sep } from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'
import { ApiError, NetworkError, type Platform, type Req, type Res, type Wire } from '../mobile/engine/platform'

const local = new BlockList()
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) local.addSubnet(a, n, 'ipv4')
const global6 = new BlockList(), odd6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]] as const) odd6.addSubnet(a, n, 'ipv6')
export const isPublicIp = (ip: string) => isIP(ip) === 4 ? !local.check(ip, 'ipv4') : isIP(ip) === 6 && global6.check(ip, 'ipv6') && !odd6.check(ip, 'ipv6')

const refuse = () => new ApiError(400, 'عنوان داخلي غير مسموح')
// Checked inside the socket's own DNS lookup, so a second DNS answer cannot swap the address.
const publicLookup: LookupFunction = (host, opts, cb) => dnsLookup(host, { ...opts, all: true }, (err, list) => {
  if (err) return cb(err, '', 0)
  if (!list.length || list.some(a => !isPublicIp(a.address))) return cb(refuse(), '', 0)
  if (opts.all) return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, list)
  cb(null, list[0].address, list[0].family)
})
function once(u: URL, r: Req, loop: boolean, signal: AbortSignal) {
  return new Promise<Res>((ok, no) => {
    const fail = (e: Error) => no(e instanceof ApiError ? e : new NetworkError('لا يوجد اتصال'))
    const q = (loop ? http : https).request(u, { method: r.method ?? 'GET', headers: { 'accept-encoding': 'identity', ...r.headers, ...(r.body !== undefined ? { 'content-length': Buffer.byteLength(r.body as string) } : {}) }, signal, lookup: loop ? undefined : publicLookup }, res => {
      const parts: Buffer[] = [], letters = new StringDecoder('utf8')
      let size = 0
      res.on('data', (d: Buffer) => { size += d.length; r.onText?.(letters.write(d)); if (size > (r.max ?? 5_000_000)) { res.destroy(); no(new ApiError(502, 'الرد أكبر من المسموح')) } else parts.push(d) })
      res.on('end', () => ok({ status: res.statusCode ?? 0, headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, String(v)])), body: new Uint8Array(Buffer.concat(parts)) }))
      res.on('error', fail)
    })
    q.on('error', fail)
    q.end(r.body)
  })
}
export async function guardedFetch(url: string, r: Req, loopback = false): Promise<Res> {
  let u = new URL(url), h = r
  const signal = AbortSignal.timeout(r.timeout ?? 25_000)
  for (let hop = 0; hop < 6; hop++) {
    const loop = loopback && u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname), host = u.hostname.replace(/^\[|\]$/g, '')
    if (u.username || u.password || (!loop && (u.protocol !== 'https:' || (isIP(host) && !isPublicIp(host))))) throw refuse()
    const res = await once(u, h, loop, signal), next = res.headers.location
    if (![301, 302, 303, 307, 308].includes(res.status) || !next || (r.method ?? 'GET') !== 'GET') return res
    const to = new URL(next, u)
    if (to.protocol === 'http:' && !loop) to.protocol = 'https:'
    if (to.origin !== u.origin) h = { ...r, headers: Object.fromEntries(Object.entries(r.headers ?? {}).filter(([k]) => k === 'user-agent' || k === 'range')) } // keys stay with the site they belong to
    u = to
  }
  throw new ApiError(502, 'تحويلات كثيرة')
}

// A link inside the folder that points outside it is refused, for the file and for every folder above it.
async function real(root: string, path: string, make = false) {
  const top = await realpath(root), full = join(top, path)
  let up = full
  while (!existsSync(up)) up = dirname(up)
  const there = await realpath(up)
  if (there !== top && !there.startsWith(top.endsWith(sep) ? top : top + sep)) throw new Error('الملف بره الفولدر المسموح')
  if (make) await mkdir(dirname(full), { recursive: true })
  return full
}
export const folder: Omit<NonNullable<Platform['folder']>, 'pick'> = {
  async list(root) {
    const out: { path: string; size: number; at: number }[] = [], walk = [''], skip = new Set(['node_modules', '$RECYCLE.BIN', 'System Volume Information'])
    for (let dir; out.length < 5000 && (dir = walk.shift()) !== undefined;) for (const f of await readdir(join(root, dir), { withFileTypes: true }).catch(() => [])) {
      const path = dir ? `${dir}/${f.name}` : f.name
      if (f.isDirectory() && !skip.has(f.name)) walk.push(path)
      if (f.isFile() && out.length < 5000) { const s = await stat(join(root, path)).catch(() => null); if (s) out.push({ path, size: s.size, at: s.mtimeMs }) }
    }
    return out
  },
  async read(root, path, tail) {
    const h = await open(await real(root, path), 'r')
    try {
      const { size } = await h.stat(), n = Math.min(size, tail ?? 50_000_000), data = new Uint8Array(n)
      if (!tail && size > n) throw new Error('الملف كبير جداً')
      for (let at = 0; at < n;) { const { bytesRead } = await h.read(data, at, n - at, size - n + at); if (!bytesRead) break; at += bytesRead }
      return data
    } finally { await h.close() }
  },
  async write(root, path, data) { const f = await real(root, path, true), t = `${f}.${randomBytes(4).toString('hex')}.tmp`; await writeFile(t, data, { flush: true }); await rename(t, f) },
  async remove(root, path) { await unlink(await real(root, path)) },
  async size(root, path) { return (await stat(await real(root, path)).catch(() => null))?.size ?? null },
  async append(root, path, data, fresh) { await writeFile(await real(root, path, true), data, { flag: fresh ? 'w' : 'a' }) },
}
function wire(s: Socket): Wire {
    const it = s[Symbol.asyncIterator]()
    return { write: b => new Promise((y, n) => s.write(b, e => (e ? n(new NetworkError('الاتصال اتقطع')) : y()))), read: async () => { try { const r = await it.next(); return r.done ? new Uint8Array(0) : new Uint8Array(r.value) } catch { throw new NetworkError('الاتصال اتقطع') } }, close: async () => void s.destroy() }
}
const tls = (host: string, port: number) => new Promise<Wire>((ok, no) => {
  const s = connect({ host, port, servername: host, timeout: 30_000 }, () => ok(wire(s)))
  s.on('error', () => no(new NetworkError('لا يوجد اتصال'))); s.on('timeout', () => s.destroy(new Error('timeout')))
})
const near = new BlockList()
for (const [a, n] of [['10.0.0.0', 8], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]] as const) near.addSubnet(a, n, 'ipv4')
const isNear = (ip = '') => near.check(ip.replace(/^::ffff:/, ''), 'ipv4')
export const lan: NonNullable<Platform['lan']> = {
  name: hostname().slice(0, 60),
  addresses: () => Object.values(networkInterfaces()).flatMap(l => l ?? []).filter(a => a.family === 'IPv4' && !a.internal && isNear(a.address)).map(a => a.address),
  listen: port => new Promise((ok, no) => {
    const waiting: Socket[] = [], asked: { ok: (w: Wire) => void; no: (e: Error) => void }[] = []
    let shut = false
    const srv = createServer(s => {
      s.on('error', () => {}); s.setTimeout(60_000, () => s.destroy())
      if (!isNear(s.remoteAddress) || waiting.length > 8) return void s.destroy()
      const a = asked.shift(); if (a) a.ok(wire(s)); else waiting.push(s)
    })
    srv.once('error', no)
    srv.listen(port, '0.0.0.0', () => ok({ accept: () => new Promise((ok, no) => { const s = waiting.shift(); if (s) ok(wire(s)); else if (shut) no(new NetworkError('closed')); else asked.push({ ok, no }) }), close: () => { shut = true; srv.close(); for (const s of waiting) s.destroy(); for (const a of asked) a.no(new NetworkError('closed')) } }))
  }),
  connect: (host, port, timeout) => new Promise((ok, no) => {
    if (!isNear(host)) return no(refuse())
    const s = dial({ host, port }), t = setTimeout(() => s.destroy(new Error('timeout')), timeout)
    s.once('connect', () => { clearTimeout(t); s.setTimeout(60_000, () => s.destroy()); ok(wire(s)) }); s.on('error', () => { clearTimeout(t); no(new NetworkError('لا يوجد اتصال')) })
  }),
}
async function health() {
  const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`, d = await statfs(homedir())
  return `الجهاز: ${hostname()} (${process.platform})\nالمعالج: ${cpus()[0]?.model.trim()}، ${cpus().length} نواة${process.platform === 'win32' ? '' : `، الحمل ${loadavg()[0].toFixed(1)}`}\nالرام: فاضي ${gb(freemem())} من ${gb(totalmem())}\nالتخزين: فاضي ${gb(d.bavail * d.bsize)} من ${gb(d.blocks * d.bsize)}\nشغال من ${Math.round(uptime() / 3600)} ساعة`
}

/** The computer's own voice, recorded. Windows only: its Arabic voice comes with the Arabic (Egypt) language pack. The words go in through the input, never through the command line. */
const SPEAK = `$ErrorActionPreference='Stop';[Console]::InputEncoding=[Text.Encoding]::UTF8;$j=[Console]::In.ReadToEnd()|ConvertFrom-Json;Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media,ContentType=WindowsRuntime];[void][Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime]
$as=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function wait($o,$t){$k=$as.MakeGenericMethod($t).Invoke($null,@($o));[void]$k.Wait(60000);$k.Result}
$s=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer;$all=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices|?{$_.Language -like "$($j.lang)*"}
$v=$all|Sort-Object {[int]($_.Language -ne 'ar-EG')},{[int](($_.Gender -eq 'Male') -ne $j.man)}|Select-Object -First 1;if(!$v){exit 3};$s.Voice=$v
$r=wait ($s.SynthesizeTextToStreamAsync($j.text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]);$d=New-Object Windows.Storage.Streams.DataReader($r.GetInputStreamAt(0));$n=wait ($d.LoadAsync([uint32]$r.Size)) ([uint32]);$b=New-Object byte[] $n;$d.ReadBytes($b);[Convert]::ToBase64String($b)`
export const sayFile = process.platform !== 'win32' ? undefined : (text: string, man: boolean) => new Promise<Uint8Array | null>((ok, no) => {
  const c = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SPEAK, 'utf16le').toString('base64')], { timeout: 90_000, maxBuffer: 60_000_000, windowsHide: true }, (e, out) => (e ? (e.code === 3 ? ok(null) : no(new Error('صوت الكمبيوتر ما اشتغلش'))) : ok(new Uint8Array(Buffer.from(out.trim(), 'base64')))))
  c.stdin!.end(JSON.stringify({ text, man, lang: /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en' }))
})
export type Vault = { encrypt(s: string): string; decrypt(s: string): string }
export function nodePlatform(dir: string, vault: Vault, notify: Platform['notify'], fetch: Platform['fetch'] = guardedFetch): Platform {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, 'secrets.json')
  const secrets: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const flush = () => { writeFileSync(`${file}.new`, JSON.stringify(secrets), { mode: 0o600, flush: true }); renameSync(`${file}.new`, file) }
  return {
    fetch, notify, tls, lan, health, online: async () => Object.values(networkInterfaces()).some(l => l?.some(i => !i.internal && !i.address.startsWith('fe80') && !i.address.startsWith('169.254'))), memory: totalmem(), ...(sayFile ? { sayFile } : {}), mediaMax: 200_000_000,
    async slice(url, from, size) {
      const r = await fetch(url, { timeout: 120_000, max: 120_000_000, headers: { range: `bytes=${from}-${from + size - 1}` } }), whole = r.headers['content-range']?.match(/\/(\d+)$/)?.[1]
      if (r.status !== 206 && r.status !== 200 || r.status === 206 && !whole) throw new ApiError(502, `التحميل ما كملش (${r.status}). جرب تاني`)
      return { data: r.body, total: whole ? +whole : r.body.length }
    },
    async openDb(name, key) {
      const d = new Database(join(dir, name))
      d.pragma("cipher = 'sqlcipher'"); d.pragma(`key = "x'${key}'"`)
      return {
        exec: async s => void d.exec(s),
        run: async (s, p) => d.prepare(s).run(...p).changes,
        all: async (s, p) => (d.prepare(s).all(...p) as Record<string, unknown>[]).map(r => { for (const k in r) if (Buffer.isBuffer(r[k])) r[k] = new Uint8Array(r[k] as Buffer); return r }),
        close: async () => void d.close(),
      }
    },
    deleteDb: async name => { for (const x of ['', '-wal', '-shm']) rmSync(join(dir, name + x), { force: true }) },
    argon2: async (pw, salt) => new Uint8Array(await hashRaw(pw, { salt, memoryCost: 65536, timeCost: 3, parallelism: 1, outputLen: 32, algorithm: 2 })),
    random: n => new Uint8Array(randomBytes(n)),
    getSecret: async k => (k in secrets ? vault.decrypt(secrets[k]) : null),
    setSecret: async (k, v) => { secrets[k] = vault.encrypt(v); flush() },
    delSecret: async k => { delete secrets[k]; flush() },
    async pdfText(data) { return (await extractText(await getDocumentProxy(new Uint8Array(data)), { mergePages: false })).text.join('\f') },
  }
}
