import { ApiError, bytes, hex, NetworkError, text, type Platform, type Wire } from './platform'

// Gmail over IMAP and SMTP with an app password. No Google project, no server in between.
export type Account = { user: string; pass: string }
const CP1256 = '€پ‚ƒ„…†‡ˆ‰ٹ‹Œچژڈگ‘’“”•–—ک™ڑ›œ‌‍ں ،¢£¤¥¦§¨©ھ«¬­®¯°±²³´µ¶·¸¹؛»¼½¾؟ہءآأؤإئابةتثجحخدذرزسشصض×طظعغـفقكàلâمنهوçèéêëىيîïًٌٍَôُِ÷ّùْûü‎‏ے'
export const latin = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s }
export const b64 = (b: Uint8Array) => btoa(latin(b))
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/[^A-Za-z0-9+/]/g, '')), c => c.charCodeAt(0))
// shortcut: other old charsets come out as Latin letters, add a table when someone meets one.
export const decode = (b: Uint8Array, charset = 'utf-8') => (/1256/.test(charset) ? Array.from(b, x => (x < 128 ? String.fromCharCode(x) : CP1256[x - 128])).join('') : /8859-1|1252/.test(charset) ? latin(b) : text(b))
const quoted = (s: string) => Uint8Array.from(s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), c => c.charCodeAt(0) & 255)
export const words = (s: string) => s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (_, cs, k, v) => { try { return decode(k.toLowerCase() === 'b' ? unb64(v) : quoted(v.replace(/_/g, ' ')), cs) } catch { return v } })

type Headers = Record<string, string>
export const headers = (s: string): Headers => Object.fromEntries(s.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).flatMap(l => { const i = l.indexOf(':'); return i > 0 ? [[l.slice(0, i).toLowerCase(), l.slice(i + 1).trim()]] : [] }))
/** `raw` holds one byte per character. */
export function readMime(raw: string, depth = 0): { head: Headers; body: string; files: string[] } {
  const cut = raw.search(/\r?\n\r?\n/), head = headers(cut < 0 ? raw : raw.slice(0, cut)), rest = cut < 0 ? '' : raw.slice(cut).replace(/^\r?\n\r?\n/, '')
  const type = head['content-type'] ?? 'text/plain', bound = type.match(/boundary="?([^";]+)"?/i)?.[1]
  const name = `${head['content-disposition'] ?? ''};${type}`.match(/(?:file)?name\*?="?([^";]+)"?/i)?.[1]
  if (/^multipart\//i.test(type) && bound && depth < 8) {
    const parts = rest.split(`--${bound}`).slice(1).filter(x => !x.startsWith('--')).map(x => readMime(x.replace(/^\r?\n/, ''), depth + 1)), files = parts.flatMap(x => x.files)
    const texts = parts.filter(x => x.body)
    const plain = texts.find(x => /text\/plain/i.test(x.head['content-type'] ?? 'text/plain'))
    return { head, files, body: /alternative/i.test(type) ? (plain ?? texts[0])?.body ?? '' : texts.map(x => x.body).join('\n\n') }
  }
  if (/attachment/i.test(head['content-disposition'] ?? '') || !/^text\//i.test(type)) return { head, body: '', files: name ? [words(name)] : [] }
  const enc = (head['content-transfer-encoding'] ?? '').toLowerCase(), data = enc === 'base64' ? unb64(rest) : enc === 'quoted-printable' ? quoted(rest) : Uint8Array.from(rest, c => c.charCodeAt(0) & 255)
  const s = decode(data, type.match(/charset="?([^";\s]+)/i)?.[1])
  return { head, files: [], body: /html/i.test(type) ? s.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*\n\s*/g, '\n\n').trim() : s.trim() }
}

