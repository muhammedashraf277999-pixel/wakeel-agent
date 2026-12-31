import { brandOf } from './brand'
import { tool } from './desk'
import { saveFile } from './files'
import { changeImage } from './image'
import { b64, unb64 } from './mail'
import { SEALED } from './page'
import { clearerAsked, picked } from './photo'
import type { Row } from './platform'
import type { RunCtx, Tool } from './tools'

// Changes to a picture that the person sent, each exactly what was asked. They are drawn on the device, so they cost nothing and the picture stays on it.
const LOOKS: Record<string, string> = { bw: 'grayscale(1)', old: 'sepia(.75) contrast(.95)', warm: 'sepia(.22) saturate(1.25)', cool: 'hue-rotate(-12deg) saturate(1.05) brightness(1.03)', vivid: 'saturate(1.45) contrast(1.1)', faded: 'saturate(.7) contrast(.88) brightness(1.08)', blur: 'blur(8px)' }
const SHAPES: Record<string, number> = { square: 1, story: 9 / 16, post: 4 / 5, wide: 16 / 9, circle: 1 }
const DOES = ['crop', 'fit', 'resize', 'rotate', 'flip', 'light', 'look', 'text', 'frame', 'background', 'hide', 'logo', 'join']
export type Step = { do: string } & Row
const num = (v: unknown, lo: number, hi: number, or: number) => { const n = Number(v); return v === undefined || v === null || v === '' || !Number.isFinite(n) ? or : Math.min(hi, Math.max(lo, n)) }
const hue = (v: unknown, or: string) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : or), pick = (v: unknown, l: string[], or: string) => (l.includes(String(v)) ? String(v) : or)
/** Only what is known goes into the drawing, each value inside its bounds. */
export function safeSteps(l: unknown): Step[] {
  // Joined first; words, logo and frame last, so a crop never cuts them.
  const turn = (s: Step) => (s.do === 'join' ? 0 : s.do === 'text' || s.do === 'logo' ? 2 : s.do === 'frame' ? 3 : 1)
  return (Array.isArray(l) ? l as Row[] : []).filter(s => s && DOES.includes(String(s.do))).slice(0, 12).map((s): Step => {
    switch (s.do) {
      case 'crop': return { do: 'crop', shape: pick(s.shape, Object.keys(SHAPES), ''), left: num(s.left, 0, 90, 0), top: num(s.top, 0, 90, 0), right: num(s.right, 0, 90, 0), bottom: num(s.bottom, 0, 90, 0) }
      case 'fit': return { do: 'fit', shape: pick(s.shape, Object.keys(SHAPES), 'square'), color: hue(s.color, '') }
      case 'resize': return { do: 'resize', width: num(s.width, 0, 4000, 0), height: num(s.height, 0, 4000, 0), percent: num(s.percent, 0, 400, 0) }
      case 'rotate': return { do: 'rotate', degrees: num(s.degrees, -360, 360, 90) }
      case 'flip': return { do: 'flip', way: pick(s.way, ['horizontal', 'vertical'], 'horizontal') }
      case 'light': return { do: 'light', brightness: num(s.brightness, -80, 100, 0), contrast: num(s.contrast, -80, 100, 0), color: num(s.color, -100, 100, 0) }
      case 'look': return { do: 'look', name: pick(s.name, Object.keys(LOOKS), 'vivid') }
      case 'text': return { do: 'text', text: String(s.text ?? '').slice(0, 300), place: pick(s.place, ['top', 'center', 'bottom'], 'bottom'), color: hue(s.color, '#ffffff'), size: pick(s.size, ['small', 'medium', 'large'], 'medium') }
      case 'frame': return { do: 'frame', color: hue(s.color, '#ffffff'), width: num(s.width, 1, 20, 4) }
      case 'background': return { do: 'background', color: hue(s.color, '') }
      case 'hide': return { do: 'hide', x: num(s.x, 0, 100, 0), y: num(s.y, 0, 100, 0), w: num(s.w, 1, 100, 20), h: num(s.h, 1, 100, 10) }
      case 'logo': return { do: 'logo', place: pick(s.place, ['top', 'bottom'], 'bottom') }
      default: return { do: 'join', way: pick(s.way, ['side', 'stack', 'grid'], 'side') }
    }
  }).sort((a, b) => turn(a) - turn(b))
}
/** The drawing itself, in a page with no network. It answers with size, kind and picture, or with what went wrong. */
export const editScript = (pictures: string[], steps: Step[], out: { type: string; kb: number }, logo = '') => `(async()=>{const S=${JSON.stringify(steps)},LOOK=${JSON.stringify(LOOKS)},R=${JSON.stringify(SHAPES)},F="'Segoe UI','Noto Sans Arabic','Noto Naskh Arabic',Tahoma,Arial,sans-serif";
const open=async s=>createImageBitmap(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))])),mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';return[c,g]};
const all=[];for(const s of ${JSON.stringify(pictures)}){const b=await open(s),k=Math.min(1,3000/Math.max(b.width,b.height)),[c,g]=mk(b.width*k,b.height*k);g.drawImage(b,0,0,c.width,c.height);all.push(c)}
let c=all[0],clear=false;const cover=(g,im,x,y,w,h)=>{const k=Math.max(w/im.width,h/im.height);g.drawImage(im,x+(w-im.width*k)/2,y+(h-im.height*k)/2,im.width*k,im.height*k)};
for(const s of S){const W=c.width,H=c.height;
if(s.do==='join'){if(all.length<2)return'ERR|one';const n=all.length,cols=s.way==='side'?n:s.way==='stack'?1:Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols),gap=12,top=Math.max(...all.map(a=>Math.min(1400,a.width))),w=Math.min(top,3600/cols),h=s.way==='grid'?w:0;
if(s.way==='side'){const hh=Math.min(1400,Math.max(...all.map(a=>a.height))),ws=all.map(a=>a.width*hh/a.height),k=Math.min(1,3800/ws.reduce((a,b)=>a+b,0)),[d,g]=mk(ws.reduce((a,b)=>a+b*k,0)+gap*(n-1),hh*k);g.fillStyle='#fff';g.fillRect(0,0,d.width,d.height);let x=0;all.forEach((a,i)=>{g.drawImage(a,x,0,ws[i]*k,hh*k);x+=ws[i]*k+gap});c=d}
else if(s.way==='stack'){const hs=all.map(a=>a.height*w/a.width),k=Math.min(1,3800/hs.reduce((a,b)=>a+b,0)),[d,g]=mk(w*k,hs.reduce((a,b)=>a+b*k,0)+gap*(n-1));g.fillStyle='#fff';g.fillRect(0,0,d.width,d.height);let y=0;all.forEach((a,i)=>{g.drawImage(a,0,y,w*k,hs[i]*k);y+=hs[i]*k+gap});c=d}
else{const[d,g]=mk(w*cols+gap*(cols-1),h*rows+gap*(rows-1));g.fillStyle='#fff';g.fillRect(0,0,d.width,d.height);all.forEach((a,i)=>{const x=(i%cols)*(w+gap),y=Math.floor(i/cols)*(h+gap);g.save();g.beginPath();g.rect(x,y,w,h);g.clip();cover(g,a,x,y,w,h);g.restore()});c=d}}
if(s.do==='crop'){let x=W*s.left/100,y=H*s.top/100,w=W-x-W*s.right/100,h=H-y-H*s.bottom/100;if(w<8||h<8)return'ERR|crop';const r=R[s.shape];if(r){if(w/h>r){const n=h*r;x+=(w-n)/2;w=n}else{const n=w/r;y+=(h-n)*.4;h=n}}const[d,g]=mk(w,h);if(s.shape==='circle'){g.beginPath();g.arc(d.width/2,d.height/2,Math.min(d.width,d.height)/2,0,7);g.clip();clear=true}g.drawImage(c,x,y,w,h,0,0,d.width,d.height);c=d}
if(s.do==='fit'){const r=R[s.shape],w=Math.max(W,H*r),[d,g]=mk(w,w/r);if(s.color){g.fillStyle=s.color;g.fillRect(0,0,d.width,d.height)}else{g.filter='blur('+Math.round(d.width/40)+'px) brightness(.85)';cover(g,c,-d.width*.05,-d.height*.05,d.width*1.1,d.height*1.1);g.filter='none'}const k=Math.min(d.width/W,d.height/H);g.drawImage(c,(d.width-W*k)/2,(d.height-H*k)/2,W*k,H*k);c=d}
if(s.do==='resize'){let w=s.width,h=s.height;if(s.percent){w=W*s.percent/100;h=H*s.percent/100}else if(w&&!h)h=H*w/W;else if(h&&!w)w=W*h/H;if(!w||!h)return'ERR|size';const k=Math.min(1,4000/Math.max(w,h));w*=k;h*=k;let from=c;while(from.width>w*2&&from.height>h*2){const[m,q]=mk(from.width/2,from.height/2);q.drawImage(from,0,0,m.width,m.height);from=m}const[d,g]=mk(w,h);cover(g,from,0,0,d.width,d.height);c=d}
if(s.do==='rotate'){const a=s.degrees*Math.PI/180,sn=Math.abs(Math.sin(a)),cs=Math.abs(Math.cos(a)),[d,g]=mk(W*cs+H*sn,W*sn+H*cs);if(s.degrees%90){g.fillStyle='#fff';g.fillRect(0,0,d.width,d.height)}g.translate(d.width/2,d.height/2);g.rotate(a);g.drawImage(c,-W/2,-H/2);c=d}
if(s.do==='flip'){const[d,g]=mk(W,H);if(s.way==='vertical'){g.translate(0,H);g.scale(1,-1)}else{g.translate(W,0);g.scale(-1,1)}g.drawImage(c,0,0);c=d}
if(s.do==='light'||s.do==='look'){const[d,g]=mk(W,H);g.filter=s.do==='look'?(s.name==='blur'?'blur('+Math.max(3,Math.round(Math.max(W,H)/90))+'px)':LOOK[s.name]):'brightness('+(1+s.brightness/100)+') contrast('+(1+s.contrast/100)+') saturate('+(1+s.color/100)+')';g.drawImage(c,0,0);c=d}
if(s.do==='frame'){const p=Math.round(Math.min(W,H)*s.width/100),[d,g]=mk(W+2*p,H+2*p);g.fillStyle=s.color;g.fillRect(0,0,d.width,d.height);g.drawImage(c,p,p);c=d}
if(s.do==='hide'){const g=c.getContext('2d'),x=W*s.x/100,y=H*s.y/100,w=Math.min(W-x,W*s.w/100),h=Math.min(H-y,H*s.h/100);if(w<1||h<1)return'ERR|hide';const n=6,[t,q]=mk(n,Math.max(1,Math.round(n*h/w)));q.drawImage(c,x,y,w,h,0,0,t.width,t.height);g.imageSmoothingEnabled=false;g.drawImage(t,x,y,w,h);g.imageSmoothingEnabled=true}
if(s.do==='background'){const g=c.getContext('2d'),im=g.getImageData(0,0,W,H),p=im.data,N=W*H,seen=new Uint8Array(N),st=new Int32Array(N);let n=0;const edge=[];for(let x=0;x<W;x+=4)edge.push(x,(H-1)*W+x);for(let y=0;y<H;y+=4)edge.push(y*W,y*W+W-1);
const m=[0,1,2].map(k=>edge.map(i=>p[i*4+k]).sort((a,b)=>a-b)[edge.length>>1]),near=(i,t)=>Math.abs(p[i*4]-m[0])+Math.abs(p[i*4+1]-m[1])+Math.abs(p[i*4+2]-m[2])<t;if(edge.filter(i=>near(i,90)).length<edge.length*.7)return'ERR|busy';
for(const i of edge)if(!seen[i]&&near(i,90)){seen[i]=1;st[n++]=i}let cut=n;while(n){const i=st[--n],x=i%W;for(const j of[x?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<N&&!seen[j]&&near(j,90)&&Math.abs(p[j*4]-p[i*4])+Math.abs(p[j*4+1]-p[i*4+1])+Math.abs(p[j*4+2]-p[i*4+2])<40){seen[j]=1;st[n++]=j;cut++}}
if(cut<N*.05||cut>N*.97)return'ERR|busy';for(let i=0;i<N;i++)if(seen[i])p[i*4+3]=0;else{const x=i%W;let q=0;if(x&&seen[i-1])q++;if(x<W-1&&seen[i+1])q++;if(i>=W&&seen[i-W])q++;if(i<N-W&&seen[i+W])q++;if(q)p[i*4+3]=q>1?90:160}g.putImageData(im,0,0);if(s.color){const[d,h]=mk(W,H);h.fillStyle=s.color;h.fillRect(0,0,W,H);h.drawImage(c,0,0);c=d}else clear=true}
if(s.do==='text'){const g=c.getContext('2d'),rtl=/[\\u0590-\\u08ff]/.test(s.text),M=W*.06;let z=Math.min(W,H*1.4)*({small:.05,medium:.075,large:.12})[s.size],L=[];const wrap=()=>{g.font='700 '+z+'px '+F;L=[];for(const part of s.text.split('\\n')){let l='';for(const w of part.split(' ')){const t=l?l+' '+w:w;if(l&&g.measureText(t).width>W-2*M){L.push(l);l=w}else l=t}L.push(l)}};wrap();while(z>10&&(L.length*z*1.4>H*.5||L.some(l=>g.measureText(l).width>W-2*M))){z*=.92;wrap()}
const lh=z*1.4,h=L.length*lh,y=s.place==='top'?M*.7:s.place==='center'?(H-h)/2:H-h-M*.7,v=parseInt(s.color.slice(1),16),dark=(v>>16)*.3+(v>>8&255)*.59+(v&255)*.11<120;const b=g.createLinearGradient(0,y-z,0,y+h+z),q=dark?'255,255,255':'0,0,0';b.addColorStop(0,'rgba('+q+',0)');b.addColorStop(.3,'rgba('+q+',.3)');b.addColorStop(.7,'rgba('+q+',.3)');b.addColorStop(1,'rgba('+q+',0)');g.fillStyle=b;g.fillRect(0,y-z,W,h+2*z);g.direction=rtl?'rtl':'ltr';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=z*.09;g.strokeStyle='rgba('+q+',.55)';g.fillStyle=s.color;L.forEach((l,i)=>{const yy=y+lh*(i+.5);g.strokeText(l,W/2,yy);g.fillText(l,W/2,yy)})}
if(s.do==='logo'){const g=c.getContext('2d'),b=await open(${JSON.stringify(logo)}),k=Math.min(W*.2/b.width,H*.14/b.height),w=b.width*k,h=b.height*k,m=Math.min(W,H)*.035,p=m*.35,x=W-w-m-p,y=s.place==='top'?m+p:H-h-m-p;g.fillStyle='rgba(255,255,255,.88)';g.fillRect(x-p,y-p,w+2*p,h+2*p);g.drawImage(b,x,y,w,h)}}
let type=${JSON.stringify(out.type)}||(clear?'image/png':'image/jpeg');if(type==='image/jpeg'){const[d,g]=mk(c.width,c.height);g.fillStyle='#fff';g.fillRect(0,0,d.width,d.height);g.drawImage(c,0,0);c=d}
const KB=${out.kb};let q=.92,u=c.toDataURL(type,q);while(KB&&u.length*.75>KB*1024&&(q>.4||c.width>200)){if(q>.45&&type!=='image/png')q-=.12;else{const[d,g]=mk(c.width*.8,c.height*.8);g.drawImage(c,0,0,d.width,d.height);c=d}u=c.toDataURL(type,q)}
return c.width+'x'+c.height+'|'+(u.match(/^data:([^;]+)/)||[])[1]+'|'+u.split(',')[1]})()`
const WRONG: Record<string, string> = { one: 'الدمج محتاج صورتين أو أكتر. اطلب من صاحبك يبعتهم مع بعض', crop: 'القص ده بيشيل الصورة كلها. قلّل النسب', size: 'اكتب width أو height أو percent', hide: 'المكان ده بره الصورة', busy: 'خلفية الصورة دي مليانة تفاصيل، والقص على الجهاز بينفع مع الخلفية السادة بس. جرّب change_picture لو متاح، وإلا قوله إن محتاجة خلفية سادة' }

