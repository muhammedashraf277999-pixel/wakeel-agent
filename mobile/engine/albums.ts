import { z } from 'zod'
import { brandOn, contact, lookOf, type Brand } from './brand'
import { money, named } from './care'
import type { Q } from './db'
import { tool } from './desk'
import { saveFile } from './files'
import { flat } from './find'
import { dayOf } from './life'
import { esc, isRtl, paint } from './office'
import { b64, unb64 } from './mail'
import { SEALED } from './page'
import { ApiError, type Platform } from './platform'
import type { RunCtx, Tool } from './tools'

// Things kept with their pictures and made into one designed file: goods for sale, and the family. And any subject drawn as a map.
const S = (description: string) => ({ type: 'string', description }), act = (l: string[]) => ({ type: 'string', enum: l }), clean = (s: string) => s.replace(/[\\/:*?"<>|\n]/g, ' ').trim().slice(0, 60)
const js = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c'), id36 = z.string().regex(/^[0-9a-f-]{36}$/), text = (max: number) => z.string().trim().max(max)
const needPdf = (p: Platform) => { if (!p.pdf || !p.runPage) throw new ApiError(400, 'ملفات PDF مش متاحة هنا'); return p as Platform & Required<Pick<Platform, 'pdf' | 'runPage'>> }

// ---------- a map of a subject, and the tree of a family
export type Node = { t: string; c: Node[] }
/** Headings and indented points, as any model writes them. One root, four levels. */
export function outline(md: string, title = ''): Node {
  const root: Node = { t: title.trim(), c: [] }, at: { d: number; n: Node }[] = []; let head = 0, n = 0
  for (const line of md.split('\n')) {
    const h = line.match(/^\s*(#{1,6})\s+(.+)$/), li = h ? null : line.match(/^(\s*)(?:[-*•+]|\d{1,2}[.)])\s+(.+)$/), s = (h?.[2] ?? li?.[2] ?? line).replace(/[*_`#]+/g, '').trim().slice(0, 140); if (!s) continue
    if (h && h[1].length === 1 && (!root.t || flat(root.t) === flat(s))) { root.t = s; continue }
    if (!h && !li) { if (!root.t && !root.c.length) root.t = s; continue } // a loose line is not a point
    if (++n > 90) break; if (h) head = h[1].length; const d = h ? head : head + 1 + Math.floor(li![1].replace(/\t/g, '  ').length / 2), node = { t: s, c: [] }
    while (at.length && at.at(-1)!.d >= d) at.pop(); (at.length < 3 ? at.at(-1)?.n ?? root : at[2].n).c.push(node); if (at.length < 3) at.push({ d, n: node })
  }
  if (!root.t && root.c.length === 1 && root.c[0].c.length) return root.c[0]; return root
}
/** Drawn on the device. `one`: everything on one side, as a family tree is read. */
export const mapScript = (root: Node, one: boolean) => `(()=>{const R=${js(root)},ONE=${one},rtl=/[\\u0590-\\u08ff]/.test(JSON.stringify(R)),F="'Segoe UI','Noto Sans Arabic',Tahoma,Arial,sans-serif",C=['#0F7A5A','#2563A8','#B4570B','#7A3FA0','#B3261E','#0B7285','#6B7A0F','#A83279'],c=document.createElement('canvas');let g=c.getContext('2d');
const font=d=>(d===0?'700 27px ':d===1?'700 20px ':'17px ')+F,most=d=>d===0?300:d===1?230:270;
const wrap=(s,w)=>{const o=[];let l='';for(const k of s.split(/\\s+/)){const n=l?l+' '+k:k;if(g.measureText(n).width>w&&l){o.push(l);l=k}else l=n}if(l)o.push(l);if(o.length>4){o.length=4;o[3]=o[3].slice(0,-1)+'…'}return o};
const size=(n,d)=>{g.font=font(d);n.l=wrap(n.t||'؟',most(d));n.lh=d===0?38:d===1?30:26;const p=d===0?28:d===1?18:8;n.w=Math.max(...n.l.map(s=>g.measureText(s).width))+p*2;n.h=n.l.length*n.lh+(d===0?26:d===1?16:10);n.c.forEach(k=>size(k,d+1));n.g=d===0?26:d===1?12:8;n.S=n.c.reduce((a,k)=>a+k.H,0)+n.g*Math.max(0,n.c.length-1);n.H=Math.max(n.h,n.S)};
size(R,0);const put=(n,x,y,s,l)=>{n.x=s>0?x:x-n.w;n.y=y+(n.H-n.h)/2;kids(n,l||n.c,y+(n.H-n.S)/2,s)},kids=(n,l,y,s)=>{for(const k of l){k.s=s;put(k,s>0?n.x+n.w+56:n.x-56,y,s);y+=k.H+n.g}};
const A=[],B=[];if(ONE)A.push(...R.c);else{const half=R.S/2;let u=0;for(const k of R.c){(u<half||!A.length?A:B).push(k);u+=k.H+R.g}}const tall=l=>l.reduce((a,k)=>a+k.H,0)+R.g*Math.max(0,l.length-1),one=rtl?-1:1;R.x=-R.w/2;R.y=-R.h/2;
kids(R,A,-tall(A)/2,ONE?one:one<0?1:1);kids(R,B,-tall(B)/2,-1);let x0=R.x,x1=R.x+R.w,y0=R.y,y1=R.y+R.h;const each=(n,f,d,p,i)=>{f(n,d,p,i);n.c.forEach((k,j)=>each(k,f,d+1,n,d===0?j:i))};each(R,n=>{x0=Math.min(x0,n.x);x1=Math.max(x1,n.x+n.w);y0=Math.min(y0,n.y);y1=Math.max(y1,n.y+n.h)},0,null,0);
const W=x1-x0+80,H=y1-y0+80,k=Math.min(2,6000/Math.max(W,H),Math.sqrt(14e6/(W*H)));c.width=Math.round(W*k);c.height=Math.round(H*k);g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.scale(k,k);g.translate(40-x0,40-y0);g.lineCap='round';
each(R,(n,d,p,i)=>{if(!p)return;const s=n.s,a=s>0?p.x+p.w:p.x,b=s>0?n.x:n.x+n.w,y=p.y+p.h/2,z=d>1?n.y+n.h-2:n.y+n.h/2,v=d===2?p.y+p.h/2:d>2?p.y+p.h-2:y;g.strokeStyle=C[i%8];g.lineWidth=d===1?4:2;g.beginPath();g.moveTo(a,v);g.bezierCurveTo((a+b)/2,v,(a+b)/2,z,b,z);if(d>1)g.lineTo(s>0?n.x+n.w:n.x,z);g.stroke()},0,null,0);
each(R,(n,d,p,i)=>{if(d<2){g.fillStyle=d===0?'#10201a':C[i%8];g.beginPath();g.roundRect?g.roundRect(n.x,n.y,n.w,n.h,d===0?22:14):g.rect(n.x,n.y,n.w,n.h);g.fill()}g.fillStyle=d<2?'#fff':'#10201a';g.font=font(d);g.textAlign='center';g.textBaseline='middle';n.l.forEach((s,j)=>{g.direction=/[\\u0590-\\u08ff]/.test(s)?'rtl':'ltr';g.fillText(s,n.x+n.w/2,n.y+(d>1?2:0)+(d===0?13:d===1?8:4)+n.lh*(j+.5))})},0,null,0);
return c.toDataURL('image/png')})()`
async function drawMap(p: Platform, root: Node, one = false): Promise<Uint8Array> { if (!p.runPage) throw new ApiError(400, 'الرسم مش متاح على الجهاز ده'); const m = (await p.runPage(SEALED, mapScript(root, one), 60)).match(/^data:image\/png;base64,(.+)$/); if (!m) throw new ApiError(500, 'الرسم ما اتعملش. جرّب تاني'); return unb64(m[1]) }
export async function mindMap(p: Platform, q: Q, id: string, md: string, title: string, runId: string | null = null) { const root = outline(md, title); if (!root.c.length) throw new ApiError(400, 'اكتب الفكرة كعنوان وتحته نقط، كل نقطة في سطر وقبلها -'); return saveFile(q, id, `خريطة ${clean(root.t) || 'ذهنية'}.png`, await drawMap(p, root), runId) }

// ---------- pictures small enough to print many of them
async function smalls(p: Platform, q: Q, ids: (string | null)[], px: number): Promise<Map<string, string>> {
  const out = new Map<string, string>(), l = [...new Set(ids.filter((x): x is string => !!x))]
  for (let i = 0; i < l.length; i += 6) {
    const part = l.slice(i, i + 6), rows = await q.all<{ id: string; data: Uint8Array }>(`select id, data from file where mime like 'image/%' and id in (${part.map(() => '?').join(',')})`, ...part); if (!rows.length) continue
    const s = await p.runPage!(SEALED, `(async()=>{const o=[];for(const b of ${js(rows.map(r => b64(r.data)))}){try{const m=await createImageBitmap(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))])),k=Math.min(1,${px}/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(m.width*k));c.height=Math.max(1,Math.round(m.height*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(m,0,0,c.width,c.height);o.push(c.toDataURL('image/jpeg',.82))}catch(e){o.push('')}}return o.join('|')})()`, 60)
    s.split('|').forEach((u, n) => { if (rows[n] && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u)) out.set(rows[n].id, u) })
  }
  return out
}
const page = (title: string, body: string, brand: Brand | null) => paint(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(title)}</title><style>
@page{size:A4;margin:14mm;@bottom-center{content:counter(page);font:11px Arial;color:#5b6b64}}*{box-sizing:border-box}body{margin:0;font:15px/1.7 'Segoe UI','Noto Naskh Arabic','Noto Sans Arabic',Tahoma,Arial,sans-serif;color:#1d2b26;background:#fff;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cover{background:#0f7a5a;color:#fff;border-radius:22px;padding:44px 34px;margin-bottom:22px;break-inside:avoid}.cover h1{font-size:38px;line-height:1.3;margin:0}.cover p{margin:8px 0 0;font-size:17px}.cover img{max-height:78px;max-width:210px;background:#fff;border-radius:14px;padding:8px;margin-bottom:16px;display:block}.cover small{display:block;margin-top:18px;font-size:14px}
h2{color:#0f5a43;font-size:22px;margin:22px 0 10px;break-after:avoid}.two{display:flex;gap:14px;margin-bottom:14px;break-inside:avoid}.item{flex:1 1 0;min-width:0;border:1px solid #c9d3cf;border-radius:18px;overflow:hidden;background:#fff}.none{border:0}.item img,.blank{display:block;width:100%;height:235px;object-fit:contain;background:#f3f8f6}.in{padding:13px 16px 15px}.in b{display:block;font-size:18px;line-height:1.45}.in p{margin:3px 0 0;color:#5b6b64;font-size:14px}.price{display:inline-block;background:#e3f1eb;color:#0f5a43;font-weight:700;border-radius:12px;padding:3px 14px;margin-top:9px;font-size:17px}
.who{display:flex;gap:18px;border:1px solid #c9d3cf;border-radius:18px;padding:16px;margin-bottom:13px;break-inside:avoid}.who img,.face{width:112px;height:112px;border-radius:56px;object-fit:cover;flex:none;background:#e3f1eb;color:#0f5a43;font-size:44px;font-weight:700;text-align:center;line-height:112px}.who div{flex:1;min-width:0}.who b{font-size:20px}.who p{margin:3px 0 0}.dim{color:#5b6b64;font-size:14px}.tree{text-align:center;break-after:page}.tree img{max-width:100%;max-height:235mm}
</style></head><body>${body}</body></html>`, lookOf(undefined, brand, false))
const cover = (title: string, line: string, brand: Brand | null) => `<div class="cover">${brand?.logo ? `<img alt="" src="data:image/${atob(brand.logo.slice(0, 8)).startsWith('\x89PNG') ? 'png' : 'jpeg'};base64,${brand.logo}">` : ''}<h1 dir="auto">${esc(title)}</h1>${line ? `<p dir="auto">${esc(line)}</p>` : ''}${brand && contact(brand) ? `<small dir="auto">${esc(contact(brand))}</small>` : ''}</div>`

// ---------- goods for sale
export const goodShape = z.object({ name: text(100).min(2), price: z.number().positive().max(1e12).nullable().default(null), about: text(300).default(''), group: text(40).default(''), file: id36.nullable().default(null) }).strict()
export type Good = z.output<typeof goodShape> & { id: string }
type Goods = { title: string; line: string; coin: string; list: Good[] }
export const shopShape = z.object({ title: text(80), line: text(160), coin: z.string().regex(/^[A-Z]{3}$/) }).strict()
const goods: z.ZodType<Goods> = shopShape.strip().extend({ list: z.array(goodShape.strip().extend({ id: z.string() })) })
const kept = async <T>(q: Q, k: 'goods' | 'family', shape: z.ZodType<T>, none: T): Promise<T> => { try { const r = shape.safeParse(JSON.parse((await q.one<{ v: string }>(`select v from setting where k = '${k}'`))?.v ?? 'null')); return r.success ? r.data : none } catch { return none } }
const write = (q: Q, k: 'goods' | 'family', v: unknown) => q.run(`insert into setting (k, v) values ('${k}', ?) on conflict (k) do update set v = excluded.v`, JSON.stringify(v))
export const goodsOf = (q: Q) => kept(q, 'goods', goods, { title: '', line: '', coin: 'EGP', list: [] })
export async function putGood(q: Q, id: string, g: z.output<typeof goodShape>) { const o = await goodsOf(q), at = o.list.findIndex(x => x.id === id); if (at < 0 && o.list.length >= 120) throw new ApiError(409, 'الكتالوج فيه 120 منتج. امسح القديم الأول'); const list = at < 0 ? [...o.list, { ...g, id }] : o.list.map(x => (x.id === id ? { ...g, id } : x)); await write(q, 'goods', { ...o, list }); return `${at < 0 ? 'ضفت' : 'عدلت'} "${g.name}"${g.price ? ` بـ ${money(g.price, o.coin)}` : ' من غير سعر'}.` }
export const setShop = async (q: Q, s: z.output<typeof shopShape>) => write(q, 'goods', { ...await goodsOf(q), ...s })
export async function dropGood(q: Q, id: string) { const o = await goodsOf(q), list = o.list.filter(x => x.id !== id); if (list.length === o.list.length) return false; await write(q, 'goods', { ...o, list }); return true }
export function goodsPage(o: Goods, pics: Map<string, string>, brand: Brand | null) {
  const has = (x?: Good) => !!pics.get(x?.file ?? ''), groups = [...new Set(o.list.map(x => x.group))].sort((a, b) => Number(!a) - Number(!b)), one = (x: Good, beside?: Good) => `<div class="item">${has(x) ? `<img alt="" src="${pics.get(x.file!)}">` : has(beside) ? '<div class="blank"></div>' : ''}<div class="in" dir="auto"><b>${esc(x.name)}</b>${x.about ? `<p>${esc(x.about)}</p>` : ''}${x.price ? `<span class="price">${esc(money(x.price, o.coin))}</span>` : ''}</div></div>`
  return page(o.title || 'كتالوج', cover(o.title || brand?.name || 'كتالوج المنتجات', o.line || brand?.line || '', brand) + groups.map(g => { const l = o.list.filter(x => x.group === g), rows = []; for (let i = 0; i < l.length; i += 2) rows.push(`<div class="two">${one(l[i], l[i + 1])}${l[i + 1] ? one(l[i + 1], l[i]) : '<div class="item none"></div>'}</div>`); return `${g ? `<h2 dir="auto">${esc(g)}</h2>` : groups.length > 1 ? '<h2>منتجات تانية</h2>' : ''}${rows.join('')}` }).join(''), brand)
}
export async function goodsPdf(p: Platform, q: Q, id: string, runId: string | null = null) { const can = needPdf(p), o = await goodsOf(q); if (!o.list.length) throw new ApiError(400, 'ضيف منتج واحد على الأقل'); return saveFile(q, id, `${clean(o.title) || 'كتالوج'} ${dayOf()}.pdf`, await can.pdf(goodsPage(o, await smalls(can, q, o.list.map(x => x.file), 700), await brandOn(q))), runId) }

// ---------- the family
const year = z.string().trim().regex(/^(\d{4}(-\d\d-\d\d)?)?$/)
export const kinShape = z.object({ name: text(80).min(2), born: year.default(''), died: year.default(''), parents: z.array(z.string().max(40)).max(2).default([]), spouse: z.string().max(40).nullable().default(null), about: text(2000).default(''), file: id36.nullable().default(null) }).strict()
export type Kin = z.output<typeof kinShape> & { id: string }
type Family = { name: string; list: Kin[] }
const family: z.ZodType<Family> = z.object({ name: z.string(), list: z.array(kinShape.strip().extend({ id: z.string() })) })
export const familyOf = (q: Q) => kept(q, 'family', family, { name: '', list: [] })
export const nameFamily = async (q: Q, name: string) => write(q, 'family', { ...await familyOf(q), name })
export async function putKin(q: Q, id: string, k: z.output<typeof kinShape>) {
  const f = await familyOf(q), by = new Map(f.list.map(x => [x.id, x])), old = by.get(id); if (!old && f.list.length >= 300) throw new ApiError(409, 'الشجرة فيها 300 شخص، وده أقصى عدد')
  if ([...k.parents, ...(k.spouse ? [k.spouse] : [])].some(x => x === id || !by.has(x))) throw new ApiError(400, 'اختار الأب والأم والزوج من الناس اللي في الشجرة'); if (k.spouse && k.parents.includes(k.spouse)) throw new ApiError(400, 'مينفعش نفس الشخص يبقى والد وزوج'); if (k.born && k.died && k.died < k.born) throw new ApiError(400, 'سنة الوفاة قبل الميلاد')
  const up = (x: string, seen = new Set<string>()): boolean => { if (x === id) return true; if (seen.has(x)) return false; seen.add(x); return (by.get(x)?.parents ?? []).some(y => up(y, seen)) }; if (k.parents.some(x => up(x))) throw new ApiError(400, 'مينفعش حد يبقى ابن حفيده. راجع الأب والأم')
  const me = { ...k, id }, list = (old ? f.list.map(x => (x.id === id ? me : x)) : [...f.list, me]).map(x => (x.id === id ? x : x.id === k.spouse ? { ...x, spouse: id } : x.spouse === id || (k.spouse && x.spouse === k.spouse) ? { ...x, spouse: null } : x)) // a marriage is written on both sides
  await write(q, 'family', { ...f, list }); return `${old ? 'عدلت' : 'ضفت'} ${k.name}.`
}
export async function dropKin(q: Q, id: string) { const f = await familyOf(q), list = f.list.filter(x => x.id !== id).map(x => ({ ...x, parents: x.parents.filter(y => y !== id), spouse: x.spouse === id ? null : x.spouse })); if (list.length === f.list.length) return false; await write(q, 'family', { ...f, list }); return true }
const years = (k: Kin) => [k.born.slice(0, 4), k.died.slice(0, 4)].some(Boolean) ? `${k.born.slice(0, 4) || '؟'}${k.died ? ` - ${k.died.slice(0, 4)}` : ''}` : ''
/** Each person once: with the one they married, above their children. Someone who married in stands beside, not on a branch of their own. */
export function treeOf(f: Family): Node {
  const by = new Map(f.list.map(x => [x.id, x])), seen = new Set<string>(), born = (a: Kin, b: Kin) => (a.born || '9').localeCompare(b.born || '9')
  const make = (k: Kin): Node => { seen.add(k.id); const w = k.spouse && !seen.has(k.spouse) ? by.get(k.spouse) : undefined; if (w) seen.add(w.id); const say = (x: Kin) => `${x.name}${years(x) ? ` (${years(x)})` : ''}`; return { t: w ? `${say(k)} و${say(w)}` : say(k), c: f.list.filter(x => !seen.has(x.id) && x.parents.some(y => y === k.id || y === w?.id)).sort(born).flatMap(x => (seen.has(x.id) ? [] : [make(x)])) } }
  const top = f.list.filter(x => !x.parents.length && !(x.spouse && by.get(x.spouse)?.parents.length)).sort(born), root = { t: f.name || 'شجرة العيلة', c: [] as Node[] }; for (const k of [...top, ...f.list]) if (!seen.has(k.id)) root.c.push(make(k)); return root
}
const leaves = (n: Node): number => (n.c.length ? n.c.reduce((a, k) => a + leaves(k), 0) : 1)
/** Pictures that stay readable on a page: a wide family is drawn a branch at a time. */
export const sheets = (n: Node): Node[] => (leaves(n) <= 34 || !n.c.length ? [n] : [{ t: n.t, c: n.c.map(k => ({ t: k.t, c: [] })) }, ...n.c.flatMap(k => (k.c.length ? sheets(k) : []))])
export function familyPage(f: Family, trees: string[], pics: Map<string, string>) {
  const by = new Map(f.list.map(x => [x.id, x.name])), kids = (k: Kin) => f.list.filter(x => x.parents.includes(k.id)).map(x => x.name)
  return page(f.name || 'شجرة العيلة', cover(f.name || 'شجرة العيلة', `${f.list.length} ${f.list.length > 10 || f.list.length < 3 ? 'فرد' : 'أفراد'} · ${dayOf()}`, null) + trees.map(t => `<div class="tree"><img alt="" src="${t}"></div>`).join('') + [...f.list].sort((a, b) => (a.born || '9').localeCompare(b.born || '9')).map(k => `<div class="who">${pics.get(k.file ?? '') ? `<img alt="" src="${pics.get(k.file!)}">` : `<div class="face" style="flex:none">${esc([...k.name][0])}</div>`}<div dir="auto"><b>${esc(k.name)}</b>${years(k) ? ` <span class="dim">${years(k)}</span>` : ''}<p class="dim">${esc([k.parents.length ? `الأب والأم: ${k.parents.map(x => by.get(x)).filter(Boolean).join(' و')}` : '', k.spouse && by.get(k.spouse) ? `الزواج: ${by.get(k.spouse)}` : '', kids(k).length ? `الأولاد: ${kids(k).join('، ')}` : ''].filter(Boolean).join(' · '))}</p>${k.about ? k.about.split(/\n+/).map(s => `<p>${esc(s)}</p>`).join('') : ''}</div></div>`).join(''), null)
}
export async function familyPdf(p: Platform, q: Q, id: string, runId: string | null = null) { const can = needPdf(p), f = await familyOf(q); if (f.list.length < 2) throw new ApiError(400, 'ضيف شخصين على الأقل'); const trees: string[] = []; for (const n of sheets(treeOf(f))) trees.push(`data:image/png;base64,${b64(await drawMap(can, n, true))}`); return saveFile(q, id, `${clean(f.name) || 'شجرة العيلة'}.pdf`, await can.pdf(familyPage(f, trees, await smalls(can, q, f.list.map(x => x.file), 420))), runId) }

const photoOf = async (x: RunCtx, name: unknown) => { const n = String(name ?? '').trim(); if (!n) return null; const r = await x.db.one<{ id: string }>("select id from file where name = ? and mime like 'image/%' order by created_at desc limit 1", n); if (!r) throw new ApiError(404, `مفيش صورة اسمها "${n.slice(0, 80)}"`); return r.id }
export const albumTools: Tool[] = [
  tool('خريطة ذهنية', 'mind_map', 'Draw a mind map picture of any subject, file, page or video. Read the source first, then give the map as an outline: `# subject`, then `## branch`, then `- point`, and `  - detail` under it. 4 to 7 branches, 2 to 5 points each, every one a few words and not a sentence. It is drawn and saved as a picture.', { title: S('the subject in a few words'), outline: S('the outline') }, ['outline'], async (a, x) => `اتحفظ ${await mindMap(x.p, x.db, x.uid(), String(a.outline ?? '').slice(0, 20_000), String(a.title ?? '').slice(0, 100), x.runId)}`),
  tool('كتالوج المنتجات', 'catalogue', "The user's catalogue of goods with pictures and prices: add or change a product (photo: exact file name of its picture), list, remove, make (one designed PDF with the brand on it). Never invent a price. Write `about` from what is seen in the picture, in one short selling line with no invented facts.", { action: act(['add', 'list', 'remove', 'make']), name: S('the product'), price: { type: 'number' }, about: S('one line'), group: S('its category'), photo: S('file name'), title: S('for make: name of the catalogue') }, ['action'], async (a, x) => {
    const o = await goodsOf(x.db); if (a.action === 'list') return o.list.map(g => `- ${g.name}${g.price ? `: ${money(g.price, o.coin)}` : ''}${g.group ? ` (${g.group})` : ''}${g.file ? '' : ' [من غير صورة]'}`).join('\n') || 'الكتالوج فاضي.'
    if (a.action === 'make') { if (a.title) await x.db.tx(async q => setShop(q, { title: String(a.title).slice(0, 80), line: o.line, coin: o.coin })); return `اتحفظ ${await goodsPdf(x.p, x.db, x.uid(), x.runId)}` }
    if (a.action === 'remove') { const g = named(o.list, String(a.name ?? '')); await x.db.tx(q => dropGood(q, g.id)); return `شلت "${g.name}".` }
    const old = o.list.find(g => flat(g.name) === flat(String(a.name ?? ''))), r = goodShape.safeParse({ name: a.name, price: Number(a.price) > 0 ? Number(a.price) : old?.price ?? null, about: a.about ?? old?.about ?? '', group: a.group ?? old?.group ?? '', file: await photoOf(x, a.photo) ?? old?.file ?? null }); if (!r.success) throw new ApiError(400, 'اكتب اسم المنتج'); return x.db.tx(q => putGood(q, old?.id ?? x.uid(), r.data)) }),
  tool('شجرة العيلة', 'family_tree', "The user's family tree: add or change a person (parents and spouse by names already in the tree; add the oldest first), list, remove, make (one designed PDF book with the tree, pictures and stories). Write only what the user said.", { action: act(['add', 'list', 'remove', 'make']), name: S('the person'), born: S('YYYY or YYYY-MM-DD'), died: S('YYYY or YYYY-MM-DD'), parents: { type: 'array', items: { type: 'string' }, description: 'names of the father and the mother' }, spouse: S('name'), about: S('their story, as told'), photo: S('file name'), title: S('for make: name of the family') }, ['action'], async (a, x) => {
    const f = await familyOf(x.db); if (a.action === 'list') { const show = (n: Node, d: number): string => `${'  '.repeat(d)}- ${n.t}\n${n.c.map(k => show(k, d + 1)).join('')}`; return f.list.length ? show(treeOf(f), 0) : 'الشجرة فاضية.' }
    if (a.action === 'make') { if (a.title) await x.db.tx(q => nameFamily(q, String(a.title).slice(0, 80))); return `اتحفظ ${await familyPdf(x.p, x.db, x.uid(), x.runId)}` }
    if (a.action === 'remove') { const k = named(f.list, String(a.name ?? '')); await x.db.tx(q => dropKin(q, k.id)); return `شلت ${k.name}.` }
    const old = f.list.find(k => flat(k.name) === flat(String(a.name ?? ''))), r = kinShape.safeParse({ name: a.name, born: a.born ?? old?.born ?? '', died: a.died ?? old?.died ?? '', parents: Array.isArray(a.parents) && a.parents.length ? a.parents.map(n => named(f.list, String(n)).id) : old?.parents ?? [], spouse: a.spouse ? named(f.list, String(a.spouse)).id : old?.spouse ?? null, about: a.about ?? old?.about ?? '', file: await photoOf(x, a.photo) ?? old?.file ?? null }); if (!r.success) throw new ApiError(400, `بيانات مش مظبوطة: ${r.error.issues[0]?.path.join('.')}`); return x.db.tx(q => putKin(q, old?.id ?? x.uid(), r.data)) }) ]
