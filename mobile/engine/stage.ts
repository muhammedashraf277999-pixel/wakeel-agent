// The studio's stage: draws one scene frame by frame on the device and encodes it. No network, no model.
// It runs in a sealed page, so it is kept as text. No backticks or template holes inside.

import { FORMS, MOTION } from './motion'

export const PLACES = ['studio', 'home', 'office', 'class', 'street', 'night', 'cafe', 'shop', 'nature', 'beach', 'desert', 'clinic'] as const
export const POSES = ['stand', 'talk', 'wave', 'point', 'think', 'walk', 'cheer'] as const
export const MOODS = ['calm', 'happy', 'sad', 'surprised', 'serious'] as const
export const HAIRS = ['short', 'curly', 'long', 'bun', 'bald', 'hijab'] as const
export const LIGHTS = ['day', 'sunset', 'night', 'soft'] as const
export const COLORS = ['natural', 'warm', 'cool', 'cinema', 'mono'] as const
export const ANGLES = ['wide', 'medium', 'close'] as const
export const MOVES = ['still', 'in', 'out', 'right', 'left'] as const
export const CUTS = ['cut', 'fade', 'slide', 'zoom', 'wipe', 'whip', 'iris', 'flash'] as const
/** How the words on the screen are drawn. */ export const FACES = ['cairo', 'changa', 'lalezar', 'messiri'] as const
export const SUBS = ['words', 'pill', 'karaoke', 'lines', 'off'] as const, SPOTS = ['low', 'middle', 'high'] as const

export type Person = { skin: number; hair: (typeof HAIRS)[number]; hairColor: string; top: string; bottom: string; beard: boolean; glasses: boolean; age: 'kid' | 'adult' | 'old'; man?: boolean }
export type Shot = {
  W: number; H: number; fps: number; frames: number; bitrate: number
  kind: 'drawn' | 'photo' | 'clip' | 'graphic'; /** What a scene of moving words shows, a line for each part: `text|value`. */ form: (typeof FORMS)[number]; lines: string[]; /** The frames where the picture is cut to another framing, the first one always 0. */ parts: number[]; /** The display font as WOFF2 in base64. */ font?: string; media?: string; mime?: string; /** Seconds into the clip where the scene starts. */ from: number
  place: (typeof PLACES)[number]; light: (typeof LIGHTS)[number]; color: (typeof COLORS)[number]; angle: (typeof ANGLES)[number]; move: (typeof MOVES)[number]
  people: { look: Person; pose: (typeof POSES)[number]; mood: (typeof MOODS)[number]; speaks: boolean }[]
  /** Small pictures that pop up beside the person, as emoji. */ things: string[]; title: string; accent: string
  subs: (typeof SUBS)[number]; spot: (typeof SPOTS)[number]; /** What is on the screen, with the first and last frame of each word. */ words: [string, number, number][]
  /** How far the mouth is open, 0 to 9, a digit for every frame. */ mouth: string
  cut: (typeof CUTS)[number]; /** The last picture of the scene before, without its words, as JPEG. */ before?: string; credit?: string; /** Base64 of the person's logo, shown small in a corner. */ logo?: string; /** The encoder that the scenes before were made with, so that all of them match. */ enc?: string
}