const SAY: Record<string, (s: Step) => string> = {
  crop: s => (s.shape === 'circle' ? 'قص دايرة' : s.shape ? `قص ${NAMES[s.shape as string]}` : 'قص الأطراف'), fit: s => `مقاس ${NAMES[s.shape as string]} من غير قص`, resize: () => 'تغيير المقاس', rotate: s => `لف ${s.degrees} درجة`, flip: () => 'قلب', light: () => 'الإضاءة والألوان', look: s => ({ bw: 'أبيض وأسود', old: 'شكل قديم', warm: 'ألوان دافية', cool: 'ألوان باردة', vivid: 'ألوان أقوى', faded: 'ألوان هادية', blur: 'تغبيش' })[s.name as string] ?? '', text: s => `كتابة "${s.text}"`, frame: () => 'برواز', background: s => (s.color ? 'تغيير لون الخلفية' : 'شيل الخلفية'), hide: () => 'إخفاء جزء', logo: () => 'اللوجو', join: () => 'دمج الصور' }
const NAMES: Record<string, string> = { square: 'مربع', story: 'ستوري', post: 'بوست', wide: 'عريض', circle: 'دايرة' }
const S = (description: string, more: object = {}) => ({ type: 'string', description, ...more }), N = (description: string) => ({ type: 'number', description }), FILES = { type: 'array', maxItems: 10, items: { type: 'string' }, description: 'exact picture names, only for pictures other than the attached ones' }
const EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg' }

