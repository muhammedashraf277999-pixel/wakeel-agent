import { sha256 } from '@noble/hashes/sha2.js'
import type { Q } from './db'
import { b64 } from './mail'
import { aside, SEALED } from './page'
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
const READ = `const T=await (0,eval)('(()=>{'+d.core+';return TesseractCore})()')({print(){},printErr(){}});T.FS.writeFile('/ara.traineddata',d.ara);T.FS.writeFile('/eng.traineddata',d.eng);
const api=new T.TessBaseAPI();if(api.Init('/','ara+eng',1))throw new Error('init');T.FS.writeFile('/input',d.picture);api.SetImageFile(1,0);api.Recognize(null);return JSON.stringify({text:d.boxes?api.GetTSVText(0):api.GetUTF8Text(),sure:api.MeanTextConf()})`
/** Mostly dark means a screenshot of a dark screen, not paper. It is turned over, so that its words are dark on white. */
const DARK = `const dim=(p)=>{let n=0,t=0;for(let i=0;i<p.length;i+=64){t++;if(p[i]*.3+p[i+1]*.59+p[i+2]*.11<100)n++}return n>t*.55},flip=p=>{for(let i=0;i<p.length;i+=4){p[i]=255-p[i];p[i+1]=255-p[i+1];p[i+2]=255-p[i+2]}};`
const script = (pack: Record<string, string>, picture: string, boxes = false) => `(async()=>{const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),un=async s=>new Uint8Array(await new Response(new Blob([raw(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const im=await createImageBitmap(new Blob([raw(${JSON.stringify(picture)})])),k=Math.min(2600/Math.max(im.width,im.height),Math.max(1,Math.min(2,1200/im.width))),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);${DARK}const all=g.getImageData(0,0,c.width,c.height);if(dim(all.data)){flip(all.data);g.putImageData(all,0,0)}
return ${aside(READ)}({picture:raw(c.toDataURL('image/png').split(',')[1]),core:${JSON.stringify(pack.core)},ara:await un(${JSON.stringify(pack.ara)}),eng:await un(${JSON.stringify(pack.eng)}),boxes:${boxes}})})()`
let turn: Promise<unknown> = Promise.resolve()
/** The words in a picture. One at a time, since each reading takes a few hundred megabytes for a moment. */
export function readPicture(p: Platform, db: Q, data: Uint8Array, boxes = false): Promise<string> {
  const go = async () => {
    const pack: Record<string, string> = {}
    for (const x of PARTS) { const row = await db.one<{ data: Uint8Array }>('select data from pack where name = ?', x.name); if (!row) throw new Error('قراءة النص من الصور لسه مش متحملة. حمّلها من الأدوات > نص من صورة'); pack[x.name] = x.name === 'core' ? new TextDecoder().decode(row.data) : b64(row.data) }
    const out = await p.runPage!(SEALED, script(pack, b64(data), boxes), 120)
    let r: { text: string; sure: number }; try { r = JSON.parse(out) } catch { throw new Error('مقدرتش أقرا الصورة دي على الجهاز') }
    const text = r.text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\n{3,}/g, '\n\n').trim()
    if (!text || r.sure < 45) throw new Error('الكلام في الصورة مش واضح كفاية. صورها تاني من قريب وفي نور كويس')
    return text
  }
  const r = turn.then(go, go); turn = r.catch(() => {}); return r
}

