import { sha256 } from '@noble/hashes/sha2.js'
import type { Q } from './db'
import { b64 } from './mail'
import { SEALED } from './page'
import { ApiError, hex, type Platform } from './platform'

// Reading words out of a picture on the device itself. Tesseract (Apache-2.0) and its data (MIT) are fetched once, when the person asks for them.
const CDN = 'https://cdn.jsdelivr.net/npm/'
/** Fixed versions, and refused unless they are byte for byte the ones that were tested. */
const PARTS = [
  { name: 'core', url: 'tesseract.js-core@6.1.2/tesseract-core-simd-lstm.wasm.js', size: 3954569, hash: '9d7c43fb206dc9f48475228b46bf35f888fa9e6259da2e67d5a75c77049f2dc7' },
  { name: 'ara', url: '@tesseract.js-data/ara@1.0.0/4.0.0_best_int/ara.traineddata.gz', size: 1661906, hash: 'f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639' },
  { name: 'eng', url: '@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz', size: 2952873, hash: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91' },
] as const
export const PACK_SIZE = PARTS.reduce((n, x) => n + x.size, 0)
export const hasPack = async (db: Q) => (await db.one<{ n: number }>('select count(*) as n from pack'))!.n === PARTS.length
export async function getPack(p: Platform, db: Q) {
  if (!p.runPage) throw new ApiError(400, 'القراءة من الصور مش متاحة على الجهاز ده')
  for (const x of PARTS) {
    if (await db.one('select 1 from pack where name = ?', x.name)) continue
    const r = await p.fetch(CDN + x.url, { timeout: 180_000, max: x.size + 1000 })
    if (r.status !== 200) throw new ApiError(502, `التحميل ما كملش (${r.status}). جرب تاني`)
    if (hex(sha256(r.body)) !== x.hash) throw new ApiError(502, 'الملف اللي وصل مش هو الأصلي، فاترفض. جرب تاني من شبكة تانية')
    await db.run('insert into pack (name, data) values (?, ?) on conflict (name) do nothing', x.name, r.body)
  }
}
const script = (pack: Record<string, string>, picture: string) => `(async()=>{const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),un=async s=>new Uint8Array(await new Response(new Blob([raw(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const im=await createImageBitmap(new Blob([raw(${JSON.stringify(picture)})])),k=Math.min(2600/Math.max(im.width,im.height),Math.max(1,Math.min(2,1200/im.width))),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);
const make=(0,eval)('(()=>{'+${JSON.stringify(pack.core)}+';return TesseractCore})()'),T=await make({print(){},printErr(){}});T.FS.writeFile('/ara.traineddata',await un(${JSON.stringify(pack.ara)}));T.FS.writeFile('/eng.traineddata',await un(${JSON.stringify(pack.eng)}));
const api=new T.TessBaseAPI();if(api.Init('/','ara+eng',1))throw new Error('init');T.FS.writeFile('/input',raw(c.toDataURL('image/png').split(',')[1]));api.SetImageFile(1,0);api.Recognize(null);return JSON.stringify({text:api.GetUTF8Text(),sure:api.MeanTextConf()})})()`
let turn: Promise<unknown> = Promise.resolve()
/** The words in a picture. One at a time, since each reading takes a few hundred megabytes for a moment. */
export function readPicture(p: Platform, db: Q, data: Uint8Array): Promise<string> {
  const go = async () => {
    const pack: Record<string, string> = {}
    for (const x of PARTS) { const row = await db.one<{ data: Uint8Array }>('select data from pack where name = ?', x.name); if (!row) throw new Error('قراءة النص من الصور لسه مش متحملة. حمّلها من الأدوات > نص من صورة'); pack[x.name] = x.name === 'core' ? new TextDecoder().decode(row.data) : b64(row.data) }
    const out = await p.runPage!(SEALED, script(pack, b64(data)), 120)
    let r: { text: string; sure: number }; try { r = JSON.parse(out) } catch { throw new Error('مقدرتش أقرا الصورة دي على الجهاز') }
    const text = r.text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\n{3,}/g, '\n\n').trim()
    if (!text || r.sure < 45) throw new Error('الكلام في الصورة مش واضح كفاية. صورها تاني من قريب وفي نور كويس')
    return text
  }
  const r = turn.then(go, go); turn = r.catch(() => {}); return r
}