const edit = tool('تعديل صورة', 'edit_picture', "Do exactly what the user asked on their own picture, on the device, for free: crop, change size or format, rotate, flip, light and colors, black and white, write words, frame, remove or recolor a plain background, hide a part, add their logo, join pictures. Put every change they asked for in steps, in order, and nothing they did not ask for. Not for a clearer picture (enhance_picture) and not for adding or replacing things in the scene (change_picture).", {
  files: FILES,
  steps: { type: 'array', maxItems: 12, items: { type: 'object', required: ['do'], properties: { do: S('', { enum: DOES }), shape: S('crop or fit: square, story 9:16, post 4:5, wide 16:9, circle. fit keeps the whole picture', { enum: Object.keys(SHAPES) }), left: N('crop: percent cut from this side'), top: N(''), right: N(''), bottom: N(''), width: N('resize: pixels; frame: percent'), height: N('pixels'), percent: N('resize'), degrees: N('rotate, clockwise'), way: S('flip: horizontal, vertical. join: side, stack, grid'), brightness: N('light: -80 to 100'), contrast: N(''), color: { description: 'text, frame, background, fit: #rrggbb. light: number -100 to 100. background without a color becomes transparent' }, name: S('look', { enum: Object.keys(LOOKS) }), text: S('the exact words to write'), place: S('text: top, center, bottom'), size: S('text: small, medium, large'), x: N('hide: percent from the left'), y: N('percent from the top'), w: N('percent'), h: N('percent') } } },
  format: S('jpg, png or webp, if they asked', { enum: ['jpg', 'png', 'webp'] }), max_kb: N('largest file size, if they asked') }, [], async (a, x) => {
  if (!x.p.runPage) throw new Error('تعديل الصور مش متاح على الجهاز ده')
  const steps = safeSteps(a.steps), type = ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as Record<string, string>)[String(a.format)] ?? '', kb = num(a.max_kb, 10, 10_000, 0)
  if (!steps.length && !type && !kb) throw new Error('اكتب steps باللي صاحبك طلبه')
  if (steps.some(s => s.do === 'text' && !s.text)) throw new Error('اكتب الكلام اللي هيتكتب على الصورة في text')
  const logo = steps.some(s => s.do === 'logo') ? (await brandOf(x.db))?.logo ?? '' : ''; if (!logo && steps.some(s => s.do === 'logo')) throw new Error('مفيش لوجو محفوظ. صاحبك يضيفه من الأقسام > هوية البراند')
  const l = await picked(x, a.files), sets = steps.some(s => s.do === 'join') ? [l] : l.map(f => [f]), out: string[] = []
  for (const [i, set] of sets.entries()) {
    x.tick?.('بيعدل الصورة', i, sets.length)
    const r = await x.p.runPage(SEALED, editScript(set.map(f => b64(f.data)), steps, { type, kb }, logo), 90), [size, mime, body] = r.split('|')
    if (size === 'ERR') throw new Error(WRONG[mime] ?? 'التعديل ده ما نفعش')
    if (!body || !/^[A-Za-z0-9+/=]{8,}$/.test(body)) throw new Error('الصورة دي ما اتفتحتش. ابعتها jpg أو png')
    out.push(`تم حفظ ${await saveFile(x.db, x.uid(), `${set[0].name.replace(/\.\w+$/, '').replace(/ معدلة$/, '').slice(0, 80)} معدلة.${EXT[mime] ?? 'jpg'}`, unb64(body), x.runId)} (${size}، ${Math.max(1, Math.round(body.length * 0.75 / 1024))} كيلو)`)
  }
  return `${out.join('\n')}\nاللي اتعمل: ${[...steps.map(s => SAY[s.do](s)), type ? `تحويل ${EXT[type]}` : '', kb ? `تصغير لحد ${kb} كيلو` : ''].filter(Boolean).join('، ')}. الأصل موجود زي ما هو.`
}, { resumes: true })
const change = tool('تغيير جوه الصورة', 'change_picture', "Redraw the user's own picture with a change that drawing tools cannot do: another place or background, add or remove a thing, another style or color of an object. Uses the user's free Cloudflare account, so the picture goes there. The result is redrawn, so small details may differ. Never to undress, humiliate or change the face or body of a real person, or to put them where they were not.", { files: FILES, change: S('the change in full English: what changes, and what must stay exactly as it is') }, ['change'], async (a, x: RunCtx) => {
  const cf = x.images.cf; if (!cf) throw new Error('التغيير جوه الصورة نفسها محتاج حساب Cloudflare المجاني (مرة واحدة من الإعدادات > إنشاء الصور). من غيره أقدر أقص وأكتب وأغيّر الألوان والمقاس والخلفية السادة بـ edit_picture')
  if (!x.p.runPage) throw new Error('تعديل الصور مش متاح على الجهاز ده')
  const l = (await picked(x, a.files)).slice(0, 4); x.tick?.('بيغيّر الصورة', 0, 1)
  // The service takes pictures under 512 on each side, and gives back a larger one of the same shape.
  const small: Uint8Array[] = []; let box = [1024, 1024]
  for (const [i, f] of l.entries()) { const [size, , body] = (await x.p.runPage(SEALED, editScript([b64(f.data)], [], { type: 'image/jpeg', kb: 0 }).replace('3000/Math.max', '504/Math.max'), 60)).split('|'); if (!body) throw new Error('الصورة دي ما اتفتحتش. ابعتها jpg أو png'); small.push(unb64(body)); if (!i) { const [w, h] = size.split('x').map(Number), k = 1024 / Math.max(w, h); box = [w, h].map(n => Math.max(256, Math.round(n * k / 16) * 16)) } }
  const data = await changeImage(x.p, cf, String(a.change ?? '').slice(0, 1500), small, box)
  return `تم حفظ ${await saveFile(x.db, x.uid(), `${l[0].name.replace(/\.\w+$/, '').slice(0, 80)} بعد التغيير.${data[0] === 0x89 ? 'png' : 'jpg'}`, data, x.runId)}\nاترسمت من جديد بـ Cloudflare، فقول لصاحبك يراجع التفاصيل الصغيرة. الأصل موجود زي ما هو.`
}, { resumes: true })
export const editTools: Tool[] = [edit, change], EDITS = ['edit_picture', 'change_picture']

