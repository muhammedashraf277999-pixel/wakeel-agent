import { z } from 'zod'
import { tool } from './desk'
import { b64, unb64 } from './mail'
import { SEALED } from './page'
import { ApiError, NetworkError, text, type Platform } from './platform'
import { picked } from './photo'
import type { Tool } from './tools'

// The barcode of a product, read on the device from lines across the picture, then its name from open lists.
const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'], G = L.map(s => [...s].reverse().join(''))
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
/** The last digit of a code proves the others. */
export const sound = (c: string) => /^(\d{8}|\d{12,14})$/.test(c) && [...c].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0
/** Widths of the light and dark bars along one line. Dark and light are told apart by what is near, for shadows. */
function bars(line: Uint8Array): { at: boolean; w: number[] } {
  const n = line.length, near = Math.max(12, Math.round(n / 24)), w: number[] = []; let at = false, dark = false, run = 0
  const lo = new Uint8Array(n), hi = new Uint8Array(n)
  for (let b = 0; b * near < n; b++) { let a = 255, z = 0; for (let i = Math.max(0, (b - 1) * near); i < Math.min(n, (b + 2) * near); i++) { a = Math.min(a, line[i]); z = Math.max(z, line[i]) } lo.fill(a, b * near, (b + 1) * near); hi.fill(z, b * near, (b + 1) * near) }
  for (let i = 0; i < n; i++) { const is = hi[i] - lo[i] > 24 && line[i] < (lo[i] + hi[i]) / 2; if (!i) { at = is; dark = is } if (is === dark) run++; else { w.push(run); run = 1; dark = is } }
  w.push(run); return { at, w }
}
/** The digit whose bars these four are most like, or nothing when they are like none. */
function digit(w: number[], i: number, sets: string[][]) {
  const all = w[i] + w[i + 1] + w[i + 2] + w[i + 3]; let best = 9, d = -1, set = 0
  sets.forEach((l, k) => l.forEach((p, n) => { let off = 0; for (let j = 0; j < 4; j++) off += Math.abs(w[i + j] * 7 / all - Number(p[j])); if (off < best) { best = off; d = n; set = k } }))
  return best < 1.9 ? { d, set, all } : null
}
function alongLine(line: Uint8Array): string[] {
  const { at, w } = bars(line), out: string[] = []
  for (let i = at ? 0 : 1; i + 43 <= w.length; i += 2) for (const half of [6, 4]) {
    const long = half * 8 + 11; if (i + long > w.length) continue
    const total = w.slice(i, i + long).reduce((a, b) => a + b, 0), one = total / (half * 14 + 11), like = (k: number) => w[k] > one * 0.4 && w[k] < one * 1.9
    if (![0, 1, 2].every(k => like(i + k) && like(i + long - 1 - k)) || ![0, 1, 2, 3, 4].every(k => like(i + 3 + half * 4 + k))) continue
    let code = '', kinds = ''
    for (let k = 0; k < half * 2; k++) { const left = k < half, r = digit(w, i + 3 + k * 4 + (left ? 0 : 5), left && half === 6 ? [L, G] : [L]); if (!r || Math.abs(r.all / one - 7) > 1.6) { code = ''; break } code += r.d; if (left) kinds += r.set ? 'G' : 'L' }
    if (!code) continue
    if (half === 6) { const f = FIRST.indexOf(kinds); if (f < 0) continue; code = `${f}${code}` }
    if (sound(code)) out.push(code)
  }
  return out
}
/** The code that most lines agree on. One line alone is not trusted. */
export function codeIn(lines: Uint8Array[]): string | null {
  const seen = new Map<string, number>(); for (const l of lines) for (const c of new Set([...alongLine(l), ...alongLine(l.slice().reverse())])) seen.set(c, (seen.get(c) ?? 0) + 1)
  const [a, b] = [...seen].sort((x, y) => y[1] - x[1]); return a && a[1] > 1 && a[1] > (b?.[1] ?? 0) ? a[0] : null
}
const N = 72, linesScript = (d: Uint8Array, turns: number[]) => `(async()=>{const im=await createImageBitmap(new Blob([Uint8Array.from(atob(${JSON.stringify(b64(d))}),c=>c.charCodeAt(0))])),out=[];for(const turn of ${JSON.stringify(turns)})for(const max of turn?[1200]:[1600,800]){const k=Math.min(1,max/Math.max(im.width,im.height)),W=Math.round(im.width*k),H=Math.round(im.height*k),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,W,H);g.translate(W/2,H/2);g.rotate(turn*Math.PI/180);g.drawImage(im,-W/2,-H/2,W,H);const p=g.getImageData(0,0,W,H).data,Y=(x,y)=>{const i=(y*W+x)*4;return p[i]*.3+p[i+1]*.59+p[i+2]*.11};
for(const down of [0,1]){const n=down?H:W,m=down?W:H;for(let j=0;j<${N};j++){const at=Math.min(m-2,Math.max(1,Math.round((j+.5)*m/${N}))),l=new Uint8Array(n);for(let i=0;i<n;i++)l[i]=down?(Y(at-1,i)+Y(at,i)+Y(at+1,i))/3:(Y(i,at-1)+Y(i,at)+Y(i,at+1))/3;let s='';for(let i=0;i<n;i+=8192)s+=String.fromCharCode.apply(null,l.subarray(i,i+8192));out.push(btoa(s))}}}return out.join('|')})()`
export async function readCode(p: Platform, picture: Uint8Array): Promise<string | null> {
  if (!p.runPage) throw new ApiError(400, 'قراية الباركود من صورة مش متاحة هنا. اكتب الرقم اللي تحته')
  // As it was taken first, then turned, for a code held at a slant.
  for (const turns of [[0], [22, -22, 45, -45]]) { const s = await p.runPage(SEALED, linesScript(picture, turns), 30); if (!/^[A-Za-z0-9+/=|]+$/.test(s)) throw new ApiError(400, 'الصورة دي ما اتفتحتش. ابعتها jpg أو png'); const c = codeIn(s.split('|').map(unb64)); if (c) return c }
  return null
}