class Line {
  private buf: Uint8Array = new Uint8Array(0)
  constructor(private w: Wire) {}
  private async more() { const b = await this.w.read(); if (!b.length) throw new NetworkError('الاتصال اتقطع'); const n = new Uint8Array(this.buf.length + b.length); n.set(this.buf); n.set(b, this.buf.length); if (n.length > 3_000_000) throw new Error('الرد كبير جداً'); this.buf = n }
  async take(n: number) { while (this.buf.length < n) await this.more(); const r = this.buf.slice(0, n); this.buf = this.buf.slice(n); return r }
  async line() { let i; while ((i = this.buf.indexOf(10)) < 0) await this.more(); return latin(await this.take(i + 1)).replace(/\r?\n$/, '') }
  send(s: string | Uint8Array) { return this.w.write(typeof s === 'string' ? bytes(s) : s) }
}
const wrong = () => new ApiError(400, 'جوجل رفض الدخول. اتأكد من الإيميل ومن كلمة مرور التطبيقات (16 حرف)')
async function withWire<T>(p: Platform, host: 'imap.gmail.com' | 'smtp.gmail.com', port: number, fn: (l: Line) => Promise<T>) {
  if (!p.tls) throw new Error('الإيميل غير متاح على الجهاز ده')
  const w = await p.tls(host, port)
  try { return await fn(new Line(w)) } finally { await w.close().catch(() => {}) }
}
type Reply = { line: string; data: Uint8Array[] }
export type Imap = (...parts: (string | Uint8Array)[]) => Promise<Reply[]>
export const quote = (s: string) => `"${s.replace(/[\r\n]/g, '').replace(/(["\\])/g, '\\$1')}"`
export const imap = <T>(p: Platform, a: Account, fn: (cmd: Imap) => Promise<T>) => withWire(p, 'imap.gmail.com', 993, async l => {
  let n = 0
  await l.line()
  /** Uint8Array parts are sent as literals, after the server says it is ready for them. */
  const cmd: Imap = async (...parts) => {
    const tag = `a${++n}`, out: Reply[] = []
    let s = `${tag} `
    for (const x of parts) if (typeof x === 'string') s += x; else {
      await l.send(`${s}{${x.length}}\r\n`); s = ''
      const r = await l.line(); if (!r.startsWith('+')) throw new Error(`Gmail: ${r.slice(0, 200)}`)
      await l.send(x)
    }
    await l.send(`${s}\r\n`)
    for (;;) {
      const r: Reply = { line: await l.line(), data: [] }
      for (let m; (m = r.line.match(/\{(\d+)\}$/));) { r.data.push(await l.take(+m[1])); r.line += await l.line() }
      if (r.line.startsWith(`${tag} `)) { if (!r.line.startsWith(`${tag} OK`)) throw r.line.includes('AUTHENTICATIONFAILED') || n === 1 ? wrong() : new Error(`Gmail: ${r.line.slice(0, 200)}`); return out }
      out.push(r)
    }
  }
  await cmd(`LOGIN ${quote(a.user)} ${quote(a.pass)}`)
  return fn(cmd)
})
const headLine = (h: Headers) => `من: ${words(h.from ?? '')} | ${words(h.subject ?? '(من غير عنوان)')} | ${h.date ?? ''}`
export const searchMail = (p: Platform, a: Account, query: string, max: number) => imap(p, a, async cmd => {
  await cmd('EXAMINE INBOX')
  const found = await cmd('UID SEARCH CHARSET UTF-8 X-GM-RAW ', bytes(query)), ids = (found.find(r => /^\* SEARCH/i.test(r.line))?.line.match(/\d+/g) ?? []).slice(-max)
  if (!ids.length) return 'لا توجد رسائل'
  const list = await cmd(`UID FETCH ${ids.join(',')} (UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`)
  return list.filter(r => r.data.length).reverse().map(r => `id ${r.line.match(/UID (\d+)/)?.[1]}${r.line.includes('\\Seen') ? '' : ' (جديدة)'} | ${headLine(headers(latin(r.data[0])))}`).join('\n')
})
const fetchOne = async (cmd: Imap, id: string) => { await cmd('EXAMINE INBOX'); const r = (await cmd(`UID FETCH ${id} (BODY.PEEK[]<0.600000>)`)).find(x => x.data.length); if (!r) throw new Error('الرسالة غير موجودة'); return readMime(latin(r.data[0])) }
export const readMail = (p: Platform, a: Account, id: string) => imap(p, a, async cmd => { const m = await fetchOne(cmd, id); return `${headLine(m.head)}\nإلى: ${words(m.head.to ?? '')}\n${m.files.length ? `مرفقات: ${m.files.join('، ')}\n` : ''}\n${m.body}` })
export const EMAIL = /^[\w.+%-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/
const encoded = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : [...s].reduce<string[]>((a, c) => { if (bytes(a.at(-1)! + c).length > 42) a.push(''); a[a.length - 1] += c; return a }, ['']).map(x => `=?UTF-8?B?${b64(bytes(x))}?=`).join('\r\n '))
type Letter = { to: string; subject: string; body: string; reply?: string }
async function compose(p: Platform, a: Account, m: Letter) {
  if (!EMAIL.test(m.to)) throw new Error('عنوان الإيميل غير صحيح')
  const old = m.reply ? await imap(p, a, cmd => fetchOne(cmd, m.reply!)) : null, ref = old?.head['message-id']?.match(/<[^<>\s]+>/)?.[0]
  const subject = m.subject.replace(/[\r\n]+/g, ' ').slice(0, 300)
  return [`From: <${a.user}>`, `To: <${m.to}>`, `Subject: ${encoded(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${hex(p.random(16))}@gmail.com>`, ...(ref ? [`In-Reply-To: ${ref}`, `References: ${ref}`] : []),
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', ...(b64(bytes(m.body)).match(/.{1,76}/g) ?? [''])].join('\r\n')
}
/** Puts a message in the person's own Drafts. Nothing is sent. */
export async function draftMail(p: Platform, a: Account, m: Letter) {
  const mail = await compose(p, a, m)
  await imap(p, a, async cmd => {
    // The folder's name follows the language of the account, so it is found by its mark.
    const box = (await cmd('LIST "" "*"')).map(r => r.line).find(l => /^\* LIST \([^)]*\\Drafts[^)]*\)/i.test(l))?.match(/\) (?:"[^"]*"|NIL) (.+)$/)?.[1]
    if (!box) throw new Error('مالقيتش فولدر المسودات في Gmail')
    await cmd(`APPEND ${box} (\\Draft) `, bytes(mail))
  })
}
export async function sendMail(p: Platform, a: Account, m: Letter) {
  const mail = await compose(p, a, m)
  await withWire(p, 'smtp.gmail.com', 465, async l => {
    const ask = async (s: string | null, want: number) => { if (s !== null) await l.send(`${s}\r\n`); let r; do r = await l.line(); while (r[3] === '-'); if (+r.slice(0, 3) !== want) throw r.startsWith('535') ? wrong() : new Error(`Gmail: ${r.slice(0, 200)}`) }
    await ask(null, 220); await ask('EHLO localhost', 250); await ask(`AUTH PLAIN ${b64(bytes(`\0${a.user}\0${a.pass}`))}`, 235)
    await ask(`MAIL FROM:<${a.user}>`, 250); await ask(`RCPT TO:<${m.to}>`, 250); await ask('DATA', 354); await ask(`${mail}\r\n.`, 250)
  })
}