type Box = { x: number; y: number; w: number; h: number; s: string }
/** The rows and columns of a table, from where each word stands on the page. */
export function tableFrom(tsv: string): string[][] {
  const words = tsv.split('\n').map(l => l.split('\t')).filter(c => c[0] === '5' && +c[10] > 25 && c[11]?.trim() && !/^[|_\-—=.]+$/.test(c[11].trim())).map((c): Box => ({ x: +c[6], y: +c[7], w: +c[8], h: +c[9], s: c[11].replace(/[\u200e\u200f\u202a-\u202e|]/g, '').trim() })).filter(b => b.s)
  if (!words.length) return []
  const tall = [...words].sort((a, b) => a.h - b.h)[words.length >> 1].h, rows: { y: number; l: Box[] }[] = []
  for (const w of words.sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) { const y = w.y + w.h / 2, r = rows.at(-1); if (r && y - r.y < tall * 0.7) { r.l.push(w); r.y = r.l.reduce((n, z) => n + z.y + z.h / 2, 0) / r.l.length } else rows.push({ y, l: [w] }) }
  const rtl = (s: string) => /[\u0590-\u08ff]/.test(s), arabic = words.filter(w => rtl(w.s)).length > words.filter(w => /[a-z]/i.test(w.s)).length
  // Words close to each other are one cell.
  const cells = rows.map(r => r.l.sort((a, b) => a.x - b.x).reduce<{ x: number; end: number; l: Box[] }[]>((out, w) => { const c = out.at(-1); if (c && w.x - c.end < tall * 0.9) { c.l.push(w); c.end = Math.max(c.end, w.x + w.w) } else out.push({ x: w.x, end: w.x + w.w, l: [w] }); return out }, []))
  // A column ends where nearly no row has anything written. A title across the page does not count.
  const many = cells.filter(r => r.length > 1), right = Math.max(...words.map(w => w.x + w.w)), step = Math.max(2, tall / 6), cuts: number[] = []
  if (many.length) for (let x = 0, from = -1; x <= right + step; x += step) { const free = x <= right && many.filter(r => r.some(c => c.x <= x && c.end >= x)).length <= many.length * 0.1; if (free && from < 0) from = x; if (!free && from >= 0) { if (from > 0 && x - from >= tall * 0.4) cuts.push((from + x) / 2); from = -1 } }
  return cells.map(r => { const out = Array<string>(cuts.length + 1).fill(''); for (const c of r) { const at = cuts.filter(k => k < (c.x + c.end) / 2).length, s = (c.l.some(w => rtl(w.s)) ? [...c.l].reverse() : c.l).map(w => w.s).join(' '); out[at] = arabic && out[at] ? `${s} ${out[at]}` : [out[at], s].filter(Boolean).join(' ') } return arabic ? out.reverse() : out })
}
/** A photo of paper as a scanner gives it: the shadow and the color of the light taken out. */
export const cleanScript = (picture: Uint8Array, mono: boolean) => `(async()=>{const im=await createImageBitmap(new Blob([Uint8Array.from(atob(${JSON.stringify(b64(picture))}),c=>c.charCodeAt(0))])),k=Math.min(1,2200/Math.max(im.width,im.height)),W=Math.round(im.width*k),H=Math.round(im.height*k),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,W,H);
${DARK}const d=g.getImageData(0,0,W,H),p=d.data;if(dim(p)){if(!${mono})return c.toDataURL('image/jpeg',.9).split(',')[1];flip(p)}
const B=Math.max(8,Math.round(Math.max(W,H)/60)),bw=Math.ceil(W/B),bh=Math.ceil(H/B),paper=[];
for(let q=0;q<3;q++){const m=new Float32Array(bw*bh);for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){const l=[];for(let y=by*B;y<Math.min(H,(by+1)*B);y+=2)for(let x=bx*B;x<Math.min(W,(bx+1)*B);x+=2)l.push(p[(y*W+x)*4+q]);l.sort((a,b)=>a-b);m[by*bw+bx]=l[Math.floor(l.length*.85)]}
const s=new Float32Array(bw*bh);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){let t=0,n=0;for(let j=-2;j<3;j++)for(let i=-2;i<3;i++){const a=x+i,b=y+j;if(a>=0&&b>=0&&a<bw&&b<bh){t+=Math.max(m[b*bw+a],m[y*bw+x]*.8);n++}}s[y*bw+x]=t/n}paper.push(s)}
const at=(s,x,y)=>{const u=Math.max(0,Math.min(bw-1,x/B-.5)),v=Math.max(0,Math.min(bh-1,y/B-.5)),a=Math.floor(u),b=Math.floor(v),e=Math.min(bw-1,a+1),f=Math.min(bh-1,b+1),r=u-a,o=v-b;return (s[b*bw+a]*(1-r)+s[b*bw+e]*r)*(1-o)+(s[f*bw+a]*(1-r)+s[f*bw+e]*r)*o};
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,o=[0,1,2].map(q=>{const v=Math.min(1,p[i+q]/Math.max(40,at(paper[q],x,y)));return Math.max(0,Math.min(255,255*(v-.25)/.65))});if(${mono}){const l=o[0]*.3+o[1]*.59+o[2]*.11;p[i]=p[i+1]=p[i+2]=l}else{p[i]=o[0];p[i+1]=o[1];p[i+2]=o[2]}}
g.putImageData(d,0,0);return c.toDataURL('image/jpeg',.86).split(',')[1]})()`

/** The rows of a Markdown table, nothing added. Other lines keep a row of their own. */
export const tableIn = (s: string) => s.replace(/```\w*/g, '').split('\n').map(l => l.trim()).filter(l => l && !/^\|?[\s:|-]+\|?$/.test(l)).map(l => (l.includes('|') ? l.replace(/^\||\|$/g, '').split('|').map(c => c.replace(/\*\*/g, '').trim()) : [l]))
/** A number as a number. A code or a phone that starts with a zero stays as it is written. */
export function numberOf(s: string): string | number {
  const n = s.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/[,٬](?=\d{3}(\D|$))/g, '')
  return /^-?(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(n) ? Number(n) : s
}