export type Product = { code: string; name: string; brand: string; size: string; kind: string; by: string }
const open = z.object({ product: z.object({ product_name: z.string().optional(), product_name_ar: z.string().optional(), product_name_en: z.string().optional(), generic_name: z.string().optional(), brands: z.string().optional(), quantity: z.string().optional(), categories: z.string().optional() }).passthrough() }), list = z.object({ items: z.array(z.object({ title: z.string().optional(), brand: z.string().optional(), size: z.string().optional(), category: z.string().optional() }).passthrough()) })
const cut = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)
/** Its name from Open Food Facts and its sister lists, then from UPCitemdb. Only the number is sent. */
export async function productOf(p: Platform, code: string): Promise<Product | null> {
  if (!sound(code)) throw new ApiError(400, 'رقم الباركود ناقص أو فيه غلطة. راجع الأرقام'); let off = 0
  const get = async (url: string) => { try { const r = await p.fetch(url, { timeout: 15_000, max: 2_000_000, headers: { accept: 'application/json', 'user-agent': 'Wakeel/5.4' } }); if (r.status === 429 || r.status >= 500) { off++; return null } return r.status === 200 ? JSON.parse(text(r.body)) as unknown : null } catch (e) { if (e instanceof NetworkError) off++; return null } }
  const a = open.safeParse(await get(`https://world.openfoodfacts.org/api/v3/product/${code}?product_type=all&fields=product_name,product_name_ar,product_name_en,generic_name,brands,quantity,categories`)), f = a.success ? a.data.product : null, name = cut(f?.product_name_ar || f?.product_name || f?.product_name_en || f?.generic_name)
  if (f && name) return { code, name, brand: cut(f.brands), size: cut(f.quantity), kind: cut(f.categories?.split(',').slice(0, 2).join('، ')), by: '[Open Food Facts](https://world.openfoodfacts.org)' }
  const b = list.safeParse(await get(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`)), i = b.success ? b.data.items[0] : null; if (i && cut(i.title)) return { code, name: cut(i.title), brand: cut(i.brand), size: cut(i.size), kind: cut(i.category), by: '[UPCitemdb](https://www.upcitemdb.com)' }
  if (off > 1) throw new ApiError(503, 'مش قادر أوصل لقوايم المنتجات دلوقتي. جرّب كمان شوية'); return null
}
export const NO_CODE = 'مش شايف باركود واضح في الصورة. قرّب الكاميرا وخليه مفرود وفي نور كويس، أو اكتب الرقم اللي تحته.'
export const barcodeTool: Tool = tool('قراية باركود', 'product_code', 'Read the barcode in a picture (on the device), or a typed number, and find the name of the product. The open lists hold no prices: for the price search the web for the name, or for the number when the name is unknown, and say which shop and country each price is from.', { code: { type: 'string', description: 'the digits, when typed' }, files: { type: 'array', maxItems: 5, items: { type: 'string' }, description: 'only for pictures other than the attached ones' } }, [], async (a, x) => {
  const typed = String(a.code ?? '').replace(/\D/g, ''), codes = typed ? [typed] : [] as string[], out: string[] = []
  if (!typed) for (const f of await picked(x, a.files)) { const c = await readCode(x.p, f.data); if (c) codes.push(c); else out.push(`${f.name}: ${NO_CODE}`) }
  for (const c of codes) { const r = await productOf(x.p, c); out.push(r ? `الباركود ${c}: **${r.name}**${[r.brand, r.size].filter(Boolean).map(s => `، ${s}`).join('')}${r.kind ? `\nالنوع: ${r.kind}` : ''}\nالمصدر: ${r.by}` : `الباركود ${c}: مش موجود في القوايم المفتوحة. دوّر على الرقم نفسه بـ web_search، ولو مفيش نتيجة قول كده وماتخمنش اسم.`) }
  return out.join('\n\n')
}, { web: true })