export const STAGE = String.raw`
const F="Show,'Cairo','IBM Plex Sans Arabic','Segoe UI','Noto Sans Arabic','Noto Naskh Arabic',Tahoma,Arial,sans-serif",TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,k)=>a+(b-a)*k,ease=k=>k*k*(3-2*k),pop=k=>{k=clamp(k);return 1+2.2*Math.pow(k-1,3)+1.2*Math.pow(k-1,2)};
const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const mix=(a,b,k)=>{const p=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),x=p(a),y=p(b);return '#'+x.map((v,i)=>Math.round(lerp(v,y[i],k)).toString(16).padStart(2,'0')).join('')};
const dark=(c,k)=>mix(c,'#0B1020',k),pale=(c,k)=>mix(c,'#FFFFFF',k);
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const bin=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const text64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};

// Colours of the light: sky top, sky bottom, tint laid over everything, how strong, sun or lamp colour.
const LIGHT={day:['#5FB4F0','#D8F0FF','#FFF6E0',.10,'#FFFDF0'],sunset:['#3B3A78','#FFB27A','#FF9A52',.30,'#FFE0A8'],night:['#0B1236','#2B3A78','#3A4C9C',.50,'#DDE8FF'],soft:['#BFD3E6','#F3F6FA','#FFFFFF',.06,'#FFFFFF']};
function paint(g,L){
  const box=(x,y,w,h,c,r=0)=>{g.fillStyle=c;g.beginPath();if(r)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h);g.fill()};
  const ball=(x,y,r,c,ry=r)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,r,ry,0,0,TAU);g.fill()};
  const poly=(c,...p)=>{g.fillStyle=c;g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill()};
  const fall=(x,y,w,h,a,b)=>{const s=g.createLinearGradient(0,y,0,y+h);s.addColorStop(0,a);s.addColorStop(1,b);g.fillStyle=s;g.fillRect(x,y,w,h)};
  const glow=(x,y,r,c,a=1)=>{const s=g.createRadialGradient(x,y,0,x,y,r);s.addColorStop(0,c);s.addColorStop(1,c+'00');g.globalAlpha=a;g.fillStyle=s;g.fillRect(x-r,y-r,r*2,r*2);g.globalAlpha=1};
  const shade=(x,y,w,a=.22)=>{const s=g.createRadialGradient(0,0,0,0,0,1);s.addColorStop(0,'rgba(8,12,30,'+a+')');s.addColorStop(1,'rgba(8,12,30,0)');g.save();g.translate(x,y);g.scale(w,w*.16);g.fillStyle=s;g.fillRect(-1,-1,2,2);g.restore()};
  const lit=L==='night'||L==='sunset';
  const sky=()=>{const [a,b,,,s]=LIGHT[L];fall(-3000,-2600,6000,2700,a,b);if(L==='night'){for(let i=0;i<160;i++)ball((rnd(i)-.5)*3600,-320-rnd(i+500)*1900,rnd(i+9)*2+.6,'rgba(255,255,255,'+(.3+rnd(i+70)*.7)+')');glow(420,-760,240,'#C9D8FF',.5);ball(420,-760,52,'#F4F6FF');ball(438,-770,46,'#26336E')}
    else if(L!=='soft'){const y=L==='sunset'?-330:-820;glow(430,y,L==='sunset'?620:420,s,.85);ball(430,y,L==='sunset'?74:56,'#FFFBE8')}
    for(let i=0;i<9;i++){const x=(i-4)*420+rnd(i)*200,y=-560-rnd(i+3)*620,k=.6+rnd(i+6);g.globalAlpha=L==='night'?.10:.75;const c=L==='sunset'?'#FFD9C0':'#FFFFFF';ball(x,y,80*k,c,22*k);ball(x-34*k,y-12*k,40*k,c,26*k);ball(x+22*k,y-20*k,48*k,c,34*k);g.globalAlpha=1}};
  const tree=(x,y,k,c)=>{shade(x,y,90*k);box(x-8*k,y-120*k,16*k,120*k,'#6B4A35',5*k);for(const [a,b,r] of [[0,-190,64],[-42,-150,46],[42,-152,48],[-20,-232,42],[26,-226,38]])ball(x+a*k,y+b*k,r*k,c);g.globalAlpha=.35;for(const [a,b,r] of [[-18,-214,34],[-44,-166,26],[20,-244,20]])ball(x+a*k,y+b*k,r*k,pale(c,.35));g.globalAlpha=1};
  const palm=(x,y,k)=>{shade(x,y,80*k);g.strokeStyle='#8A6244';g.lineWidth=17*k;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+34*k,y-170*k,x+12*k,y-330*k);g.stroke();for(let i=0;i<8;i++){const a=-Math.PI*(.02+i*.137);g.strokeStyle=i%2?'#2E8B57':'#3FA66B';g.lineWidth=15*k;g.beginPath();g.moveTo(x+12*k,y-330*k);g.quadraticCurveTo(x+12*k+Math.cos(a)*95*k,y-330*k+Math.sin(a)*120*k-10*k,x+12*k+Math.cos(a)*170*k,y-300*k+Math.sin(a)*60*k+30*k);g.stroke()}};
  const plant=(x,y,k)=>{shade(x,y,46*k);for(let i=0;i<9;i++){const a=-Math.PI*(.12+i*.095);g.fillStyle=i%2?'#2F8F63':'#46AF7E';g.save();g.translate(x,y-52*k);g.rotate(a);g.beginPath();g.ellipse(58*k,0,58*k,13*k,0,0,TAU);g.fill();g.restore()}poly('#E9E2D6',[x-32*k,y-60*k],[x+32*k,y-60*k],[x+23*k,y],[x-23*k,y]);poly('#D6CCBB',[x+8*k,y-60*k],[x+32*k,y-60*k],[x+23*k,y],[x+6*k,y])};
  const frame=(x,y,w,h,c)=>{box(x+5,y+8,w,h,'rgba(10,15,30,.16)',4);box(x,y,w,h,'#FFFFFF',4);box(x+9,y+9,w-18,h-18,c,2)};
  const lampRoof=(x,y,k=1)=>{box(x-1.5,y-900,3,900,'#39414F');poly('#2F3745',[x-40*k,y+30*k],[x+40*k,y+30*k],[x+15*k,y-8*k],[x-15*k,y-8*k]);ball(x,y+30*k,24*k,'#FFF3CC',8*k);glow(x,y+60*k,240*k,'#FFE9B0',lit?.5:.22)};
  const table=(x,y,w,h,c)=>{shade(x+w/2,y,w*.62);box(x+16,y-h,12,h,dark(c,.35),3);box(x+w-28,y-h,12,h,dark(c,.35),3);box(x,y-h-14,w,18,c,6);box(x,y-h+1,w,5,dark(c,.22),3)};
  const pane=(x,y,w,h)=>{const [a,b]=LIGHT[L];box(x-12,y-12,w+24,h+24,'#FFFFFF',6);fall(x,y,w,h,a,b);if(L==='night')for(let i=0;i<24;i++)ball(x+rnd(i)*w,y+rnd(i+40)*h*.6,1.4,'#FFFFFF');for(let i=0;i<7;i++){const bw=w/7,bh=h*(.16+rnd(i+w)*.34);box(x+i*bw,y+h-bh,bw-2,bh,L==='night'?'#1B2550':mix(b,'#5E7A99',.45));if(lit)for(let j=0;j<4;j++)if(rnd(i*9+j)>.4)box(x+i*bw+6+(j%2)*12,y+h-bh+9+(j>>1)*15,6,8,'#FFE08A')}box(x+w/2-4,y,8,h,'#FFFFFF');box(x,y+h/2-4,w,8,'#FFFFFF')};
  const room=(wall,floor,skirt='#FFFFFF')=>{fall(-3000,-2600,6000,2520,dark(wall,.18),pale(wall,.12));fall(-3000,-80,6000,1100,pale(floor,.12),dark(floor,.25));box(-3000,-92,6000,14,skirt)};
  const city=(base,n,seed,h0,h1,w)=>{for(let i=-n;i<=n;i++){const h=h0+rnd(i+seed)*h1,x=i*w+rnd(i+seed+5)*20,c=mix(base,LIGHT[L][1],.12+rnd(i+seed+8)*.22);box(x,-h,w-8,h,c);box(x+w-30,-h,22,h,'rgba(10,15,40,.10)');if(rnd(i+seed+2)>.6)box(x+w*.3,-h-34,5,34,c);for(let a=0;a<Math.floor((w-24)/24);a++)for(let b=0;b<Math.floor((h-30)/34);b++){const on=lit&&rnd(i*31+a*7+b*13+seed)>.42;box(x+13+a*24,-h+18+b*34,12,17,on?'#FFDF8E':L==='night'?'#26325F':pale(c,.35),1.5)}}};
  return {box,ball,poly,fall,glow,shade,sky,tree,palm,plant,frame,lampRoof,table,pane,room,city,lit};
}
// Each place: what is far, what is behind the people, and what passes in front. Feet stand at y = 0.
const PLACE={
  studio:[p=>{p.fall(-3000,-2600,6000,2580,dark(D.accent,.55),mix(D.accent,'#FFFFFF',.10));p.fall(-3000,-60,6000,1100,mix(D.accent,'#FFFFFF',.18),dark(D.accent,.45));p.glow(0,-330,760,pale(D.accent,.55),.75);p.glow(-620,-900,520,'#FFFFFF',.16);p.glow(620,-900,520,'#FFFFFF',.16)},p=>{for(const s of [-1,1]){p.box(s*430-4,-520,8,520,'#1C2333');p.poly('#1C2333',[s*430-46,-600],[s*430+46,-600],[s*430+34,-520],[s*430-34,-520]);p.box(s*430-40,-596,80,68,'#FFFFFF',6);p.glow(s*430,-560,230,'#FFFFFF',.35);p.shade(s*430,0,60)}}],
  home:[p=>{p.room('#E9DCCB','#B88A62');p.pane(-430,-560,250,270);p.box(-490,-600,46,470,'#C9785B',8);p.box(-166,-600,46,470,'#C9785B',8);p.box(-510,-612,410,12,'#7A5A44',6);p.frame(150,-520,120,150,'#7FB0A8');p.frame(290,-480,90,110,'#E7B25E')},p=>{p.shade(210,0,290);p.box(20,-190,390,120,'#4C7F88',30);p.box(0,-140,60,120,'#436F78',22);p.box(370,-140,60,120,'#436F78',22);p.box(40,-112,350,74,'#5E97A1',16);p.box(214,-112,3,74,'#436F78');p.box(70,-170,74,66,'#F0C66E',14);p.box(290,-170,74,66,'#E98C6B',14);p.box(36,-24,14,24,'#3B2C22');p.box(380,-24,14,24,'#3B2C22');p.plant(-330,0,1.25);p.box(486,-330,7,330,'#39414F');p.poly('#FFF0C9',[446,-330],[534,-330],[516,-410],[464,-410]);p.glow(490,-340,260,'#FFE3A0',p.lit?.7:.3)}],
  office:[p=>{p.room('#DCE4EC','#8C97A6');for(let i=-3;i<3;i++)p.pane(i*300+20,-600,260,330)},p=>{p.table(150,0,420,150,'#F2F4F7');p.box(300,-300,190,118,'#1D2433',8);p.box(308,-292,174,102,mix(D.accent,'#FFFFFF',.25),4);p.box(388,-182,14,18,'#2C3546');for(let i=0;i<5;i++)p.box(326+i*28,-206-i*11,16,16+i*11,'#FFFFFF',2);p.box(190,-186,60,8,'#E98C6B',2);p.box(194,-194,54,8,'#7FB0A8',2);p.plant(-420,0,1.5);p.lampRoof(-120,-640);p.lampRoof(360,-640)}],
  class:[p=>{p.room('#EFE7D6','#B08D66');p.box(-420,-560,840,350,'#7A5A3E',10);p.fall(-404,-544,808,318,'#1F5B49','#27705A');g2(p,c=>{c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=4;c.beginPath();c.arc(-300,-420,46,0,TAU);c.moveTo(-346,-420);c.lineTo(-254,-420);c.moveTo(250,-340);c.lineTo(250,-480);c.moveTo(250,-340);c.lineTo(380,-340);c.moveTo(250,-350);c.quadraticCurveTo(310,-360,370,-470);c.stroke()});p.box(-420,-214,840,12,'#C79A6B',4);p.box(-120,-222,46,8,'#FFFFFF',3)},p=>{for(const x of [-520,330]){p.table(x,0,200,120,'#D8A86E');p.box(x+50,-150,70,14,'#C9564B',3);p.box(x+54,-164,62,14,'#3D7EA6',3)}p.plant(560,0,1.2)}],
  street:[p=>{p.sky();p.city('#8FA6BF',14,3,260,380,150)},p=>{p.city('#C98F6B',7,21,210,160,230);p.box(-3000,-40,6000,44,'#CFC8BD');p.fall(-3000,4,6000,1100,'#6D7480','#454B57');for(let i=-9;i<9;i++)p.box(i*190,120,96,12,'#F3F0E6',3);p.tree(-400,-14,1.15,'#4B9A62');p.tree(470,-14,1,'#5BA86E')}],
  night:[p=>{p.sky();p.city('#22305F',14,7,280,460,130)},p=>{p.box(-3000,-34,6000,40,'#2A3355');p.fall(-3000,4,6000,1100,'#1D2442','#121730');for(const x of [-380,400]){p.box(x-4,-470,8,470,'#39456E');p.box(x-4,-474,74,8,'#39456E',4);p.ball(x+66,-464,16,'#FFF0C0',8);p.glow(x+66,-440,330,'#FFD98A',.55);p.shade(x,0,40)}}],
  cafe:[p=>{p.room('#D9B99A','#7A5238','#5A3B28');p.box(-560,-520,520,300,'#2B2F3A',10);g2(p,c=>{c.fillStyle='rgba(255,255,255,.75)';for(let i=0;i<5;i++){c.fillRect(-520,-480+i*48,150+rnd(i)*120,8);c.fillRect(-140,-480+i*48,46,8)}});for(let r=0;r<2;r++){p.box(80,-470+r*130,440,12,'#6B452D',3);for(let i=0;i<9;i++)p.box(96+i*47,-470+r*130-54+rnd(i+r)*14,28,54-rnd(i+r)*14,['#C9564B','#E7B25E','#7FB0A8','#F3EADB'][(i+r)%4],6)}},p=>{p.shade(-380,0,240);p.box(-600,-190,420,190,'#8A5A3B',8);p.box(-612,-204,444,18,'#F3EADB',6);p.box(-500,-290,120,86,'#39414F',10);p.box(-484,-270,88,18,'#AEB8C4',4);p.table(210,0,250,140,'#8A5A3B');p.box(300,-178,40,26,'#FFFFFF',8);p.ball(320,-178,20,'#5A3420',5);for(const x of [-300,40,340])p.lampRoof(x,-560,.9)}],
  shop:[p=>{p.room('#F1ECE4','#C9CDD4');for(let s=-2;s<2;s++)for(let r=0;r<4;r++){const x=s*330+20,y=-520+r*118;p.box(x,y+72,290,10,'#B9A58C',3);for(let i=0;i<8;i++){const c=['#E98C6B','#5E97A1','#F0C66E','#7A6BB0','#6FAF7B'][(i*3+r+s+9)%5],h=34+rnd(i+r*8+s*31)*32;p.box(x+10+i*35,y+72-h,27,h,c,4);p.box(x+13+i*35,y+72-h*.6,21,h*.26,'rgba(255,255,255,.75)',2)}}},p=>{p.shade(430,0,220);p.box(290,-170,330,170,mix(D.accent,'#FFFFFF',.1),10);p.box(278,-184,354,20,'#FFFFFF',6);p.box(380,-250,90,66,'#2B2F3A',6);p.box(388,-242,74,44,'#BDE3D4',3);p.plant(-470,0,1.3)}],
  nature:[p=>{p.sky();for(const [s,c,h] of [[1,'#7FA8B8',430],[2,'#6B9C94',320]]){const pts=[[-3000,0]];for(let i=-10;i<=10;i++)pts.push([i*220+rnd(i+s*9)*80,-h*(.35+rnd(i+s*17)*.65)]);pts.push([3000,0]);p.poly(mix(c,LIGHT[L()][1],.35),...pts)}},p=>{p.fall(-3000,-46,6000,1200,'#8CC46F','#3F7F46');for(let i=0;i<7;i++)p.tree((i-3)*230+(i>2?170:-170),-20+rnd(i)*16,.9+rnd(i+2)*.7,['#3F8F5B','#57A56B','#2F7D55'][i%3]);for(let i=0;i<46;i++)p.ball((rnd(i)-.5)*1900,10+rnd(i+99)*170,4+rnd(i+7)*3,['#FFFFFF','#FFD95E','#FF9BB0'][i%3])}],
  beach:[p=>{p.sky();p.fall(-3000,-230,6000,200,'#2E8FC0','#7ED3E0');for(let i=0;i<34;i++)p.box((rnd(i)-.5)*2400,-222+rnd(i+5)*170,60+rnd(i+8)*90,3,'rgba(255,255,255,.5)',2);p.poly('#FFFFFF',[-330,-240],[-330,-350],[-262,-246]);p.poly('#B5533C',[-372,-236],[-250,-236],[-272,-214],[-350,-214])},p=>{p.fall(-3000,-50,6000,1200,'#F6DFAE','#D9B276');p.box(-3000,-58,6000,12,'rgba(255,255,255,.85)',6);p.palm(-430,0,1.35);p.palm(500,0,1.1);p.box(296,-250,7,250,'#FFFFFF');for(let i=0;i<6;i++){const a=Math.PI+i*Math.PI/6,b=a+Math.PI/6;p.poly(i%2?'#FFFFFF':'#E4604E',[300,-262],[300+Math.cos(a)*140,-230+Math.sin(a)*88],[300+Math.cos(b)*140,-230+Math.sin(b)*88])}p.shade(300,4,130)}],
  desert:[p=>{p.sky();for(const [x,w,h] of [[-260,520,360],[210,380,265],[480,240,165]]){p.poly('#E2B36C',[x-w/2,-30],[x+w*.12,-30],[x,-30-h]);p.poly('#B98A4E',[x+w*.12,-30],[x+w/2,-30],[x,-30-h]);}},p=>{p.fall(-3000,-60,6000,1200,'#F0CB86','#C08F4F');for(let i=0;i<5;i++)p.ball(-900+i*460,-24+rnd(i)*20,330,i%2?'#EBC079':'#F5D699',38);p.palm(480,-4,1.05);p.palm(-520,-4,1.25)}],
  clinic:[p=>{p.room('#DDEEF0','#AEBFC8');p.pane(-460,-560,240,240);p.box(110,-560,300,220,'#FFFFFF',10);p.box(124,-546,272,192,'#EAF6F4',6);g2(p,c=>{c.strokeStyle='#E4604E';c.lineWidth=5;c.lineJoin='round';c.beginPath();c.moveTo(140,-450);for(const q of [[190,-450],[205,-480],[225,-400],[245,-520],[262,-450],[380,-450]])c.lineTo(q[0],q[1]);c.stroke()})},p=>{p.shade(330,0,280);p.box(120,-130,420,36,'#FFFFFF',12);p.box(120,-100,420,20,'#7FC1BC',6);p.box(130,-164,100,40,'#F4FBFB',14);p.box(144,-80,10,80,'#93A3AF');p.box(506,-80,10,80,'#93A3AF');p.box(-440,-240,130,240,'#FFFFFF',8);p.box(-428,-228,106,60,'#CFE6E6',4);p.box(-428,-158,106,60,'#CFE6E6',4);p.box(-394,-206,38,10,'#E4604E');p.box(-380,-220,10,38,'#E4604E')}],
};
let G2;const g2=(p,f)=>{G2.save();G2.lineCap='round';f(G2);G2.restore()},L=()=>D.light;

const SKIN=['#FFDCC2','#F1C19C','#DDA277','#B97A50','#8A5638','#5E3A28'];
/** A joint between two points that are given: the arm keeps its length and bends to the side asked for. */
const bend=(a,b,l1,l2,side)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.min(l1+l2-.5,Math.max(Math.abs(l1-l2)+1,Math.hypot(dx,dy))),q=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-q*q)),n=Math.hypot(dx,dy)||1;return [a[0]+dx/n*q-dy/n*h*side,a[1]+dy/n*q+dx/n*h*side]};
function person(g,o,t,i,mouth,x,face){
  const kid=o.look.age==='kid',old=o.look.age==='old',man=o.look.man!==false,k=kid?.72:1,skin=SKIN[o.look.skin]||SKIN[2],sh=mix(skin,'#7A2E22',.24),lt=pale(skin,.22),top=o.look.top,topD=dark(top,.26),topL=pale(top,.16),leg=o.look.bottom,hair=old?'#D9DCE2':o.look.hairColor,hj=o.look.hair==='hijab',hw=man?1:.90;
  const walk=o.pose==='walk',w=walk?Math.sin(t*5.6):0,bob=walk?Math.abs(Math.cos(t*5.6))*5:Math.sin(t*1.7+i*2)*1.5,sway=Math.sin(t*.9+i)*3.4+Math.sin(t*2.3+i*4)*1.2,joy=o.pose==='cheer'?Math.abs(Math.sin(t*4.6))*12:0,breath=Math.sin(t*1.9+i)*1.2;
  g.save();g.translate(x,0);
  const s=g.createRadialGradient(0,0,0,0,0,1);s.addColorStop(0,'rgba(8,12,30,'+(.40-joy*.01)+')');s.addColorStop(.6,'rgba(8,12,30,.14)');s.addColorStop(1,'rgba(8,12,30,0)');g.save();g.scale(112*k,16*k);g.fillStyle=s;g.fillRect(-1,-1,2,2);g.restore();
  g.scale(k*face,k);g.lineCap='round';g.lineJoin='round';
  // A limb is wide where it starts and narrow where it ends, with light on one side.
  const seg=(a,b,r1,r2,c)=>{const n=Math.atan2(b[1]-a[1],b[0]-a[0]);g.fillStyle=c;g.beginPath();g.arc(a[0],a[1],r1,n+Math.PI/2,n-Math.PI/2);g.arc(b[0],b[1],r2,n-Math.PI/2,n+Math.PI/2);g.closePath();g.fill()};
  const limb=(a,b,c,r1,r2,r3,col,lite)=>{seg(a,b,r1,r2,col);seg(b,c,r2,r3,col);if(lite){g.save();g.globalAlpha=.5;const u=q=>[q[0]+r2*.28,q[1]-r2*.12];seg(u(a),u(b),r1*.5,r2*.5,lite);seg(u(b),u(c),r2*.5,r3*.5,lite);g.restore()}};
  const hip=-176-bob-joy;
  for(const d of [-1,1]){const st=w*d*36,lift=walk?Math.max(0,-Math.cos(t*5.6)*d)*16:0,a=[d*18,hip],f=[d*22+st,-15-lift-joy*.9],kn=bend(a,f,81,81,-1),c=d<0?dark(leg,.24):leg;limb(a,kn,f,20,16,12,c,d>0?pale(leg,.10):null);
    g.fillStyle=skin;g.fillRect(f[0]-7,f[1]+5,14,8);g.save();g.translate(f[0],f[1]+13);g.rotate(walk?-lift*.012:0);g.fillStyle='#F4F1EA';g.beginPath();g.roundRect(-14,-2,46,7,3);g.fill();g.fillStyle=d<0?'#1B2030':'#2A3146';g.beginPath();g.moveTo(-14,0);g.quadraticCurveTo(-15,-14,-2,-14);g.quadraticCurveTo(10,-14,16,-8);g.quadraticCurveTo(31,-6,31,0);g.closePath();g.fill();g.restore()}
  const sy=-336-bob-joy-breath*.4,beat=mouth*8;
  const arm=(d,back)=>{const S=[d*(52*hw),sy+20];let hd=[d*50*hw,sy+158],side=d,open=0,point=0;const q=Math.sin(t*2.7+i+d*1.3)*.6+Math.sin(t*1.3+d*2)*.4,talk=o.pose==='talk'||o.speaks;
    if(o.pose==='wave'&&d>0){hd=[92+Math.sin(t*7)*20,sy-66];open=1;side=-1}
    else if(o.pose==='cheer'){hd=[d*(88+q*9),sy-96];open=1;side=-d}
    else if(o.pose==='point'&&d>0){hd=[142+q*4,sy+4];point=1;side=-1}
    else if(o.pose==='think'&&d>0){hd=[20,sy-2];side=1}
    else if(o.pose==='think'){hd=[26,sy+96];side=-1}
    else if(walk){hd=[d*48-w*d*48,sy+146];side=d}
    else if(talk){hd=[d*(46+q*22),sy+(d>0?84:104)+Math.cos(t*2.1+d*2)*20-beat*(d>0?1.6:.7)];open=.8;side=d}
    const far=Math.min(73,Math.hypot(hd[0]-S[0],hd[1]-S[1])*.56+10),el=bend(S,hd,far,far,-side),n=Math.atan2(hd[1]-el[1],hd[0]-el[0]);limb(S,el,hd,18*(man?1:.88),14.5*(man?1:.88),11,back?topD:mix(topD,top,.72),back?null:topL);
    // The cuff, then a palm with its fingers.
    g.save();g.translate(hd[0],hd[1]);g.rotate(n);g.fillStyle=dark(top,.34);g.beginPath();g.roundRect(-4,-12,9,24,4);g.fill();const hs=back?sh:skin;g.fillStyle=hs;g.beginPath();g.roundRect(3,-10.5,20,21,8);g.fill();g.strokeStyle=hs;g.lineWidth=6.2;const flip=o.pose==='think'||o.pose==='talk'&&d<0?-1:1;
    if(point){g.beginPath();g.moveTo(18,-6);g.lineTo(42,-6);g.stroke();g.lineWidth=6.6;for(const y of [0,5.5]){g.beginPath();g.moveTo(18,y);g.lineTo(24,y);g.stroke()}}
    else for(let f=0;f<4;f++){const y=-7.6+f*5.1,a=(f-1.5)*.17*open,l=open?17-Math.abs(f-1.3)*2.2:9;g.beginPath();g.moveTo(19,y);g.lineTo(19+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}
    g.lineWidth=6.8;g.beginPath();g.moveTo(8,-7*flip);g.lineTo(15+open*2,-(14+open*6)*flip);g.stroke();g.strokeStyle=mix(hs,'#7A2E22',.3);g.lineWidth=1.1;for(let f=0;f<3;f++){const y=-5+f*5.1;g.beginPath();g.moveTo(17,y);g.lineTo(23+open*4,y+(f-1)*open*1.4);g.stroke()}g.restore()};
  const front=o.pose==='think'||o.pose==='talk'||o.speaks||o.pose==='point';
  if(o.look.hair==='long'){g.fillStyle=dark(hair,.28);g.beginPath();g.moveTo(-46+sway*.5,sy-92);g.bezierCurveTo(-74+sway*.3,sy-10,-62,sy+56,-34,sy+64);g.lineTo(34,sy+64);g.bezierCurveTo(62,sy+56,74+sway*.3,sy-10,46+sway*.5,sy-92);g.fill()}
  arm(-1,true);if(!front)arm(1,false);
  // The trunk, its folds, and what is worn at the neck.
  const B=62*hw,waist=(man?47:41),trunk=()=>{g.beginPath();g.moveTo(-22,sy-12);g.bezierCurveTo(-44,sy-8,-B-2,sy-4,-B-breath*.5,sy+30);g.bezierCurveTo(-B+6,sy+80,-waist-2,sy+100,-waist-(man?0:3),hip+14);g.quadraticCurveTo(0,hip+26,waist+(man?0:3),hip+14);g.bezierCurveTo(waist+2,sy+100,B-6,sy+80,B+breath*.5,sy+30);g.bezierCurveTo(B+2,sy-4,44,sy-8,22,sy-12);g.closePath()};
  const body=g.createLinearGradient(-B,sy,B,sy+60);body.addColorStop(0,topD);body.addColorStop(.42,top);body.addColorStop(1,topL);g.fillStyle=body;trunk();g.fill();g.save();trunk();g.clip();
  const low=g.createLinearGradient(0,sy+90,0,hip+20);low.addColorStop(0,'rgba(10,14,34,0)');low.addColorStop(1,'rgba(10,14,34,.20)');g.fillStyle=low;g.fillRect(-80,sy,160,220);g.strokeStyle='rgba(10,14,34,.13)';g.lineWidth=3;for(const [a,b,c,d2] of [[-B+8,46,-24,66],[B-8,52,22,74],[-waist,116,-12,128],[waist,108,14,124]]){g.beginPath();g.moveTo(a,sy+b);g.quadraticCurveTo((a+c)/2,sy+b+16,c,sy+d2);g.stroke()}
  if(kid){g.fillStyle=pale(top,.55);g.fillRect(-90,sy+58,180,16);g.fillRect(-90,sy+84,180,6)}
  g.restore();
  g.fillStyle=sh;g.beginPath();g.moveTo(-14+sway*.3,sy-40);g.lineTo(-17,sy-4);g.quadraticCurveTo(0,sy+16,17,sy-4);g.lineTo(14+sway*.3,sy-40);g.closePath();g.fill();
  if(man&&!kid){g.fillStyle='#F7F7F4';g.beginPath();g.moveTo(-13,sy+1);g.lineTo(0,sy+30);g.lineTo(13,sy+1);g.quadraticCurveTo(0,sy+12,-13,sy+1);g.fill();g.fillStyle=pale(top,.10);for(const d of [-1,1]){g.beginPath();g.moveTo(d*19,sy-15);g.lineTo(d*30,sy+6);g.lineTo(d*11,sy+30);g.lineTo(0,sy+14);g.quadraticCurveTo(d*14,sy+4,d*19,sy-15);g.fill();g.strokeStyle='rgba(10,14,34,.20)';g.lineWidth=1.6;g.stroke()}g.strokeStyle='rgba(10,14,34,.22)';g.lineWidth=2;g.beginPath();g.moveTo(1,sy+30);g.lineTo(1,hip+18);g.stroke();g.fillStyle='rgba(255,255,255,.75)';for(let b=0;b<4;b++){g.beginPath();g.arc(-4,sy+46+b*27,2.3,0,TAU);g.fill()}}
  else if(!hj){g.strokeStyle=pale(top,.35);g.lineWidth=5;g.beginPath();g.moveTo(-20,sy-9);g.quadraticCurveTo(0,sy+24,20,sy-9);g.stroke();if(!kid){g.strokeStyle='#E8C468';g.lineWidth=1.8;g.beginPath();g.moveTo(-15,sy-6);g.quadraticCurveTo(0,sy+30,15,sy-6);g.stroke();g.fillStyle='#E8C468';g.beginPath();g.arc(0,sy+14,3.4,0,TAU);g.fill()}}
  if(hj){const c=g.createLinearGradient(-50,sy-30,50,sy+50);c.addColorStop(0,dark(hair,.30));c.addColorStop(1,dark(hair,.06));g.fillStyle=c;g.beginPath();g.moveTo(-46+sway*.5,sy-56);g.bezierCurveTo(-62,sy-8,-60,sy+34,-6,sy+54);g.bezierCurveTo(46,sy+50,60,sy-4,46+sway*.5,sy-56);g.closePath();g.fill();g.strokeStyle=dark(hair,.38);g.lineWidth=2.4;for(const q of [0,1,2]){g.beginPath();g.moveTo(-40+q*8,sy-18+q*8);g.quadraticCurveTo(-6,sy+22+q*9,40-q*9,sy-12+q*14);g.stroke()}}
  if(front)arm(1,false);
  // The head turns a little: what is near on the face moves more than what is far.
  const look=Math.sin(t*.55+i*2)*.7+Math.sin(t*1.7+i)*.3+(o.pose==='think'?.6:0),turn=2+look*4.2;
  g.translate(sway,sy-70+Math.sin(t*2.2+i)*1.3-mouth*2.4);g.rotate(Math.sin(t*1.15+i*3)*.032+(o.pose==='think'?.08:0)+(o.mood==='sad'?.07:0)+(o.speaks?Math.sin(t*3.3)*.012:0));
  const hd=kid?1.16:.98;g.scale(hd,hd);
  if(!hj)for(const d of [-1,1]){g.fillStyle=d<0?sh:mix(skin,sh,.4);g.beginPath();g.ellipse(d*44-turn*.35,2,8.5,12.5,d*.12,0,TAU);g.fill();g.strokeStyle=mix(sh,'#5A1F18',.35);g.lineWidth=1.8;g.beginPath();g.arc(d*44-turn*.35,2,4.6,d<0?1.9:-1.2,d<0?4.4:1.3);g.stroke()}
  if(o.look.hair==='bun'){g.fillStyle=dark(hair,.12);g.beginPath();g.arc(-4,-64,23,0,TAU);g.fill();g.strokeStyle=pale(hair,.18);g.lineWidth=2;g.beginPath();g.arc(-4,-64,14,3.6,5.6);g.stroke()}
  if(hj){const c=g.createLinearGradient(-58,0,58,0);c.addColorStop(0,dark(hair,.24));c.addColorStop(.5,hair);c.addColorStop(1,pale(hair,.12));g.fillStyle=c;g.beginPath();g.ellipse(0,-6,55,64,0,0,TAU);g.fill()}
  const shape=()=>{g.beginPath();g.moveTo(-43,-16);g.bezierCurveTo(-45,20,man?-36:-32,42,-15,53);g.quadraticCurveTo(1,man?61:58,17,53);g.bezierCurveTo(man?36:32,42,45,20,43,-16);g.bezierCurveTo(41,-62,-41,-62,-43,-16);g.closePath()},fc=g.createLinearGradient(-44,-10,46,20);fc.addColorStop(0,mix(skin,sh,.75));fc.addColorStop(.38,skin);fc.addColorStop(1,lt);g.fillStyle=fc;shape();g.fill();
  g.save();shape();g.clip();const jaw=g.createLinearGradient(0,26,0,60);jaw.addColorStop(0,'rgba(120,40,30,0)');jaw.addColorStop(1,'rgba(120,40,30,.20)');g.fillStyle=jaw;g.fillRect(-60,20,120,50);
  if(!hj&&o.look.hair!=='bald'){const f=g.createLinearGradient(0,-44,0,-12);f.addColorStop(0,'rgba(70,24,20,.30)');f.addColorStop(1,'rgba(70,24,20,0)');g.fillStyle=f;g.fillRect(-60,-50,120,40)}
  if(o.look.beard){g.fillStyle=mix(hair,skin,.10);g.beginPath();g.moveTo(-48,-8);g.bezierCurveTo(-38,10,-34,22,-24,23);g.bezierCurveTo(-14,18,-8,17,turn,18);g.bezierCurveTo(12+turn,17,22,18,28,23);g.bezierCurveTo(36,22,38,10,48,-8);g.lineTo(50,70);g.lineTo(-50,70);g.closePath();g.fill()}g.restore();
  g.fillStyle=hair;const hl=pale(hair,.24);
  if(o.look.hair==='short'){const c=g.createLinearGradient(-40,-60,40,-20);c.addColorStop(0,dark(hair,.15));c.addColorStop(.6,hair);c.addColorStop(1,pale(hair,.12));g.fillStyle=c;g.beginPath();g.moveTo(-45,2);g.bezierCurveTo(-54,-34,-52,-66,-18,-70);g.bezierCurveTo(8,-80,44,-74,48,-42);g.bezierCurveTo(50,-26,48,-8,45,2);g.bezierCurveTo(44,-10,41,-22,35,-30);g.bezierCurveTo(16,-28,-6,-32,-24,-40);g.bezierCurveTo(-32,-32,-41,-16,-45,2);g.fill();g.strokeStyle=hl;g.globalAlpha=.55;g.lineWidth=2;for(const q of [0,1,2]){g.beginPath();g.moveTo(-22+q*6,-48-q*7);g.quadraticCurveTo(4+q*6,-46-q*9,34+q*2,-40-q*8);g.stroke()}g.globalAlpha=1}
  if(o.look.hair==='bun'||o.look.hair==='long'){const c=g.createLinearGradient(-40,-60,44,-10);c.addColorStop(0,dark(hair,.18));c.addColorStop(1,pale(hair,.12));g.fillStyle=c;g.beginPath();g.moveTo(-46,10);g.bezierCurveTo(-60,-74,58,-80,46,10);g.bezierCurveTo(44,-14,36,-32,10,-44);g.bezierCurveTo(-4,-28,-34,-26,-46,10);g.fill();g.strokeStyle=hl;g.globalAlpha=.5;g.lineWidth=2;for(const q of [0,1]){g.beginPath();g.moveTo(12,-46-q*6);g.quadraticCurveTo(-24,-40-q*10,-41+q*3,-12-q*10);g.stroke();g.beginPath();g.moveTo(14,-46-q*6);g.quadraticCurveTo(34,-38-q*8,42-q*2,-14-q*8);g.stroke()}g.globalAlpha=1;if(o.look.hair==='long')for(const d of [-1,1]){g.fillStyle=d<0?dark(hair,.15):hair;g.beginPath();g.moveTo(d*44,-20);g.bezierCurveTo(d*60,20,d*(56+Math.sin(t*1.4)*2),60,d*40,92);g.bezierCurveTo(d*44,60,d*46,20,d*38,-14);g.fill()}}
  if(o.look.hair==='curly'){for(let a=0;a<15;a++){const q=Math.PI*(.98+a*.074);g.fillStyle=mix(hair,hl,.10+rnd(a)*.35);g.beginPath();g.arc(Math.cos(q)*43,-15+Math.sin(q)*44,15+rnd(a+3)*4,0,TAU);g.fill()}g.fillStyle=hair;g.beginPath();g.ellipse(0,-52,38,18,0,0,TAU);g.fill()}
  if(hj){const c=g.createLinearGradient(-52,-40,52,-20);c.addColorStop(0,dark(hair,.12));c.addColorStop(1,pale(hair,.16));g.fillStyle=c;g.beginPath();g.moveTo(-50,8);g.bezierCurveTo(-58,-76,58,-76,50,8);g.bezierCurveTo(46,-34,24,-43,turn,-43);g.bezierCurveTo(-24,-43,-46,-34,-50,8);g.fill();g.fillStyle=dark(hair,.10);g.beginPath();g.moveTo(-50,4);g.bezierCurveTo(-48,42,-22,62,4,63);g.bezierCurveTo(30,60,48,38,50,4);g.lineTo(53,34);g.bezierCurveTo(36,74,-34,78,-53,30);g.closePath();g.fill();g.strokeStyle=dark(hair,.34);g.lineWidth=2;for(const q of [0,1]){g.beginPath();g.moveTo(-47-q*2,14+q*10);g.quadraticCurveTo(-22,62+q*6,26,62+q*5);g.stroke()}g.strokeStyle=pale(hair,.3);g.globalAlpha=.6;g.beginPath();g.moveTo(-34,-46);g.quadraticCurveTo(0,-64,34,-46);g.stroke();g.globalAlpha=1}
  // Eyes that close softly, brows, nose and mouth.
  g.save();g.translate(turn,0);const bl=((t+i*1.7)%3.9)/.16,lid=bl<1?Math.sin(bl*Math.PI):0,wide=(o.mood==='surprised'?1.3:o.mood==='happy'||o.pose==='cheer'?.88:o.mood==='sad'?.90:1)*(kid?1.12:1),br=o.mood==='surprised'?-6:o.mood==='serious'?2.5:0,line=mix('#2A1C1C',hair,old?0:.2),gx=look*1.7+(o.pose==='think'?1.4:0),gy=o.pose==='think'?-2:Math.sin(t*.9+i)*.5;
  for(const d of [-1,1]){const ex=d*17.5-d*look*.8,ey=-5,eh=7.4*wide*(1-lid*.94),ew=9.4;g.save();g.translate(ex,ey);const lens=()=>{g.beginPath();g.moveTo(-ew,1);g.bezierCurveTo(-ew*.55,-eh*1.25,ew*.55,-eh*1.25,ew,.2);g.bezierCurveTo(ew*.5,eh*.95,-ew*.5,eh*.95,-ew,1);g.closePath()};
    g.fillStyle='#FDFCFA';lens();g.fill();g.save();lens();g.clip();g.fillStyle='#5A3620';g.beginPath();g.arc(gx,gy,6,0,TAU);g.fill();g.fillStyle='#1B1012';g.beginPath();g.arc(gx,gy,3.1,0,TAU);g.fill();g.fillStyle='rgba(60,20,20,.20)';g.fillRect(-12,-12,24,12-eh*.25);g.fillStyle='#FFFFFF';g.beginPath();g.arc(gx+2,gy-2.2,1.7,0,TAU);g.fill();g.restore();
    g.strokeStyle=line;g.lineWidth=man?2.5:3.2;g.beginPath();g.moveTo(-ew,1);g.bezierCurveTo(-ew*.55,-eh*1.25,ew*.55,-eh*1.25,ew,.2);if(!man)g.lineTo(d>0?ew+3.4:ew,d>0?-2.4:.2);g.stroke();if(!man&&d<0){g.beginPath();g.moveTo(-ew,1);g.lineTo(-ew-3.4,-2);g.stroke()}g.strokeStyle='rgba(90,34,26,.28)';g.lineWidth=1.3;g.beginPath();g.moveTo(-ew*.7,-eh-3.4);g.quadraticCurveTo(0,-eh-6.6,ew*.7,-eh-3.2);g.stroke();g.restore();
    const tilt=o.mood==='serious'?3.6:o.mood==='sad'?-4:0,by=-20+br-mouth*1.2;g.fillStyle=hj?'#4A342C':old?'#B9BCC4':dark(o.look.hair==='bald'?'#5A4438':hair,.12);g.beginPath();g.moveTo(ex-d*8.5,by+tilt*.6+1.6);g.quadraticCurveTo(ex+d*2,by-4.4,ex+d*12,by-tilt*.4+1.6);g.quadraticCurveTo(ex+d*2,by-(man?.2:1.6),ex-d*8.5,by+tilt*.6+(man?5.2:4));g.closePath();g.fill()}
  if(o.look.glasses){g.strokeStyle='#22262F';g.lineWidth=2.8;for(const d of [-1,1]){g.fillStyle='rgba(255,255,255,.14)';g.beginPath();g.roundRect(d*17.5-14,-17,28,24,9);g.fill();g.stroke();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.beginPath();g.moveTo(d*17.5-6,-11);g.lineTo(d*17.5-10,-4);g.stroke();g.strokeStyle='#22262F';g.lineWidth=2.8}g.beginPath();g.moveTo(-3.5,-7);g.quadraticCurveTo(0,-9.5,3.5,-7);g.stroke()}
  const nx=look*1.4;g.fillStyle='rgba(120,44,30,.16)';g.beginPath();g.moveTo(nx-2,-6);g.quadraticCurveTo(nx-9,12,nx-7,16);g.quadraticCurveTo(nx,20,nx+7,15);g.quadraticCurveTo(nx+2,10,nx+1,-6);g.fill();g.strokeStyle=mix(sh,'#5A1F18',.40);g.lineWidth=2;g.beginPath();g.moveTo(nx-6,14.5);g.quadraticCurveTo(nx,18.5,nx+6,14);g.stroke();
  g.fillStyle=man?'rgba(224,92,80,.10)':'rgba(232,92,96,.20)';for(const d of [-1,1]){const c=g.createRadialGradient(d*26,14,0,d*26,14,11);c.addColorStop(0,man?'rgba(224,92,80,.20)':'rgba(236,92,100,.32)');c.addColorStop(1,'rgba(236,92,100,0)');g.fillStyle=c;g.fillRect(d*26-12,2,24,24)}
  if(old){g.strokeStyle='rgba(110,50,40,.30)';g.lineWidth=1.5;for(const d of [-1,1]){g.beginPath();g.moveTo(d*12,17);g.quadraticCurveTo(d*20,24,d*19,33);g.stroke()}for(const q of [0,1]){g.beginPath();g.moveTo(-16,-34-q*6);g.quadraticCurveTo(0,-37-q*6,16,-34-q*6);g.stroke()}}
  const m=mouth,happy=o.mood==='happy'||o.pose==='cheer'||o.pose==='wave',curve=happy?7:o.mood==='sad'?-5:o.mood==='serious'?0:3.4,lip=man?mix(skin,'#8E3A34',.50):'#C2474F',Y=30;
  if(m>.10||o.mood==='surprised'&&!o.speaks){const op=o.mood==='surprised'&&!o.speaks?.7:m,round=.5+.5*Math.sin(t*9.3+i),mw=12.5-op*2+(happy?3:0)-round*3*m,mh=2+op*11.5,hole=()=>{g.beginPath();g.moveTo(-mw,Y-curve*.12);g.quadraticCurveTo(0,Y-2.6-curve*.1,mw,Y-curve*.12);g.quadraticCurveTo(mw*.72,Y+mh+curve*.3,0,Y+mh+curve*.35);g.quadraticCurveTo(-mw*.72,Y+mh+curve*.3,-mw,Y-curve*.12);g.closePath()};g.fillStyle='#4A141C';hole();g.fill();g.save();hole();g.clip();g.fillStyle='#FBFAF7';g.beginPath();g.roundRect(-mw,Y-5,mw*2,6.4+op*2,2);g.fill();g.fillStyle='#D9626C';g.beginPath();g.ellipse(0,Y+mh+3,mw*.66,5.4,0,0,TAU);g.fill();g.restore();g.strokeStyle=lip;g.lineWidth=man?2.2:3.4;hole();g.stroke()}
  else if(happy){g.fillStyle='#FBFAF7';g.beginPath();g.moveTo(-15,Y-3);g.quadraticCurveTo(0,Y+2,15,Y-3);g.quadraticCurveTo(0,Y+15,-15,Y-3);g.closePath();g.fill();g.strokeStyle=lip;g.lineWidth=man?2.2:3.2;g.stroke();g.strokeStyle='rgba(110,40,34,.35)';g.lineWidth=1.6;for(const d of [-1,1]){g.beginPath();g.arc(d*17,Y-3,3.4,d>0?-1:2.2,d>0?1:4.1);g.stroke()}}
  else{g.strokeStyle=lip;g.lineWidth=man?2.8:4;g.beginPath();g.moveTo(-10.5,Y-curve*.3);g.quadraticCurveTo(0,Y+curve,10.5,Y-curve*.3);g.stroke();g.strokeStyle='rgba(110,40,34,.22)';g.lineWidth=1.8;g.beginPath();g.moveTo(-5,Y+8);g.quadraticCurveTo(0,Y+10,5,Y+8);g.stroke()}
  g.restore();g.restore();
}

// Where each picture of a clip lies in its file, for reading them in order. Anything unusual (turned, cut into pieces, another codec) gives null, and the clip is then read by jumping.
function isom(u){
  const v=new DataView(u.buffer,u.byteOffset,u.byteLength),kids=(a,b)=>{const o=[];while(a+8<=b){let n=v.getUint32(a),h=8;const t=String.fromCharCode(u[a+4],u[a+5],u[a+6],u[a+7]);if(n===1){n=Number(v.getBigUint64(a+8));h=16}else if(!n)n=b-a;if(n<h||a+n>b)break;o.push({t,a:a+h,b:a+n});a+=n}return o},in1=(p,...l)=>l.reduce((q,t)=>q&&kids(q.a,q.b).find(z=>z.t===t),p);
  const moov=in1({a:0,b:u.length},'moov');if(!moov)return null;
  for(const tr of kids(moov.a,moov.b).filter(z=>z.t==='trak')){
    const md=in1(tr,'mdia'),hd=in1(md,'hdlr');if(!hd||v.getUint32(hd.a+8)!==0x76696465)continue;
    const tk=in1(tr,'tkhd'),mx=tk.a+(u[tk.a]?52:40);if(v.getInt32(mx)!==65536||v.getInt32(mx+4)||v.getInt32(mx+12)||v.getInt32(mx+16)!==65536)return null;
    const mh=in1(md,'mdhd'),scale=v.getUint32(mh.a+(u[mh.a]?20:12)),st=in1(md,'minf','stbl'),e=in1(st,'stsd').a+8,name=String.fromCharCode(u[e+4],u[e+5],u[e+6],u[e+7]);if(name!=='avc1')return null;
    const cc=kids(e+86,e+v.getUint32(e)).find(z=>z.t==='avcC'),desc=u.slice(cc.a,cc.b),el=in1(tr,'edts','elst');let shift=0;
    if(el){const w=u[el.a]?20:12,l=[];for(let i=0;i<v.getUint32(el.a+4);i++){const m=u[el.a]?Number(v.getBigInt64(el.a+8+i*w+8)):v.getInt32(el.a+8+i*w+4);if(m>=0)l.push(m)}if(l.length>1)return null;shift=l[0]||0}
    const runs=(n,k)=>{const b=in1(st,n);if(!b)return null;const o=[];for(let i=0,c=v.getUint32(b.a+4);i<c;i++)o.push(Array.from({length:k},(_,j)=>v.getInt32(b.a+8+(i*k+j)*4)));return o};
    const sz=in1(st,'stsz'),same=v.getUint32(sz.a+4),n=v.getUint32(sz.a+8),size=i=>same||v.getUint32(sz.a+12+i*4),key=runs('stss',1),keys=key&&new Set(key.map(k=>k[0]-1)),far=in1(st,'co64'),off=far?Array.from({length:v.getUint32(far.a+4)},(_,i)=>Number(v.getBigUint64(far.a+8+i*8))):runs('stco',1).map(z=>z[0]>>>0),sc=runs('stsc',3);
    const list=[];for(let c=0,s=0,i=0;c<off.length&&i<n;c++){while(sc[s+1]&&sc[s+1][0]<=c+1)s++;let a=off[c];for(let k=0;k<sc[s][1]&&i<n;k++,i++){const z=size(i);list.push({a,z,ts:0,key:!keys||keys.has(i)});a+=z}}
    let t=0,i=0;for(const [c,d] of runs('stts',2))for(let k=0;k<c&&i<n;k++){list[i++].ts=t;t+=d}i=0;for(const [c,d] of runs('ctts',2)||[])for(let k=0;k<c&&i<n;k++)list[i++].ts+=d;
    for(const q of list)q.ts=Math.round((q.ts-shift)/scale*1e6);return {codec:'avc1.'+[1,2,3].map(j=>desc[j].toString(16).padStart(2,'0')).join(''),desc,len:t/scale,list}
  }return null;
}
function webm(u){
  let a=0,scale=1e6,base=0,num=0,tr=null,codec='';const list=[],vint=keep=>{const f=u[a];let n=1;while(n<9&&!(f&(256>>n)))n++;if(n>8)throw 0;let x=keep?f:f&(255>>n);let all=x===(255>>n);for(let i=1;i<n;i++){x=x*256+u[a+i];all=all&&u[a+i]===255}a+=n;return keep||!all?x:-1},int=n=>{let x=0;for(let i=0;i<n;i++)x=x*256+u[a+i];return x};
  // Containers are stepped into and their ends ignored, so a file without lengths reads the same.
  const deep=new Set([0x18538067,0x1549A966,0x1654AE6B,0xAE,0x1F43B675,0xA0]);
  while(a<u.length-2){const id=vint(true),n=vint(false);if(deep.has(id)){if(id===0xAE)tr={};continue}if(n<0)return null;
    if(id===0x2AD7B1)scale=int(n);else if(id===0xE7)base=int(n);else if(tr&&id===0xD7)tr.n=int(n);else if(tr&&id===0x83)tr.v=int(n)===1;else if(tr&&id===0x86)tr.c=String.fromCharCode(...u.subarray(a,a+n));
    else if(id===0xFB&&list.length)list[list.length-1].key=false;
    else if(id===0xA3||id===0xA1){if(!codec){if(!tr||!tr.v)return null;num=tr.n;codec={V_VP8:'vp8',V_VP9:'vp09.00.40.08',V_AV1:'av01.0.08M.08'}[tr.c];if(!codec)return null}const from=a,k=vint(false),d=(u[a]<<8|u[a+1])<<16>>16,fl=u[a+2];a+=3;if(k===num){if(fl&6)return null;list.push({a,z:from+n-a,ts:Math.round((base+d)*scale/1000),key:id===0xA1||!!(fl&128)})}a=from}
    a+=n}
  if(!list.length)return null;const end=Math.max(...list.map(q=>q.ts));return {codec,desc:null,len:(end+end/Math.max(1,list.length-1))/1e6,list};
}
async function reel(u){
  if(typeof VideoDecoder==='undefined')return null;let T=null;try{T=u[0]===0x1a?webm(u):isom(u)}catch{}if(!T||!T.list.length||!T.list[0].key||T.list.some(q=>q.a+q.z>u.length))return null;
  const cfg={codec:T.codec,...(T.desc?{description:T.desc}:{})};try{if(!(await VideoDecoder.isConfigSupported(cfg)).supported)return null}catch{return null}
  let dec=null,next=0,out=[],cur=null,want=-1,bad=null,ended=false,draining=false,wake=()=>{};
  const close=()=>{if(dec&&dec.state!=='closed')dec.close();dec=null;for(const f of out)f.close();out=[];if(cur)cur.close();cur=null};
  const start=us=>{close();bad=null;ended=draining=false;next=0;T.list.forEach((q,i)=>{if(q.key&&q.ts<=us)next=i});const me=dec=new VideoDecoder({output:f=>{if(me!==dec)return f.close();if(f.timestamp<=want){if(cur)cur.close();cur=f}else out.push(f);wake()},error:e=>{if(me===dec)bad=e;wake()}});dec.configure(cfg)};
  return {len:T.len,close,async at(sec){
    const us=Math.round(sec*1e6)+500,back=us<want;want=us;if(!dec||back)start(us);
    while(out.length&&out[0].timestamp<=us){if(cur)cur.close();cur=out.shift()}
    for(let late=performance.now()+8000;!out.length&&!ended;){
      if(bad)throw bad;if(performance.now()>late)throw new Error('slow clip');
      while(next<T.list.length&&dec.decodeQueueSize<6){const q=T.list[next++];dec.decode(new EncodedVideoChunk({type:q.key?'key':'delta',timestamp:q.ts,data:u.subarray(q.a,q.a+q.z)}))}
      if(next>=T.list.length&&!draining){draining=true;const me=dec;dec.flush().then(()=>{if(me===dec)ended=true;wake()},()=>{})}
      await new Promise(r=>{const e=setTimeout(r,100);wake=()=>{clearTimeout(e);r()};if(dec)dec.ondequeue=wake})}
    if(bad||!(cur||out[0]))throw bad||new Error('clip');return cur||out[0]}};
}

${MOTION}
async function stage(){
  if(D.font)try{const x=new FontFace('Show',bin(D.font),{weight:'100 900'});await x.load();document.fonts.add(x)}catch{}
  const {W,H,fps}=D,N=D.frames,ratio=W/H,c=canvas(W,H),g=c.getContext('2d',{alpha:false}),dur=N/fps,U=Math.min(W,H)/1080;
  const drawn=D.kind==='drawn',moving=D.kind==='graphic',crowd=D.people.length,tall=ratio<1;
  const parts=D.parts&&D.parts.length?D.parts:[0],partAt=f=>{let j=0;while(j+1<parts.length&&f>=parts[j+1])j++;const a=parts[j],b=parts[j+1]??N;return {j,a,k:b-a>1?clamp((f-a)/(b-a-1)):0,s:(f-a)/fps}};
  // Every other part of a drawn scene is taken from nearer or further, on the one who speaks.
  const other={wide:'medium',medium:'close',close:'medium'}[D.angle],gap=crowd>2?210:230,spk=Math.max(0,D.people.findIndex(o=>o.speaks)),spot=(spk-(crowd-1)/2)*gap;
  const frameOf=(angle,solo)=>{const n=solo?1:crowd,size=drawn&&crowd?Math.max(...D.people.map(o=>o.look.age==='kid'?.72:1)):1,base={wide:tall?860:760,medium:tall?640:470,close:tall?430:285}[angle]*(angle==='wide'?1:size)*(n>1&&angle!=='wide'?1.18:1),need=n>1?(angle==='close'?300:360)*(n-1)+(tall?120:200):0,h0=Math.max(base,need/ratio),side=ratio>1.2&&n<2&&(D.things.length||D.title)?h0*ratio*.17:0;return {angle,size,h0,side,mid:solo?spot:0}};
  const A0=frameOf(D.angle,false),A1=frameOf(other,crowd>1&&D.angle!=='close'),setOf=j=>j%2?A1:A0,h0=A0.h0;
  const cam=(q,k,j)=>{const {angle,size,h0,side,mid}=q,e=lerp(k,ease(k),.35),move=j%2&&(D.move==='in'||D.move==='out')?(D.move==='in'?'right':'in'):D.move,z={still:1-.02*e,in:lerp(1.09,.90,e),out:lerp(.90,1.09,e),right:1,left:1}[move],pan={right:lerp(-.07,.07,e),left:lerp(.07,-.07,e)}[move]||0,h=h0*z;
    // Feet are shown in a wide picture; closer ones hold the face in the upper third.
    const up=tall?(angle==='close'?.42:.40):angle==='medium'?.36:.40;return {x:pan*h*ratio+side+mid,top:-(angle==='wide'?h*(tall?.80:.86):h*up+398*size),h}};
  const view=(v,d)=>{const far=900,h=v.h+(1-d)*(far-v.h)*.45,mid=v.top+v.h*.55,m2=mid*(.55+.45*d)+(1-d)*-120;return {x:v.x*d-h*ratio/2,y:lerp(m2-h*.55,v.top,d),h}};
  const layersOf=(q,odd)=>[[0,.35],[1,.8]].map(([i,d])=>{const a=[0,.25,.5,.75,1].map(k=>view(cam(q,k,odd),d)),x0=Math.min(...a.map(v=>v.x))-4,y0=Math.min(...a.map(v=>v.y))-4,x1=Math.max(...a.map(v=>v.x+v.h*ratio))+4,y1=Math.max(...a.map(v=>v.y+v.h))+4,s=Math.min(1.5,H/Math.min(...a.map(v=>v.h))),L1=canvas((x1-x0)*s,(y1-y0)*s),p=L1.getContext('2d');
    p.setTransform(s,0,0,s,-x0*s,-y0*s);G2=p;PLACE[D.place][i](paint(p,D.light));let o=L1;const soft=(q.angle==='close'?5:q.angle==='medium'?2.4:0)*(i?1:1.5)*(W>H?H:W)/720;if(soft){o=canvas(L1.width,L1.height);const b=o.getContext('2d');b.filter='blur('+soft+'px)';b.drawImage(L1,0,0)}return {c:o,d,s,x0,y0}});
  const layers=drawn?[layersOf(A0,0),...(parts.length>1?[layersOf(A1,1)]:[])]:[];
  let pic=null,video=null;
  // A still picture gets its contrast and colour once, not in every frame.
  if(D.kind==='photo'||moving&&D.media){const b=await createImageBitmap(new Blob([bin(D.media)])),s=Math.min(1,Math.max(W/b.width,H/b.height)*1.6);pic=canvas(b.width*s,b.height*s);const p=pic.getContext('2d');p.imageSmoothingQuality='high';p.filter='contrast(1.07) saturate(1.14)';p.drawImage(b,0,0,pic.width,pic.height);b.close()}
  // In order when the file allows it. Jumping to every picture takes about ten times as long.
  let fast=null;const show=async()=>{video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';video.src=URL.createObjectURL(new Blob([bin(D.media)],{type:D.mime||'video/mp4'}));await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=()=>no(new Error('clip'));setTimeout(()=>no(new Error('clip')),20000)})};if(D.kind==='clip'){const u=bin(D.media);fast=await reel(u);if(!fast)await show()}
  if(D.kind==='clip')g.imageSmoothingQuality='medium';
  const before=D.before?await createImageBitmap(new Blob([bin(D.before)])):null,copy=before?canvas(W,H):null,cg=copy&&copy.getContext('2d',{alpha:false});
  const logo=D.logo?await createImageBitmap(new Blob([bin(D.logo)])):null,motion=moving?graphic(W,H,U,pic):null;
  // What lies over every frame is painted once: darker edges, and darker ends behind the words of a real picture.
  const grain=canvas(W+256,H+256),veil=canvas(W,H);{const one=canvas(256,256),q=one.getContext('2d'),d=q.createImageData(256,256);for(let i=0;i<d.data.length;i+=4){const v=rnd(i)*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=9}q.putImageData(d,0,0);const b=grain.getContext('2d');b.fillStyle=b.createPattern(one,'repeat');b.fillRect(0,0,W+256,H+256);
    const v=veil.getContext('2d'),s=v.createRadialGradient(W/2,H*.46,Math.min(W,H)*.45,W/2,H/2,Math.hypot(W,H)*.6);s.addColorStop(0,'rgba(5,8,20,0)');s.addColorStop(1,'rgba(5,8,20,'+(moving?.05:D.color==='cinema'?.5:.28)+')');v.fillStyle=s;v.fillRect(0,0,W,H);
    if(drawn&&D.light!=='night'){const s=v.createLinearGradient(W,0,W*.35,H);s.addColorStop(0,D.light==='sunset'?'rgba(255,190,110,.30)':'rgba(255,255,240,.18)');s.addColorStop(1,'rgba(255,255,255,0)');v.fillStyle=s;v.fillRect(0,0,W,H)}
    if(!drawn&&!moving){const fade=(y0,y1,a)=>{const s=v.createLinearGradient(0,y0,0,y1);s.addColorStop(0,'rgba(4,7,16,'+a+')');s.addColorStop(1,'rgba(4,7,16,0)');v.fillStyle=s;v.fillRect(0,Math.min(y0,y1),W,Math.abs(y1-y0))};if(D.subs!=='off')fade(H,H*.52,.62);if(D.title)fade(0,H*.34,.55)}}
  // Words come in short groups, cut where a sentence breathes.
  const groups=[];if(D.subs!=='off'&&!(moving&&whole())){let q=[];const max=D.subs==='words'||D.subs==='pill'?(ratio<1?3:5):D.subs==='karaoke'?(ratio<1?6:9):9;for(const w of D.words){q.push(w);if(q.length>=max||/[.!?؟،:]$/.test(w[0])&&q.length>1){groups.push(q);q=[]}}if(q.length){const l=groups[groups.length-1];if(q.length===1&&l&&l.length<=max&&!/[.!?؟]$/.test(l[l.length-1][0]))l.push(q[0]);else groups.push(q)}}
  const cover=(src,sw,sh,z,px,py,y0=0,h1=H)=>{const s=Math.max(W/sw,h1/sh)*z,w=sw*s,h=sh*s;g.drawImage(src,(W-w)*(.5+px),y0+(h1-h)*(.5+py),w,h)};
  const tiny=canvas(Math.max(8,W/28),Math.max(8,H/28)),tg=tiny.getContext('2d');
  // A wide picture in a tall film is shown over a soft copy of itself, so most of it is seen, and in full height when the scene is cut nearer.
  const ch=Math.min(H*.56,W*1.05),cy=H*.44-ch/2,cx=W*.045,plate=canvas(W,H);if(!drawn&&!moving){const q=plate.getContext('2d');q.fillStyle='rgba(5,8,18,.46)';q.fillRect(0,0,W,H);q.shadowColor='rgba(0,0,0,.5)';q.shadowBlur=50*U;q.shadowOffsetY=18*U;q.fillStyle='#000';q.beginPath();q.roundRect(cx,cy,W-2*cx,ch,38*U);q.fill()}let soft=false;
  const put=(src,sw,sh,p)=>{const e=lerp(p.k,ease(p.k),.3),near=p.j%2,punch=p.j?.05*Math.exp(-p.s*8):0,m=near&&D.move!=='still'?(D.move==='in'?'right':D.move==='right'?'out':'in'):D.move,z=({still:1.03,in:lerp(1.02,1.14,e),out:lerp(1.14,1.02,e),right:1.13,left:1.13}[m]*({wide:1,medium:1.08,close:1.28}[D.angle])+punch)*(near?1.16:1),px={right:lerp(-.24,.24,e),left:lerp(.24,-.24,e)}[m]||(near?.12:0);
    if(sw/sh/ratio>2.3&&!near){if(!soft||!pic){soft=true;const s=Math.max(tiny.width/sw,tiny.height/sh);tg.filter='blur(1.5px)';tg.drawImage(src,(tiny.width-sw*s)/2,(tiny.height-sh*s)/2,sw*s,sh*s)}g.imageSmoothingQuality='high';g.drawImage(tiny,-W*.06,-H*.06,W*1.12,H*1.12);g.imageSmoothingQuality='medium';g.drawImage(plate,0,0);
      const h=ch,y=cy,mx=cx;g.save();g.beginPath();g.roundRect(mx,y,W-2*mx,h,38*U);g.clip();cover(src,sw,sh,z,px,0,y,h);g.restore();g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=2.5*U;g.beginPath();g.roundRect(mx,y,W-2*mx,h,38*U);g.stroke()}
    else cover(src,sw,sh,z,px,-.04)};
  const heading=D.title&&!moving?fit(g,D.title,2,W*(ratio>1.2&&drawn&&crowd?.42:.84),(ratio>1.2?76:92)*U,44*U):null;
  async function frame(f,clean){
    const t=f/fps,p=partAt(f),k=p.k,open=(+D.mouth[f]||0)/9;g.globalAlpha=1;g.globalCompositeOperation='source-over';g.filter='none';
    if(moving)motion(g,t,N>1?f/(N-1):0,logo);
    else if(drawn){const q=setOf(p.j),v=cam(q,k,p.j%2),punch=p.j?1-.04*Math.exp(-p.s*8):1;v.h*=punch;
      for(const l of layers[p.j%2]){const a=view(v,l.d),r=H/a.h;g.drawImage(l.c,(l.x0-a.x)*r,(l.y0-a.y)*r,l.c.width/l.s*r,l.c.height/l.s*r)}
      const T=LIGHT[D.light],tint=a=>{g.globalCompositeOperation='multiply';g.globalAlpha=a;g.fillStyle=T[2];g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over';g.globalAlpha=1};tint(T[3]); // people keep more light than the place behind them
      if(crowd){const s=g.createRadialGradient(W/2,H*.4,0,W/2,H*.4,H*.7);s.addColorStop(0,D.light==='night'?'rgba(255,214,150,.22)':'rgba(255,250,236,.20)');s.addColorStop(1,'rgba(255,240,214,0)');g.fillStyle=s;g.fillRect(0,0,W,H)}
      const r=H/v.h,x0=v.x-v.h*ratio/2;g.save();g.setTransform(r,0,0,r,-x0*r,-v.top*r);
      D.people.forEach((o,i)=>{const at=(i-(crowd-1)/2)*gap,face=crowd>1&&at>0?-1:1,go=o.pose==='walk'?lerp(-h0*ratio*.22,h0*ratio*.10,N>1?f/(N-1):0):0;person(g,o,t,i,o.speaks?open:0,at+go,o.pose==='walk'?1:face)});
      g.restore();
      tint(T[3]*.45);
    }else if(pic)put(pic,pic.width,pic.height,p);
    else{// A cut inside a scene also goes a little further in the clip, as an editor would.
      const spot=len=>{const l=Math.max(.1,len-.05),skip=l>dur+p.j*1.2+D.from?p.j*1.2:0;return (D.from+t+skip)%l};if(fast)try{const v=await fast.at(spot(fast.len));put(v,v.displayWidth,v.displayHeight,p)}catch{fast.close();fast=null;await show()}
      if(!fast){const at=spot(video.duration||1);if(Math.abs(video.currentTime-at)>.001)await new Promise(ok=>{const e=setTimeout(ok,1500);video.onseeked=()=>{clearTimeout(e);ok()};video.currentTime=at});put(video,video.videoWidth,video.videoHeight,p)}}
    // Colour of the whole picture.
    const wash=(op,a,col)=>{g.globalCompositeOperation=op;g.globalAlpha=a;g.fillStyle=col;g.fillRect(0,0,W,H);g.globalAlpha=1;g.globalCompositeOperation='source-over'};
    if(!moving){if(!drawn&&D.light==='night')wash('multiply',.5,'#31407E');if(!drawn&&D.light==='sunset')wash('soft-light',.5,'#FF8A3C');
      if(D.color==='warm')wash('soft-light',.30,'#FF9A3C');if(D.color==='cool')wash('soft-light',.32,'#3C7BFF');if(D.color==='mono')wash('saturation',1,'#808080');
      if(D.color==='cinema'){wash('soft-light',.28,'#FFB070');wash('screen',.10,'#0A3A55')}
      if(D.color==='warm'||D.color==='cinema'||!drawn&&D.color!=='mono'){const x=W*(.1+.8*(.5+.5*Math.sin(t*.45+1))),s=g.createRadialGradient(x,-H*.05,0,x,-H*.05,H*.6);s.addColorStop(0,'rgba(255,164,84,'+(D.color==='natural'?.13:.24)+')');s.addColorStop(1,'rgba(255,120,60,0)');g.globalCompositeOperation='screen';g.fillStyle=s;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over'}}
    g.drawImage(veil,0,0);
    if(D.color==='cinema'&&ratio>1&&!moving){const b=Math.round(H*.075);g.fillStyle='#000';g.fillRect(0,0,W,b);g.fillRect(0,H-b,W,b)}
    g.drawImage(grain,-Math.floor(rnd(f)*255),-Math.floor(rnd(f+9)*255));
    if(!clean){
    // Things pop up in turn beside the person.
    const n=moving?0:D.things.length;if(n)D.things.forEach((e,i)=>{const s0=.35+i*.45;if(t<s0)return;const a=spring((t-s0)/.7),wide=ratio>1.2,sz=(wide?150:158)*U,x=wide?W*.80:W*(i%2?.15:.85),y=(wide?H*(D.title?.56:.46)+(i-(n-1)/2)*sz*1.25:H*(.30+i*.10))+Math.sin(t*1.6+i)*7*U;
      g.save();g.translate(x,y);g.rotate((i%2?-.10:.10)+Math.sin(t*1.3+i)*.03);g.scale(a,a);g.shadowColor='rgba(5,10,30,.40)';g.shadowBlur=30*U;g.shadowOffsetY=12*U;g.fillStyle='rgba(255,255,255,.96)';g.beginPath();g.roundRect(-sz/2,-sz/2,sz,sz,sz*.30);g.fill();g.shadowColor='transparent';g.font=Math.round(sz*.6)+'px "Segoe UI Emoji","Noto Color Emoji",'+F;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#1B2233';g.fillText(e,0,sz*.04);g.restore()});
    if(heading){const lh=heading.size*1.42,right=ratio>1.2&&drawn&&crowd,x=right?W*.95:W/2,y=ratio>1.2?H*(right?.17:.15):H*.105,ar=rtl(D.title);g.font='800 '+Math.round(heading.size)+'px '+F;
      heading.lines.forEach((ws,i)=>{const s=ws.join(' ').replace(/\*/g,''),w=g.measureText(s).width+heading.size*.9,a=out((t-.12-i*.12)/.5),yy=y+i*lh*1.06,x1=right?x:x+w/2,bw=w*a;if(a<=0)return;g.fillStyle=D.accent;g.beginPath();g.roundRect(ar||right?x1-bw:x1-w,yy-lh/2,bw,lh,heading.size*.24);g.fill();rise(g,{lines:[ws],size:heading.size},x1-w/2,yy+heading.size*.02,t-.26-i*.12,{ink:'#FFFFFF',mark:'#FFD84D',step:.05})})}
    const qi=groups.findIndex((z,i)=>f>=z[0][1]&&f<(groups[i+1]?groups[i+1][0][1]:z[z.length-1][2]+fps*.4)),q=groups[qi];
    if(q){const pill=D.subs==='pill',sing=D.subs==='karaoke',big=!(D.subs==='lines'),line=q.map(z=>z[0]).join(' '),ar=rtl(line),b=fit(g,line,big&&!sing?2:3,W*.88,(D.subs==='lines'?(tall?56:48):sing?(tall?84:66):(tall?104:76))*U,34*U),lh=b.size*(pill?1.62:1.36),y0=H*(D.spot==='middle'?.52:D.spot==='high'?(D.title?.34:.16):tall?.775:D.color==='cinema'?.80:.86)-(b.lines.length-1)*lh/2,came=(f-q[0][1])/fps,z0=big?.82+.18*spring((came+.03)/.42):1;
      g.save();g.translate(W/2,y0);g.scale(z0,z0);g.font='800 '+Math.round(b.size)+'px '+F;g.direction=ar?'rtl':'ltr';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.globalAlpha=big?1:clamp(came*6+.3);
      const rows=b.lines.map(ws=>row(g,ws,ar,g.measureText(' ').width*(big?1.34:1))),wide=Math.max(...rows.map(r=>r.all));let i=0;
      if(!big){g.fillStyle='rgba(8,12,26,.72)';g.beginPath();g.roundRect(-wide/2-34*U,-lh*.58,wide+68*U,lh*rows.length+lh*.16,22*U);g.fill();g.fillStyle=D.accent;g.beginPath();g.roundRect(ar?wide/2+22*U:-wide/2-34*U,-lh*.58,12*U,lh*rows.length+lh*.16,6*U);g.fill()}
      rows.forEach((r,j)=>{const y=j*lh;if(pill){g.save();g.shadowColor='rgba(0,0,0,.35)';g.shadowBlur=26*U;g.shadowOffsetY=10*U;g.fillStyle=D.accent;g.beginPath();g.roundRect(-r.all/2-40*U,y-lh*.47,r.all+80*U,lh*.94,lh*.26);g.fill();g.restore()}
        // The order of the words is that of speech, whatever way they are laid.
        for(const z of r.l){const now=q[i++],on=now&&f>=now[1]&&f<now[2],past=now&&f>=now[1],s=big&&!sing&&on?1+.10*Math.sin(Math.PI*clamp((f-now[1]+1)/7))+.03:1;g.save();g.translate(z.x,y);g.scale(s,s);
          if(big&&!pill){g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=18*U;g.shadowOffsetY=7*U;g.strokeStyle='rgba(6,9,20,.95)';g.lineWidth=b.size*.17;g.strokeText(z.w,0,0);g.shadowColor='transparent'}
          g.fillStyle=sing?(past?'#FFD84D':'#FFFFFF'):big?(on?'#FFD84D':'#FFFFFF'):on?'#FFE58A':'#FFFFFF';g.fillText(z.w,0,0);g.restore()}});g.restore()}
    if(D.credit){g.font='500 '+Math.round(22*U)+'px '+F;g.textAlign='left';g.direction='ltr';g.textBaseline='bottom';g.fillStyle='rgba(255,255,255,.75)';g.fillText(D.credit,18*U,H-14*U)}
    if(logo&&!(moving&&D.form==='end')){const k=Math.min(W*.2/logo.width,H*.06/logo.height,1e3),w=logo.width*k,h=logo.height*k,p=9*U,x=W-w-28*U,y=28*U;g.globalAlpha=.94;g.fillStyle='#FFFFFF';g.beginPath();g.roundRect(x-p,y-p,w+2*p,h+2*p,10*U);g.fill();g.drawImage(logo,x,y,w,h);g.globalAlpha=1}
    }
    // From the scene before into this one.
    const cf=Math.round(fps*({fade:.4,flash:.4,iris:.55,wipe:.55}[D.cut]||.42));if(before&&D.cut!=='cut'&&f<cf){const l=(f+1)/(cf+1),e=ease(l);cg.drawImage(c,0,0);
      const thin=canvas(Math.max(6,W/(1+26*Math.sin(Math.PI*l))),H),hg=thin.getContext('2d'),smear=(src,x)=>{hg.imageSmoothingQuality=g.imageSmoothingQuality='high';hg.drawImage(src,0,0,thin.width,H);g.drawImage(thin,x,0,W,H)},grow=(src,z,a)=>{g.globalAlpha=a;g.drawImage(src,W/2-W*z/2,H/2-H*z/2,W*z,H*z);g.globalAlpha=1};
      if(D.cut==='fade'){g.globalAlpha=1-e;g.drawImage(before,0,0,W,H)}
      else if(D.cut==='zoom'){if(l<.5){for(let n=0;n<8;n++)grow(before,1+l*l*3+n*l*.045,1/(n+1))}else{const q=1-l;for(let n=0;n<8;n++)grow(copy,1+q*q*1.4+n*q*.045,1/(n+1))}}
      else if(D.cut==='slide'){const s=1-Math.pow(1-l,3);g.drawImage(before,s*W*.35,0,W,H);g.fillStyle='rgba(0,0,0,'+(.45*s)+')';g.fillRect(0,0,W,H);g.save();g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=60*U;g.drawImage(copy,(s-1)*W,0,W,H);g.restore()}
      else if(D.cut==='whip'){const s=l<.5?4*l*l*l:1-Math.pow(2-2*l,3)/2;smear(before,s*W);g.save();g.beginPath();g.rect(0,0,s*W,H);g.clip();smear(copy,(s-1)*W);g.restore()}
      else if(D.cut==='iris'){const R=Math.hypot(W,H)*.52*e;g.drawImage(before,0,0,W,H);g.fillStyle=D.accent;g.beginPath();g.arc(W/2,H*.45,R*1.10+30*U*e,0,TAU);g.fill();g.save();g.beginPath();g.arc(W/2,H*.45,R,0,TAU);g.clip();g.drawImage(copy,0,0);g.restore()}
      else if(D.cut==='flash'){if(l<.45)grow(before,1+l*.12,1);const a=l<.45?l/.45:1-(l-.45)/.55;g.fillStyle='rgba(255,246,228,'+(a*a*.96)+')';g.fillRect(0,0,W,H)}
      else{const cut=(q)=>{const x=W*1.5*(1-clamp(q));g.beginPath();g.moveTo(0,0);g.lineTo(x,0);g.lineTo(x-W*.34,H);g.lineTo(0,H);g.closePath()};g.drawImage(copy,0,0);for(const [q,col] of [[l*1.45-.36,D.accent],[l*1.45-.18,'#FFFFFF']]){cut(ease(clamp(q+.18)));g.save();g.clip();g.fillStyle=col;if(q<1)g.fillRect(0,0,W,H);g.restore()}cut(ease(clamp(l*1.45)));g.save();g.clip();g.drawImage(before,0,0,W,H);g.restore()}
      g.globalAlpha=1}
  }
  return {c,frame};
}
/** Pictures only, to look at a scene before making it. */
async function still(at,clean){const s=await stage();const out=[];for(const f of at){await s.frame(Math.max(0,Math.min(D.frames-1,f)),clean);out.push(s.c.toDataURL('image/jpeg',.86).split(',')[1])}return JSON.stringify(out)}
/** The frames from one on, encoded: lengths, which ones are key frames, and the bytes. It stops after a minute with what it has, so a slow phone takes more turns instead of running out of time. */
async function shoot(from=0){
  const turn=new MessageChannel(),breathe=()=>new Promise(r=>{turn.port1.onmessage=r;turn.port2.postMessage(0)}); // not a timer, which slows down while the screen is off
  if(typeof VideoEncoder==='undefined')throw new Error('no encoder');
  const s=await stage(),{W,H,fps,bitrate}=D,able=[];
  for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e01f','avc1.42001f']){for(const more of [{hardwareAcceleration:'prefer-software'},{}]){const q={codec,width:W,height:H,bitrate,framerate:fps,avc:{format:'avc'},...more};try{if((await VideoEncoder.isConfigSupported(q)).supported)able.push(q)}catch{}}}
  if(!able.length)throw new Error('no encoder');
  // The device's own encoder is often several times faster, and sometimes slower or broken. A few frames tell, once for the whole film.
  const nameOf=q=>q.codec+(q.hardwareAcceleration?'s':'');
  const trial=async q=>{const t0=performance.now();let n=0,e;try{return await Promise.race([(async()=>{const x=new VideoEncoder({output:()=>{n++},error:()=>{n=-99}});e=x;x.configure(q);for(let i=0;i<12;i++){const v=new VideoFrame(s.c,{timestamp:Math.round(i*1e6/fps)});x.encode(v,{keyFrame:!i});v.close()}await x.flush();return n===12?performance.now()-t0:1e9})(),new Promise(r=>setTimeout(()=>r(1e9),4000))])}catch{return 1e9}finally{try{e&&e.state!=='closed'&&e.close()}catch{}}};
  if(D.enc)able.sort((a,b)=>(nameOf(b)===D.enc)-(nameOf(a)===D.enc));else{const own=able.find(q=>!q.hardwareAcceleration),soft=able.find(q=>q.hardwareAcceleration);if(own&&soft&&D.frames-from>90){await s.frame(from);if(await trial(own)*1.15<await trial(soft)){able.splice(able.indexOf(own),1);able.unshift(own)}}}
  // Some phones list an encoder that then fails or never answers. The next one takes its place.
  for(const cfg of able)try{return await run(cfg)}catch(e){if(!e.encoder||cfg===able[able.length-1])throw e}
  async function run(cfg){
  const parts=[],size=[],key=[],begun=performance.now(),fail=m=>Object.assign(new Error('encoder: '+m),{encoder:1});let desc='',bad=null,heard=begun;
  // Waits for the encoder as long as it gives anything back.
  const until=async p=>{let e;const late=new Promise((_,no)=>{const look=()=>{performance.now()-heard>25000?no(fail('no answer')):e=setTimeout(look,1000)};heard=performance.now();look()});try{return await Promise.race([p,late])}finally{clearTimeout(e)}};
  const enc=new VideoEncoder({output:(x,m)=>{heard=performance.now();const u=new Uint8Array(x.byteLength);x.copyTo(u);parts.push(u);size.push(u.length);key.push(x.type==='key'?1:0);if(m&&m.decoderConfig&&m.decoderConfig.description)desc=text64(new Uint8Array(ArrayBuffer.isView(m.decoderConfig.description)?m.decoderConfig.description.buffer.slice(m.decoderConfig.description.byteOffset,m.decoderConfig.description.byteOffset+m.decoderConfig.description.byteLength):m.decoderConfig.description))},error:e=>{bad=fail(e.message)}});
  try{enc.configure(cfg);
  for(let f=from;f<D.frames&&(f===from||performance.now()-begun<60000);f++){if(bad)throw bad;await breathe();await s.frame(f);const v=new VideoFrame(s.c,{timestamp:Math.round(f*1e6/fps),duration:Math.round(1e6/fps)});enc.encode(v,{keyFrame:f===from||f%(fps*2)===0});v.close();while(enc.encodeQueueSize>4&&!bad)await until(new Promise(r=>enc.addEventListener('dequeue',r,{once:true})))}
  if(bad)throw bad;await until(enc.flush())}catch(e){throw bad||e}finally{if(enc.state!=='closed')enc.close()}
  if(bad)throw bad;if(!parts.length)throw fail('nothing came out');if(from+parts.length>=D.frames)await s.frame(D.frames-1,true);
  const all=new Uint8Array(size.reduce((a,b)=>a+b,0));let at=0;for(const p of parts){all.set(p,at);at+=p.length}
  return JSON.stringify({enc:nameOf(cfg),size,key,desc,last:s.c.toDataURL('image/jpeg',.9).split(',')[1],data:text64(all)});
  }
}
`
/** A script for the sealed page: `still` gives pictures of the frames asked for, `shoot` the scene itself, as much of it as fits in one turn. */
export const stageScript = (d: Shot, run: string) => `(async()=>{const D=${JSON.stringify(d).replace(/</g, '\\u003c')};${STAGE};return ${run}})()`
export const STAGE_PAGE = `<!doctype html><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; media-src blob:; img-src blob: data:">`
