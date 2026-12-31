import type { Platform, Res } from './platform'
import { bytes, hex, NetworkError, text } from './platform'

/** The person's own Cloudflare account. Its free plan stops with an error at the daily limit and never charges. */
export type Cloudflare = { account: string; token: string }
const CF = 'https://api.cloudflare.com/client/v4/accounts/', SIZES: Record<string, [number, number]> = { square: [768, 768], wide: [1024, 576], tall: [576, 1024] }
const BANNED = /\b(nude|naked|nsfw|porn\w*|sexual|sexy|erotic|topless|undress\w*|hentai|lingerie)\b/i

/** The newer model first, which follows the words better. If it is not there for this account, the older one. */
export async function cloudflareImage(p: Platform, c: Cloudflare, prompt: string, shape = 'square', test = false): Promise<Uint8Array> {
  const run = (model: string, type: string, body: string | Uint8Array) => p.fetch(`${CF}${c.account}/ai/run/@cf/black-forest-labs/${model}`, { method: 'POST', timeout: 120_000, max: 20_000_000, headers: { authorization: `Bearer ${c.token}`, 'content-type': type }, body })
  const [width, height] = shape === 'square' ? [1024, 1024] : SIZES[shape] ?? [1024, 1024], mark = `w${hex(p.random(12))}`, said = prompt.slice(0, 2048)
  let r = test ? null : await run('flux-2-klein-4b', `multipart/form-data; boundary=${mark}`, bytes(`${Object.entries({ prompt: said, width, height }).map(([k, v]) => `--${mark}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join('')}--${mark}--\r\n`))
  if (!r || (r.status !== 200 && ![401, 403, 429].includes(r.status))) r = await run('flux-1-schnell', 'application/json', JSON.stringify({ prompt: shape === 'square' ? said : `${said.slice(0, 2000)}, ${shape} composition`, steps: test ? 1 : 8 }))
  return pictureIn(r)
}
/** The picture in Cloudflare's answer, or why there is none. */
function pictureIn(r: Res): Uint8Array {
  const j = (() => { try { return JSON.parse(text(r.body)) as { result?: { image?: string }; errors?: { code?: number; message?: string }[] } } catch { return {} } })()
  if (r.status === 401 || r.status === 403) throw new Error('Cloudflare رفض المفتاح. اتأكد من رقم الحساب، وإن المفتاح له صلاحية Workers AI.')
  if (r.status === 404 || (r.status === 400 && /account|route/i.test(j.errors?.[0]?.message ?? ''))) throw new Error('رقم حساب Cloudflare مش صحيح. انسخه من صفحة Workers AI.')
  if (r.status === 429 || /neurons|allocation/i.test(j.errors?.[0]?.message ?? '')) throw new Error('الصور المجانية في Cloudflare خلصت النهارده. بترجع 2 أو 3 الفجر بتوقيت مصر.')
  if (r.status !== 200 || !j.result?.image) throw new Error(`Cloudflare معملش الصورة: ${(j.errors?.[0]?.message ?? `خطأ ${r.status}`).slice(0, 200)}`)
  return Uint8Array.from(atob(j.result.image), x => x.charCodeAt(0))
}
/** A picture drawn again from the person's own ones, with one change. */
export async function changeImage(p: Platform, c: Cloudflare, change: string, pictures: Uint8Array[], [width, height]: number[]): Promise<Uint8Array> {
  if (!change.trim()) throw new Error('اكتب التغيير المطلوب')
  if (BANNED.test(change) || /عريان|عاري|ملط|(?<!\p{L})ملابس داخلي|[إا]باحي/u.test(change)) throw new Error('التعديل ده مش مسموح بيه')
  const mark = `w${hex(p.random(12))}`, parts: Uint8Array[] = Object.entries({ prompt: `${change}. Keep everything else in image 0 the same.`, width, height }).map(([k, v]) => bytes(`--${mark}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`))
  for (const [i, d] of pictures.entries()) parts.push(bytes(`--${mark}\r\ncontent-disposition: form-data; name="input_image_${i}"; filename="${i}.jpg"\r\ncontent-type: image/jpeg\r\n\r\n`), d, bytes('\r\n'))
  parts.push(bytes(`--${mark}--\r\n`)); const body = new Uint8Array(parts.reduce((n, z) => n + z.length, 0)); let at = 0; for (const z of parts) { body.set(z, at); at += z.length }
  return pictureIn(await p.fetch(`${CF}${c.account}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`, { method: 'POST', timeout: 120_000, max: 20_000_000, headers: { authorization: `Bearer ${c.token}`, 'content-type': `multipart/form-data; boundary=${mark}` }, body }))
}
/** A public service that needs no key: smaller pictures, one every 45 seconds, and anyone with the address can see the result. */
async function publicImage(p: Platform, prompt: string, shape: string): Promise<Uint8Array> {
  const [w, h] = SIZES[shape] ?? SIZES.square, url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 1200))}?width=${w}&height=${h}&safe=true&seed=${p.random(4).reduce((n, x) => n * 256 + x, 0) % 2_000_000_000}`
  for (let i = 0; ; i++) {
    const r = await p.fetch(url, { timeout: 180_000, max: 20_000_000 })
    if (r.status === 200 && r.headers['content-type']?.startsWith('image/')) return r.body
    if ((r.status === 402 || r.status === 429) && i < 2) { await new Promise(z => setTimeout(z, Math.min(Math.max(Number(r.headers['retry-after']) || 45, 1), 60) * 1000)); continue }
    if (r.status === 402 || r.status === 429) throw new Error('الموقع المجاني عليه زحمة. جرّب بعد شوية، أو اربط Cloudflare المجاني من الإعدادات > الصور.')
    if (r.status >= 500) throw new NetworkError('موقع الصور المجاني واقع دلوقتي')
    throw new Error(`موقع الصور رد بخطأ ${r.status}`)
  }
}
export async function makeImage(p: Platform, cf: Cloudflare | null, prompt: string, shape: string): Promise<{ data: Uint8Array; ext: string; by: string }> {
  if (BANNED.test(prompt)) throw new Error('الصورة دي مش مسموح بيها')
  const data = cf ? await cloudflareImage(p, cf, prompt, shape) : await publicImage(p, prompt, shape)
  const ext = data[0] === 0xff && data[1] === 0xd8 ? 'jpg' : data[0] === 0x89 && data[1] === 0x50 ? 'png' : data[0] === 0x52 && data[8] === 0x57 ? 'webp' : ''
  if (!ext) throw new Error('الرد مش صورة سليمة')
  return { data, ext, by: cf ? 'Cloudflare FLUX' : 'Pollinations' }
}