// ---------- plain orders on a picture, read by rules
const COLORS: [RegExp, string][] = [[/[أا]بيض|بيضا|white/i, '#ffffff'], [/[أا]سود|سودا|black/i, '#000000'], [/[أا]حمر|حمرا|red/i, '#d32f2f'], [/[أا]زرق|زرقا|blue/i, '#1565c0'], [/[أا]خضر|خضرا|green/i, '#2e7d32'], [/[أا]صفر|صفرا|yellow/i, '#fdd835'], [/دهبي|ذهبي|gold/i, '#c9a227'], [/رمادي|gr[ae]y/i, '#9e9e9e'], [/برتقالي|orange/i, '#ef6c00'], [/بنفسجي|purple/i, '#6a1b9a'], [/وردي|بمبي|pink/i, '#ec407a'], [/بني|brown/i, '#6d4c41'], [/سماوي|cyan/i, '#29b6f6']]
const colorIn = (s: string) => COLORS.find(c => c[0].test(s))?.[1], C = `(?:ال)?(?:${COLORS.map(c => c[0].source).join('|')})`
const SHAPE: [RegExp, string][] = [[/ستوري|ستورى|ريلز|طولي|story|reel|9 ?[:×x*] ?16/i, 'story'], [/بوست|[إاأ]?نستا(?:جرام)?|4 ?[:×x*] ?5|post|instagram/i, 'post'], [/عريض|يوتيوب|بالعرض|16 ?[:×x*] ?9|wide|youtube/i, 'wide'], [/داير[ةه]|مدور[ةه]?|circle|round/i, 'circle'], [/مربع[ةه]?|1 ?[:×x*] ?1|square/i, 'square']]
const SHAPE_S = SHAPE.map(s => s[0].source).join('|'), V = '(?:\\p{L}{0,3})?', DO = `(?:(?:و|ف)?(?:خل+ّ?ي|حو+ّ?ل|[اأإ]?عمل|غي+ّ?ر|رج+ّ?ع|[اأإ]?قلب)(?:ي|ها|ه|هالي|هولي|لي)*\\s*)?`
const FILL = /(?<!\p{L})[وف]?(?:و|ف|من فضلك|لو سمحت|ممكن|عايز(?:ك|ها|ه)?|محتاج|يا|وكيل|وكيلي|خل+ّ?ي(?:ها|ه|هالي)?|حو+ّ?ل(?:ها|ه|هالي)?|[اأإ]?عمل(?:ها|ه|هالي|لي)?|غي+ّ?ر(?:ها|ه)?|ابعت(?:ها|هالي)?|هات(?:ها|هالي)?|(?:ال)?صور[ةه]?|دي|ده|دول|لي|بس|كمان|شوي[ةه]|شويتين|على|عليها|فيها|ل|الى|إلى|لـ|في|من|كلها|لون|مقاس|بمقاس|شكل|بشكل|تبقى|تكون|بحجم|حجم|حجمها|please|make|it|the|this|picture|image|photo|to|and|a|in|into|turn)(?!\p{L})/giu
/** The changes a message asks for, or null when any part of it is not understood. Then the whole message goes to the model, so nothing asked for is dropped. */
export function editAsk(text: string, pictures: number): { steps: Step[]; format?: string; max_kb?: number } | null {
  if (!pictures || text.length > 240 || /[؟?]/.test(text)) return null
  let s = ` ${text.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\u064b-\u0652]/g, '').replace(/(?<!\p{L})(و?)ت(?=شيل|قص|لف|كتب|حط|عمل|خل|حو|غي|قلب|دمج|صغ|كب|فت|غم|زو|ضيف|دو|غب|عكس|قل|ضغط|مسح)/gu, '$1').replace(/لـ\s*/g, 'ل ').replace(/\s+/g, ' ')} `; const at: { i: number; s: Step }[] = []; let format: string | undefined, max_kb: number | undefined
  const take = (re: string, fn: (m: RegExpMatchArray) => Step | null) => { const m = s.match(new RegExp(`(?<!\\p{L})(?:${re})(?!\\p{L})`, 'iu')); if (!m) return; const r = fn(m); if (r) at.push({ i: m.index!, s: r }); s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index! + m[0].length) }
  // Words to be written come out first, so what they say is never read as an order.
  take(`و?(?:[اأإ]?كتب|حط|ضيف|[اأإ]ضف|write|add)(?:ي|لي)?\\s*(?:عليها|فوقها|على الصورة|على الصوره|فيها|on it)?\\s*(?:كلمة|كلمه|جملة|جمله|نص|كلام|عبارة|the words?|text)?\\s*:?\\s*["«“'](?<q>[^"»”']{1,200})["»”'](?<after>(?:\\s*(?:من |في )?(?:فوق|تحت|(?:ال)?(?:نص|وسط)|top|bottom|center|(?:ب?(?:ال)?لون )?${C}|(?:ب?خط )?(?:كبير|صغير|big|small))(?!\\p{L}))*)`, m => { const z = m.groups!.after, place = /فوق|top/.test(z) ? 'top' : /(?:ال)?(?:نص|وسط)|cent|middle/.test(z) ? 'center' : 'bottom'; return { do: 'text', text: m.groups!.q.trim(), place, color: colorIn(z) ?? '#ffffff', size: /كبير|big/.test(z) ? 'large' : /صغير|small/.test(z) ? 'small' : 'medium' } })
  if (/(?<!\p{L})و?(?:[اأإ]?كتب|write)/iu.test(s)) return null // words without quotes may run on into the next order
  take(`${DO}(?:ال)?(?:ابيض|أبيض)\\s*(?:و\\s*)?(?:في\\s*)?(?:ال)?(?:اسود|أسود)|black ?(?:and|&) ?white|b&w`, () => ({ do: 'look', name: 'bw' }))
  take(`و?(?:شيل|[اأإ]مسح|احذف|فر+غ|remove)(?:ي|لي)?\\s*(?:ال)?(?:خلفي[ةه]|background)(?:\\s*(?:من الصورة|من وراها|بتاعتها))?|(?:من غير|بدون) خلفي[ةه]|(?:خلفي[ةه]\\s*)?شفاف[ةه]?`, () => ({ do: 'background' }))
  take(`${DO}(?:ال)?(?:خلفي[ةه]|background)(?:ها)?\\s*(?:ل|لون|تبقى|لونها)?\\s*(?:ل?لون)?\\s*(?:ل)?(?<c>${C})`, m => ({ do: 'background', color: colorIn(m.groups!.c)! }))
  const back = at.find(z => z.s.do === 'background' && !z.s.color); if (back) take(`${DO}(?:لونها\\s*|لون\\s*)?(?<c>${C})`, m => { back.s.color = colorIn(m.groups!.c)!; return null })
  take(`و?(?:حط|ضيف|[اأإ]?عمل|add)?(?:ي|لي|لها|ليها)*\\s*(?:برواز|[إا]طار|فريم|frame|border)(?:\\s*(?:ب?لون)?\\s*(?<c>${C}))?`, m => ({ do: 'frame', color: colorIn(m.groups!.c ?? '') ?? '#ffffff' }))
  take(`و?(?:حط|ضيف|add)(?:ي|لي)?\\s*(?:عليها\\s*)?(?:ال)?(?:لوجو|شعار|logo)(?:\\s*(?:بتاعي|بتاعنا))?(?:\\s*(?:عليها|على الصورة))?(?:\\s*(?<p>فوق|تحت))?`, m => ({ do: 'logo', place: m.groups!.p === 'فوق' ? 'top' : 'bottom' }))
  if (pictures > 1) take(`و?(?:[اأإ]?دمج|جم+ع|لز+ق|ضم|join|merge|combine)(?:ي|لي|هم|هملي)*\\s*(?:ال)?(?:صور|صورتين|pictures|images)?(?:\\s*(?:دول|دي))?(?:\\s*(?:مع بعض|سوا|في صورة(?: واحدة)?|في صوره(?: واحده)?|في واحدة))*(?:\\s*(?<w>جنب بعض|فوق بعض|تحت بعض|كولاج))?`, m => ({ do: 'join', way: /فوق|تحت/.test(m.groups!.w ?? '') ? 'stack' : /كولاج/.test(m.groups!.w ?? '') ? 'grid' : 'side' }))
  take(`و?(?:قص|كروب|crop)${V}\\s*(?:الصورة|الصوره)?\\s*(?:على|ل|بشكل|مقاس|بمقاس)?\\s*(?:شكل|مقاس)?\\s*(?:ال)?(?<s>${SHAPE_S})`, m => ({ do: 'crop', shape: SHAPE.find(z => z[0].test(m.groups!.s))![1] }))
  take(`${DO}(?:الصورة|الصوره)?\\s*(?:على|ل)?\\s*(?:مقاس|بمقاس|حجم|بحجم|شكل|بشكل)?\\s*(?:ال)?(?<s>${SHAPE_S})(?<k>\\s*من غير (?:ما )?(?:قص|تقص)${V})?`, m => { const shape = SHAPE.find(z => z[0].test(m.groups!.s))![1]; return { do: m.groups!.k ? 'fit' : 'crop', shape } })
  take(`و?(?:لف|دو+ر|rotate)${V}\\s*(?:الصورة|الصوره)?\\s*(?:(?<n>\\d{1,3})\\s*(?:درج[ةه]|°)?)?\\s*(?:(?:على |ناحية |لل?)?(?<w>اليمين|يمين|الشمال|شمال|اليسار|يسار|right|left))?`, m => ({ do: 'rotate', degrees: (Number(m.groups!.n) || 90) * (/شمال|يسار|left/i.test(m.groups!.w ?? '') ? -1 : 1) }))
  take(`و?[اأإ]?(?:قلب|عكس|flip|mirror)${V}\\s*(?:الصورة|الصوره)?(?:\\s*(?<w>بالعرض|بالطول|راسي|أفقي|افقي|مراية|زي المراية))?`, m => ({ do: 'flip', way: /طول|راسي/.test(m.groups!.w ?? '') ? 'vertical' : 'horizontal' }))
  take(`${DO}(?:و)?(?:ال)?(?:[أا]غمق|غم+ق(?:ها)?|darker)(?:\\s*شوي[ةه])?`, () => ({ do: 'light', brightness: -20, contrast: 5, color: 0 }))
  take(`${DO}(?:و)?(?:ال)?(?:[أا]فتح|فت+ح(?:ها)?|[أا]نور|نو+ر(?:ها)?|زود (?:ال)?[إا]ضاء[ةه]|brighter)(?:\\s*شوي[ةه])?`, () => ({ do: 'light', brightness: 20, contrast: 5, color: 0 }))
  take(`و?(?:زو+د|قو+ي)(?:ي|لي)?\\s*(?:ال)?(?:[أا]لوان|لون)(?:ها)?|${DO}(?:ال)?(?:[أا]لوان(?:ها)?) (?:[أا]قوى|[أا]زهى)`, () => ({ do: 'look', name: 'vivid' }))
  take(`و?(?:غب+ش|بلر|blur)${V}`, () => ({ do: 'look', name: 'blur' }))
  take(`${DO}(?:ل|الى |إلى )?(?:صيغ[ةه] )?(?<f>png|jpe?g|webp)`, m => { format = m.groups!.f.toLowerCase().replace('jpeg', 'jpg'); return null })
  take(`و?(?:صغ+ر|قل+ل|ضغط|[اأإ]ضغط|compress)${V}\\s*(?:ال)?(?:حجم(?:ها)?|مساحتها|مساحة)?\\s*(?:الصورة|الصوره)?\\s*(?:ل|لحد|[أا]قل من|تحت|عن)\\s*(?<n>\\d+(?:\\.\\d+)?)\\s*(?<u>كيلو(?: ?بايت)?|ك\\.?ب|kb|ميجا(?: ?بايت)?|mb)`, m => { max_kb = Math.round(Number(m.groups!.n) * (/ميجا|mb/i.test(m.groups!.u) ? 1024 : 1)); return null })
  take(`(?:و?(?:صغ+ر|كب+ر|resize)${V}\\s*|${DO})(?:الصورة|الصوره)?\\s*(?:على|ل)?\\s*(?:مقاس|بمقاس)?\\s*(?<w>\\d{2,4})\\s*(?:[x×*]|في)\\s*(?<h>\\d{2,4})(?:\\s*(?:بكسل|px))?`, m => ({ do: 'resize', width: +m.groups!.w, height: +m.groups!.h }))
  if (!at.length && !format && !max_kb) return null
  let left = s, was = ''; while (left !== was) { was = left; left = left.replace(FILL, ' ') }
  if (/[\p{L}\p{N}]/u.test(left)) return null
  const steps = safeSteps(at.sort((a, b) => a.i - b.i).map(z => z.s)); return { steps, ...(format ? { format } : {}), ...(max_kb ? { max_kb } : {}) }
}
/** It asks for something to be done to the picture, whether or not the rules above know how. */
export const editWish = (s: string) => /(?<!\p{L})و?(?:عد+ّ?ل|غي+ّ?ر|شيل|[اأإ]?مسح|احذف|قص|لف|دو+ر|[اأإ]?قلب|[اأإ]?دمج|كب+ر|صغ+ر|فت+ح|غم+ق|لو+ن|حط|ضيف|زو+د|[اأإ]?كتب|برواز|غب+ش|خل+ي|remove|crop|rotate|resize|replace|edit|change|add|write)(?:ي|ها|ه|هالي|هولي|هم|لي|لها)*(?!\p{L})/iu.test(s) && !/شيت|نوشن|notion|sheet|جدول|[إا]كسي?ل|excel|pdf|بوست(?!ر)|منشور|كابشن|[اأ]شرح|رسال|قايم|قائم|لينك|مواعيد|موعد|فيديو|video|caption/iu.test(s)
/** "Make it clearer" and nothing more. */
export const clearerOnly = (s: string) => clearerAsked(s, true) && !/[\p{L}\p{N}]/u.test(s.replace(/[\u064b-\u0652]/g, '').replace(/(?<!\p{L})(?:و)?(?:حسن|وضح|نضف|تحسين|توضيح|[أا]وضح|[أا]نقى|جود[ةه]|[أا]على|[أا]حسن|عالي[ةه]|جدا|لقطة|الشاشة|سكرين(?: ?شوت)?|الورق[ةه]|الفاتور[ةه]|(?:ال)?مستند|clearer|better|quality|enhance|sharpen|improve|hd)(?:ي|ها|ه|هالي|هولي|هم|لي)*(?!\p{L})/giu, ' ').replace(FILL, ' ').replace(FILL, ' '))
