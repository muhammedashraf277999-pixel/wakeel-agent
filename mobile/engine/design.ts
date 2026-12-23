import { setOf, type Look } from './themes'

/** Designs drawn on the device itself: no model, no internet, and Arabic words come out right, which picture models cannot do. */
export const SHAPES = { square: [1080, 1080], post: [1080, 1350], story: [1080, 1920], wide: [1600, 900], certificate: [1600, 1131] } as const
export type Design = { shape: keyof typeof SHAPES; title: string; subtitle: string; points: string[]; badge: string; footer: string; theme: Look; /** Base64 of a picture for the background. */ photo?: string; /** Base64 of the person's logo. */ logo?: string }
export function designScript(d: Design) {
  const [W, H] = SHAPES[d.shape], [main, , soft, deep, onDeep, line, pale] = setOf(d.theme).map(c => `#${c}`)
  return `(async()=>{const D=${JSON.stringify({ ...d, W, H, main, soft, deep, onDeep, line, pale }).replace(/</g, '\\u003c')},{W,H}=D,cert=D.shape==='certificate',c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
const rtl=/[\\u0590-\\u08ff]/.test(D.title+D.subtitle+D.points.join('')),F="'Segoe UI','Noto Sans Arabic','Noto Naskh Arabic',Tahoma,Arial,sans-serif",M=Math.round(W*.085),IN=W-2*M;let shot=null,logo=null;const pic=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return createImageBitmap(new Blob([u]))};if(D.logo)logo=await pic(D.logo);
if(D.photo)shot=await pic(D.photo);
const ink=cert?'#1D2B26':'#FFFFFF',dim=cert?'#5B6B64':D.onDeep;
if(cert){g.fillStyle=D.pale;g.fillRect(0,0,W,H);g.strokeStyle=D.main;g.lineWidth=10;g.strokeRect(36,36,W-72,H-72);g.lineWidth=2;g.strokeRect(58,58,W-116,H-116);g.fillStyle=D.main;for(const [x,y] of [[36,36],[W-36,36],[36,H-36],[W-36,H-36]]){g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillRect(-26,-26,52,52);g.restore()}}
else if(shot){const k=Math.max(W/shot.width,H/shot.height);g.drawImage(shot,(W-shot.width*k)/2,(H-shot.height*k)/2,shot.width*k,shot.height*k);const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,D.deep+'66');s.addColorStop(.45,D.deep+'99');s.addColorStop(1,D.deep+'F5');g.fillStyle=s;g.fillRect(0,0,W,H)}
else{const s=g.createLinearGradient(0,0,W,H);s.addColorStop(0,D.deep);s.addColorStop(1,D.main);g.fillStyle=s;g.fillRect(0,0,W,H);g.fillStyle='#FFFFFF';for(const [x,y,r,a] of [[rtl?0:W,0,W*.42,.06],[rtl?W*.12:W*.88,H*.06,W*.2,.07],[rtl?W:0,H,W*.36,.05]]){g.globalAlpha=a;g.beginPath();g.arc(x,y,r,0,7);g.fill()}g.globalAlpha=1}
g.direction=rtl?'rtl':'ltr';g.textBaseline='alphabetic';const mid=cert,X=mid?W/2:rtl?W-M:M;g.textAlign=mid?'center':rtl?'right':'left';
const wrap=(s,font,w)=>{g.font=font;const out=[];for(const p of String(s).split('\\n')){let l='';for(let word of p.split(/\\s+/).filter(Boolean)){if(g.measureText(l?l+' '+word:word).width<=w){l=l?l+' '+word:word;continue}if(l)out.push(l);while(g.measureText(word).width>w&&word.length>1){let n=word.length;while(n>1&&g.measureText(word.slice(0,n)).width>w)n--;out.push(word.slice(0,n));word=word.slice(n)}l=word}if(l)out.push(l)}return out};
const base=Math.min(W,H)/1080;
const lay=(k,y,draw)=>{const u=v=>v*k*base;let first=y;const say=(s,size,weight,color,gap,w=IN,x=X)=>{const font=weight+' '+u(size)+'px '+F;for(const l of wrap(s,font,w)){y+=u(size)*1.32;if(draw){g.font=font;g.fillStyle=color;g.fillText(l,x,y-u(size)*.3)}}y+=u(gap)};
if(D.badge){const font='700 '+u(34)+'px '+F;g.font=font;const w=Math.min(IN,g.measureText(D.badge).width+u(56)),h=u(66);if(draw){const x=mid?W/2-w/2:rtl?W-M-w:M;g.fillStyle=cert?D.main:'#FFFFFF';g.beginPath();g.roundRect(x,y,w,h,h/2);g.fill();g.fillStyle=cert?'#FFFFFF':D.deep;g.save();g.textAlign='center';g.fillText(D.badge,x+w/2,y+h*.66,w-u(30));g.restore()}y+=h+u(34)}
say(D.title,cert?76:92,800,cert?D.main:ink,18);if(draw){g.fillStyle=cert?D.main:'#FFFFFF';const w=u(130);g.fillRect(mid?W/2-w/2:rtl?W-M-w:M,y,w,u(8))}y+=u(44);
if(D.subtitle)say(D.subtitle,cert?64:44,cert?700:500,cert?ink:dim,34);
for(const p of D.points){if(mid)say(p,36,400,dim,10);else{const r=u(20),at=y;say(p,40,500,ink,20,IN-u(64),rtl?X-u(64):X+u(64));if(draw){const cx=rtl?X-r:X+r,cy=at+u(30);g.fillStyle='#FFFFFF';g.beginPath();g.arc(cx,cy,r,0,7);g.fill();g.strokeStyle=D.main;g.lineWidth=u(6);g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(cx-r*.42,cy+r*.02);g.lineTo(cx-r*.1,cy+r*.36);g.lineTo(cx+r*.46,cy-r*.34);g.stroke()}}}
return y-first};
const LH=logo?Math.round((cert?90:104)*base):0;if(logo){const k=Math.min(LH/logo.height,W*.34/logo.width),w=logo.width*k,h=logo.height*k,p=18*base,x=cert?W/2-w/2:rtl?W-M-w-p:M+p,y=cert?92:M;if(!cert){g.fillStyle='rgba(255,255,255,.94)';g.beginPath();g.roundRect(x-p,y-p*.7,w+2*p,h+p*1.4,16*base);g.fill()}g.drawImage(logo,x,y,w,h)}
const top=(cert?120:M)+(LH?LH+46*base:0),end=H-(D.footer?(cert?190:M+90*base):cert?120:M),room=end-top;let k=1.15;while(k>.3&&lay(k,0,false)>room)k-=.03;const h=lay(k,0,false);lay(k,shot&&!cert?end-h:top+(room-h)/2,true);
if(D.footer){const size=(cert?32:34)*base,font='600 '+size+'px '+F,l=wrap(D.footer,font,IN).slice(0,2);g.font=font;if(!cert){g.fillStyle='#FFFFFF';g.globalAlpha=.35;g.fillRect(M,H-M-64*base,IN,2);g.globalAlpha=1}g.fillStyle=cert?D.main:'#FFFFFF';l.forEach((s,i)=>g.fillText(s,X,(cert?H-120:H-M)-(l.length-1-i)*size*1.35))}
return shot?c.toDataURL('image/jpeg',.92):c.toDataURL('image/png')})()`
}
