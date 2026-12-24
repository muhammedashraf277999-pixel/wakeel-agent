// The studio's stage: draws one scene frame by frame on the device and encodes it. No network, no model.
// It runs in a sealed page, so it is kept as text. No backticks or template holes inside.

export const PLACES = ['studio', 'home', 'office', 'class', 'street', 'night', 'cafe', 'shop', 'nature', 'beach', 'desert', 'clinic'] as const
export const POSES = ['stand', 'talk', 'wave', 'point', 'think', 'walk', 'cheer'] as const
export const MOODS = ['calm', 'happy', 'sad', 'surprised', 'serious'] as const
export const HAIRS = ['short', 'curly', 'long', 'bun', 'bald', 'hijab'] as const
export const LIGHTS = ['day', 'sunset', 'night', 'soft'] as const
export const COLORS = ['natural', 'warm', 'cool', 'cinema', 'mono'] as const
export const ANGLES = ['wide', 'medium', 'close'] as const
export const MOVES = ['still', 'in', 'out', 'right', 'left'] as const
export const CUTS = ['cut', 'fade', 'slide', 'zoom', 'wipe'] as const
export const SUBS = ['words', 'pill', 'karaoke', 'lines', 'off'] as const, SPOTS = ['low', 'middle', 'high'] as const

export type Person = { skin: number; hair: (typeof HAIRS)[number]; hairColor: string; top: string; bottom: string; beard: boolean; glasses: boolean; age: 'kid' | 'adult' | 'old' }
export type Shot = {
  W: number; H: number; fps: number; frames: number; bitrate: number
  kind: 'drawn' | 'photo' | 'clip'; media?: string; mime?: string; /** Seconds into the clip where the scene starts. */ from: number
  place: (typeof PLACES)[number]; light: (typeof LIGHTS)[number]; color: (typeof COLORS)[number]; angle: (typeof ANGLES)[number]; move: (typeof MOVES)[number]
  people: { look: Person; pose: (typeof POSES)[number]; mood: (typeof MOODS)[number]; speaks: boolean }[]
  /** Small pictures that pop up beside the person, as emoji. */ things: string[]; title: string; accent: string
  subs: (typeof SUBS)[number]; spot: (typeof SPOTS)[number]; /** What is on the screen, with the first and last frame of each word. */ words: [string, number, number][]
  /** How far the mouth is open, 0 to 9, a digit for every frame. */ mouth: string
  cut: (typeof CUTS)[number]; /** The last picture of the scene before, as JPEG. */ before?: string; credit?: string; /** Base64 of the person's logo, shown small in a corner. */ logo?: string
}

export const STAGE = String.raw`
const F="'Cairo','IBM Plex Sans Arabic','Segoe UI','Noto Sans Arabic','Noto Naskh Arabic',Tahoma,Arial,sans-serif",TAU=Math.PI*2;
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
function person(g,o,t,i,mouth,x,face){
  const k=o.look.age==='kid'?.72:1,skin=SKIN[o.look.skin]||SKIN[2],sh=dark(skin,.2),top=o.look.top,topD=dark(top,.2),leg=o.look.bottom,hair=o.look.age==='old'?'#D9DCE2':o.look.hairColor,hj=o.look.hair==='hijab';
  const walk=o.pose==='walk',w=walk?Math.sin(t*6.5):0,bob=walk?Math.abs(Math.cos(t*6.5))*6:Math.sin(t*1.9+i*2)*1.7,sway=Math.sin(t*1.1+i)*3,joy=o.pose==='cheer'?Math.abs(Math.sin(t*5))*10:0;
  g.save();g.translate(x,0);
  const s=g.createRadialGradient(0,0,0,0,0,1);s.addColorStop(0,'rgba(8,12,30,.34)');s.addColorStop(1,'rgba(8,12,30,0)');g.save();g.scale(96*k,15*k);g.fillStyle=s;g.fillRect(-1,-1,2,2);g.restore();
  g.scale(k*face,k);g.lineCap='round';g.lineJoin='round';
  const limb=(a,b,c,width,color)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(a[0],a[1]);g.quadraticCurveTo(b[0],b[1],c[0],c[1]);g.stroke()};
  const hip=-172-bob-joy;
  for(const d of [-1,1]){const st=w*d*30,lift=walk?Math.max(0,-Math.cos(t*6.5)*d)*10:0;limb([d*17,hip],[d*19+st*.3,hip/2],[d*20+st,-12-lift-joy],32,d<0?dark(leg,.16):leg);g.fillStyle='#22283A';g.beginPath();g.roundRect(d*20+st-15,-15-lift-joy,42,16,8);g.fill()}
  const sy=-330-bob-joy,arm=(d,back)=>{let el=[d*66,sy+78],hd=[d*56,sy+142];const q=Math.sin(t*3.1+i+d),talk=o.pose==='talk'||o.speaks;
    if(o.pose==='wave'&&d>0){el=[88,sy+20];hd=[96+Math.sin(t*8)*20,sy-62]}
    else if(o.pose==='cheer'){el=[d*86,sy-8];hd=[d*(82+q*8),sy-92]}
    else if(o.pose==='point'&&d>0){el=[86,sy+30];hd=[146+q*3,sy-6]}
    else if(o.pose==='think'&&d>0){el=[72,sy+92];hd=[20,sy-6]}
    else if(o.pose==='think'){el=[-64,sy+96];hd=[30,sy+92]}
    else if(walk){el=[d*52-w*d*14,sy+76];hd=[d*44-w*d*44,sy+138]}
    else if(talk){el=[d*70,sy+84];hd=[d*(44+q*16),sy+74+Math.cos(t*2.3+d*2)*20]}
    limb([d*46,sy+16],el,hd,27,d<0?topD:top);g.fillStyle=skin;g.beginPath();g.ellipse(hd[0],hd[1],14.5,15.5,0,0,TAU);g.fill();g.strokeStyle=skin;g.lineWidth=7;
    if(o.pose==='point'&&d>0){g.beginPath();g.moveTo(hd[0],hd[1]-3);g.lineTo(hd[0]+26,hd[1]-9);g.stroke()}
    if(o.pose==='wave'&&d>0||o.pose==='cheer')for(let f=-1;f<2;f++){g.beginPath();g.moveTo(hd[0]+f*6,hd[1]-6);g.lineTo(hd[0]+f*10,hd[1]-24);g.stroke()}};
  const front=o.pose==='think'||o.pose==='talk'||o.speaks;
  if(o.look.hair==='long'){g.fillStyle=dark(hair,.15);g.beginPath();g.roundRect(-56+sway*.4,sy-108,112,150,48);g.fill()}
  arm(-1);if(!front)arm(1);
  const body=g.createLinearGradient(-60,0,60,0);body.addColorStop(0,topD);body.addColorStop(.45,top);body.addColorStop(1,pale(top,.12));g.fillStyle=body;g.beginPath();g.moveTo(-30,sy-6);g.quadraticCurveTo(-60,sy,-60,sy+34);g.lineTo(-46,hip+10);g.quadraticCurveTo(0,hip+24,46,hip+10);g.lineTo(60,sy+34);g.quadraticCurveTo(60,sy,30,sy-6);g.closePath();g.fill();
  g.fillStyle=sh;g.beginPath();g.roundRect(-15+sway*.2,sy-34,30,44,13);g.fill();
  g.fillStyle=pale(top,.35);g.beginPath();g.moveTo(-24,sy-7);g.quadraticCurveTo(0,sy+22,24,sy-7);g.lineTo(17,sy-8);g.quadraticCurveTo(0,sy+10,-17,sy-8);g.closePath();g.fill();
  if(o.look.hair==='hijab'){g.fillStyle=dark(hair,.1);g.beginPath();g.moveTo(-54,sy-40);g.quadraticCurveTo(-64,sy+44,0,sy+58);g.quadraticCurveTo(64,sy+44,54,sy-40);g.closePath();g.fill()}
  if(front)arm(1);
  // The head leans a little and follows the talk.
  g.translate(sway,sy-72+Math.sin(t*2.4+i)*1.4-mouth*2);g.rotate(Math.sin(t*1.3+i*3)*.03+(o.pose==='think'?.08:0)+(o.mood==='sad'?.07:0));
  const hd=1.06;g.scale(hd,hd);
  if(!hj){g.fillStyle=sh;for(const d of [-1,1]){g.beginPath();g.ellipse(d*45,4,9,13,0,0,TAU);g.fill()}}
  if(o.look.hair==='bun'){g.fillStyle=dark(hair,.1);g.beginPath();g.arc(0,-66,24,0,TAU);g.fill()}
  if(hj){g.fillStyle=hair;g.beginPath();g.ellipse(0,-4,58,66,0,0,TAU);g.fill()}
  const fc=g.createLinearGradient(-44,0,44,0);fc.addColorStop(0,mix(skin,sh,.55));fc.addColorStop(.4,skin);fc.addColorStop(1,pale(skin,.10));g.fillStyle=fc;g.beginPath();g.moveTo(-44,-14);g.bezierCurveTo(-46,34,-24,54,0,55);g.bezierCurveTo(24,54,46,34,44,-14);g.bezierCurveTo(42,-62,-42,-62,-44,-14);g.fill();
  g.fillStyle=hair;
  if(o.look.hair==='short'||o.look.hair==='bun'||o.look.hair==='long'){g.beginPath();g.moveTo(-48,-4);g.bezierCurveTo(-58,-74,58,-78,48,-4);g.bezierCurveTo(44,-30,30,-36,14,-36);g.bezierCurveTo(-8,-36,-34,-36,-42,-20);g.closePath();g.fill()}
  if(o.look.hair==='curly')for(let a=0;a<11;a++){const q=Math.PI*(1.02+a*.096);g.beginPath();g.arc(Math.cos(q)*44,-14+Math.sin(q)*42,17,0,TAU);g.fill()}
  if(hj){g.beginPath();g.moveTo(-52,2);g.bezierCurveTo(-58,-72,58,-72,52,2);g.bezierCurveTo(46,-44,-46,-44,-52,2);g.fill();g.strokeStyle=dark(hair,.18);g.lineWidth=3;g.beginPath();g.moveTo(-46,22);g.quadraticCurveTo(-20,66,30,58);g.stroke()}
  if(o.look.beard){g.fillStyle=mix(hair,skin,.12);g.beginPath();g.moveTo(-44,2);g.bezierCurveTo(-44,42,-24,60,0,61);g.bezierCurveTo(24,60,44,42,44,2);g.bezierCurveTo(34,24,20,18,0,17);g.bezierCurveTo(-20,18,-34,24,-44,2);g.fill()}
  const blink=((t+i*1.7)%3.7)<.13,wide=o.mood==='surprised'?1.35:1,br=o.mood==='surprised'?-7:o.mood==='serious'?3:0;
  for(const d of [-1,1]){const ex=d*18+2,ey=-4;
    if(blink){g.strokeStyle='#2A2230';g.lineWidth=3;g.beginPath();g.moveTo(ex-7,ey+1);g.quadraticCurveTo(ex,ey+4,ex+7,ey+1);g.stroke()}
    else{g.fillStyle='#FFFFFF';g.beginPath();g.ellipse(ex,ey,8.6,8.4*wide,0,0,TAU);g.fill();g.fillStyle='#2A2230';g.beginPath();g.arc(ex+1.2+Math.sin(t*.7+i)*1.4,ey+.6,5,0,TAU);g.fill();g.fillStyle='#FFFFFF';g.beginPath();g.arc(ex+3+Math.sin(t*.7+i)*1.4,ey-1.6,1.7,0,TAU);g.fill()}
    g.strokeStyle=hj?'#4A342C':dark(o.look.hair==='bald'?'#5A4438':hair,.2);g.lineWidth=4;g.beginPath();const tilt=o.mood==='serious'?d*3:o.mood==='sad'?-d*3.4:0;g.moveTo(ex-9,ey-15+br-tilt*(d>0?1:-1)*0+(d<0?-tilt*-1:tilt*-1)*.6);g.quadraticCurveTo(ex,ey-19+br,ex+9,ey-15+br+(d<0?tilt*-1:tilt)*.6);g.stroke()}
  if(o.look.glasses){g.strokeStyle='#2B2F3A';g.lineWidth=3;for(const d of [-1,1]){g.fillStyle='rgba(255,255,255,.16)';g.beginPath();g.roundRect(d*18+2-14,-16,28,25,9);g.fill();g.stroke()}g.beginPath();g.moveTo(-2,-5);g.lineTo(6,-5);g.stroke()}
  g.strokeStyle=dark(skin,.28);g.lineWidth=3;g.beginPath();g.moveTo(3,4);g.quadraticCurveTo(9,13,2,14);g.stroke();
  g.fillStyle='rgba(236,96,96,.16)';for(const d of [-1,1]){g.beginPath();g.ellipse(d*28+1,14,9,6,0,0,TAU);g.fill()}
  const m=mouth,happy=o.mood==='happy'||o.pose==='cheer'||o.pose==='wave',curve=happy?8:o.mood==='sad'?-6:o.mood==='serious'?0:4;
  if(m>.12||o.mood==='surprised'&&!o.speaks){const op=o.mood==='surprised'&&!o.speaks?.7:m,mw=15-op*3+(happy?3:0),mh=3+op*13;g.fillStyle='#6B2230';g.beginPath();g.moveTo(2-mw,29);g.quadraticCurveTo(2,29-curve*.35,2+mw,29);g.quadraticCurveTo(2+mw*.7,29+mh+curve*.4,2,29+mh+curve*.4);g.quadraticCurveTo(2-mw*.7,29+mh+curve*.4,2-mw,29);g.fill();g.save();g.clip();g.fillStyle='#FFFFFF';g.fillRect(2-mw,24,mw*2,5+op*3);g.fillStyle='#E0707A';g.beginPath();g.ellipse(2,33+mh,mw*.7,6,0,0,TAU);g.fill();g.restore()}
  else if(happy){g.fillStyle='#FFFFFF';g.strokeStyle='#6B2230';g.lineWidth=2.4;g.beginPath();g.moveTo(-13,27);g.quadraticCurveTo(2,31,17,27);g.quadraticCurveTo(2,46,-13,27);g.closePath();g.fill();g.stroke()}
  else{g.strokeStyle='#7A3038';g.lineWidth=3.4;g.beginPath();g.moveTo(-10,31-curve*.3);g.quadraticCurveTo(2,31+curve,14,31-curve*.3);g.stroke()}
  g.restore();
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

async function stage(){
  const {W,H,fps}=D,N=D.frames,ratio=W/H,c=canvas(W,H),g=c.getContext('2d',{alpha:false}),dur=N/fps,U=Math.min(W,H)/1080;
  const drawn=D.kind==='drawn',crowd=D.people.length,tall=ratio<1,size=drawn&&crowd?Math.max(...D.people.map(o=>o.look.age==='kid'?.72:1)):1,base={wide:tall?860:760,medium:tall?640:470,close:tall?430:285}[D.angle]*(D.angle==='wide'?1:size)*(crowd>1&&D.angle!=='wide'?1.18:1),need=crowd>1?(D.angle==='close'?300:360)*(crowd-1)+(ratio<1?120:200):0;
  const h0=Math.max(base,need/ratio),side=ratio>1.2&&crowd<2&&(D.things.length||D.title)?h0*ratio*.17:0;
  const cam=k=>{const e=ease(k),z={still:1-.025*e,in:lerp(1.1,.88,e),out:lerp(.88,1.1,e),right:1,left:1}[D.move],pan={right:lerp(-.09,.09,e),left:lerp(.09,-.09,e)}[D.move]||0,h=h0*z;
    // Feet are shown in a wide picture; closer ones hold the face in the upper third.
    const up=tall?(D.angle==='close'?.42:.40):D.angle==='medium'?.36:.40;return {x:pan*h*ratio+side,top:-(D.angle==='wide'?h*(tall?.80:.86):h*up+398*size),h}};
  const view=(v,d)=>{const far=900,h=v.h+(1-d)*(far-v.h)*.45,mid=v.top+v.h*.55,m2=mid*(.55+.45*d)+(1-d)*-120;return {x:v.x*d-h*ratio/2,y:lerp(m2-h*.55,v.top,d),h}};
  let layers=[];
  if(drawn)for(const [i,d] of [[0,.35],[1,.8]]){const a=[0,.5,1].map(k=>view(cam(k),d)),x0=Math.min(...a.map(v=>v.x))-4,y0=Math.min(...a.map(v=>v.y))-4,x1=Math.max(...a.map(v=>v.x+v.h*ratio))+4,y1=Math.max(...a.map(v=>v.y+v.h))+4,s=Math.min(1.5,H/Math.min(...a.map(v=>v.h))),L1=canvas((x1-x0)*s,(y1-y0)*s),q=L1.getContext('2d');
    q.setTransform(s,0,0,s,-x0*s,-y0*s);G2=q;PLACE[D.place][i](paint(q,D.light));let out=L1;const soft=(D.angle==='close'?5:D.angle==='medium'?2.4:0)*(i?1:1.5)*(W>H?H:W)/720;if(soft){out=canvas(L1.width,L1.height);const b=out.getContext('2d');b.filter='blur('+soft+'px)';b.drawImage(L1,0,0)}layers.push({c:out,d,s,x0,y0})}
  let pic=null,video=null;
  if(D.kind==='photo'){pic=await createImageBitmap(new Blob([bin(D.media)]))}
  // In order when the file allows it. Jumping to every picture takes about ten times as long.
  let fast=null;const show=async()=>{video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';video.src=URL.createObjectURL(new Blob([bin(D.media)],{type:D.mime||'video/mp4'}));await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=()=>no(new Error('clip'));setTimeout(()=>no(new Error('clip')),20000)})};if(D.kind==='clip'){const u=bin(D.media);fast=await reel(u);if(!fast)await show()}
  if(!drawn)g.imageSmoothingQuality='high';
  const before=D.before?await createImageBitmap(new Blob([bin(D.before)])):null;
  const logo=D.logo?await createImageBitmap(new Blob([bin(D.logo)])):null;
  const grain=canvas(256,256),gg=grain.getContext('2d'),gd=gg.createImageData(256,256);for(let i=0;i<gd.data.length;i+=4){const v=rnd(i)*255;gd.data[i]=gd.data[i+1]=gd.data[i+2]=v;gd.data[i+3]=10}gg.putImageData(gd,0,0);
  const vig=g.createRadialGradient(W/2,H*.46,Math.min(W,H)*.45,W/2,H/2,Math.hypot(W,H)*.6);vig.addColorStop(0,'rgba(5,8,20,0)');vig.addColorStop(1,'rgba(5,8,20,'+(D.color==='cinema'?.5:.26)+')');
  const rtl=s=>/[\u0590-\u08ff]/.test(s),wrap=(s,font,w)=>{g.font=font;const o=[];let l='';for(const x of s.split(/\s+/).filter(Boolean)){const n=l?l+' '+x:x;if(g.measureText(n).width<=w||!l)l=n;else{o.push(l);l=x}}if(l)o.push(l);return o};
  // Words come in short groups, cut where a sentence breathes.
  const groups=[];if(D.subs!=='off'){let q=[];const max=D.subs==='words'||D.subs==='pill'?(ratio<1?3:5):9;for(const w of D.words){q.push(w);if(q.length>=max||/[.!?؟،:]$/.test(w[0])&&q.length>1){groups.push(q);q=[]}}if(q.length)groups.push(q)}
  const cover=(src,sw,sh,z,px,py)=>{const s=Math.max(W/sw,H/sh)*z,w=sw*s,h=sh*s;g.drawImage(src,(W-w)*(.5+px),(H-h)*(.5+py),w,h)};
  async function frame(f){
    const t=f/fps,k=N>1?f/(N-1):0,open=(+D.mouth[f]||0)/9;g.globalAlpha=1;g.globalCompositeOperation='source-over';g.filter='none';
    if(drawn){const v=cam(k);
      for(const l of layers){const a=view(v,l.d),r=H/a.h;g.drawImage(l.c,(l.x0-a.x)*r,(l.y0-a.y)*r,l.c.width/l.s*r,l.c.height/l.s*r)}
      const T=LIGHT[D.light],tint=a=>{g.globalCompositeOperation='multiply';g.globalAlpha=a;g.fillStyle=T[2];g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over';g.globalAlpha=1};tint(T[3]); // people keep more light than the place behind them
      if(D.light==='night'&&crowd){const s=g.createRadialGradient(W/2,H*.4,0,W/2,H*.4,H*.7);s.addColorStop(0,'rgba(255,214,150,.20)');s.addColorStop(1,'rgba(255,214,150,0)');g.fillStyle=s;g.fillRect(0,0,W,H)}
      const r=H/v.h,x0=v.x-v.h*ratio/2;g.save();g.setTransform(r,0,0,r,-x0*r,-v.top*r);const gap=crowd>2?210:230;
      D.people.forEach((o,i)=>{const at=(i-(crowd-1)/2)*gap,face=crowd>1&&at>0?-1:1,go=o.pose==='walk'?lerp(-h0*ratio*.22,h0*ratio*.10,k):0;person(g,o,t,i,o.speaks?open:0,at+go,o.pose==='walk'?1:face)});
      g.restore();
      tint(T[3]*.45);
      if(D.light!=='night'){const s=g.createLinearGradient(W,0,W*.35,H);s.addColorStop(0,D.light==='sunset'?'rgba(255,190,110,.30)':'rgba(255,255,240,.16)');s.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=s;g.fillRect(0,0,W,H)}
    }else{const e=ease(k),z={still:1.02,in:lerp(1.02,1.16,e),out:lerp(1.16,1.02,e),right:1.12,left:1.12}[D.move]*({wide:1,medium:1.12,close:1.32}[D.angle]),px={right:lerp(-.4,.4,e),left:lerp(.4,-.4,e)}[D.move]||0;
      if(pic)cover(pic,pic.width,pic.height,z,px,-.06);
      else{const spot=len=>(D.from+t)%Math.max(.1,len-.05);if(fast)try{const p=await fast.at(spot(fast.len));cover(p,p.displayWidth,p.displayHeight,z,px,0)}catch{fast.close();fast=null;await show()}
        if(!fast){const at=spot(video.duration||1);if(Math.abs(video.currentTime-at)>.001)await new Promise(ok=>{const e=setTimeout(ok,1500);video.onseeked=()=>{clearTimeout(e);ok()};video.currentTime=at});cover(video,video.videoWidth,video.videoHeight,z,px,0)}}}
    // Colour of the whole picture.
    const wash=(op,a,col)=>{g.globalCompositeOperation=op;g.globalAlpha=a;g.fillStyle=col;g.fillRect(0,0,W,H);g.globalAlpha=1;g.globalCompositeOperation='source-over'};
    if(!drawn&&D.light==='night')wash('multiply',.5,'#31407E');if(!drawn&&D.light==='sunset')wash('soft-light',.5,'#FF8A3C');
    if(D.color==='warm')wash('soft-light',.30,'#FF9A3C');if(D.color==='cool')wash('soft-light',.32,'#3C7BFF');if(D.color==='mono')wash('saturation',1,'#808080');
    if(D.color==='cinema'){wash('soft-light',.28,'#FFB070');wash('screen',.10,'#0A3A55')}
    g.fillStyle=vig;g.fillRect(0,0,W,H);
    if(D.color==='cinema'&&ratio>1){const b=Math.round(H*.075);g.fillStyle='#000';g.fillRect(0,0,W,b);g.fillRect(0,H-b,W,b)}
    const gx=Math.floor(rnd(f)*200),gy=Math.floor(rnd(f+9)*200);for(let y=-gy;y<H;y+=256)for(let x=-gx;x<W;x+=256)g.drawImage(grain,x,y);
    // Things pop up in turn on soft cards.
    const n=D.things.length;D.things.forEach((e,i)=>{const a=pop((t-.35-i*.45)/.5);if(t<.35+i*.45)return;const wide=ratio>1.2,sz=(wide?150:130)*U*(n>3?.8:1),gap=sz*1.2,x=wide?W*.80:W/2+(i-(n-1)/2)*gap,y=(wide?H*(D.title?.56:.46)+(i-(n-1)/2)*gap:H*(D.title?.215:.13))+Math.sin(t*1.6+i)*5*U;
      g.save();g.translate(x,y);g.scale(a,a);g.shadowColor='rgba(5,10,30,.35)';g.shadowBlur=26*U;g.shadowOffsetY=9*U;g.fillStyle='rgba(255,255,255,.94)';g.beginPath();g.roundRect(-sz/2,-sz/2,sz,sz,sz*.27);g.fill();g.shadowColor='transparent';g.font=Math.round(sz*.6)+'px "Segoe UI Emoji","Noto Color Emoji",'+F;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#1B2233';g.fillText(e,0,sz*.04);g.restore()});
    if(D.title){const a=ease(clamp((t-.15)/.5)),font='800 '+Math.round((ratio>1.2?66:72)*U)+'px '+F,maxW=ratio>1.2?(drawn&&crowd?W*.42:W*.8):W*.84,ls=wrap(D.title,font,maxW).slice(0,3),lh=(ratio>1.2?86:94)*U,right=ratio>1.2&&drawn&&crowd,x=right?W*.95:W/2,y=ratio>1.2?(right?H*.16:H*.2):H*.085;g.globalAlpha=a;g.font=font;g.direction=rtl(D.title)?'rtl':'ltr';g.textAlign=right?'right':'center';g.textBaseline='middle';
      ls.forEach((l,i)=>{const w=g.measureText(l).width,yy=y+i*lh+(1-a)*22*U,x0=right?x-w:x-w/2;g.fillStyle=D.accent;g.beginPath();g.roundRect(x0-24*U,yy-lh*.47,w+48*U,lh*.94,18*U);g.fill();g.fillStyle='#FFFFFF';g.fillText(l,x,yy+3*U)});g.globalAlpha=1}
    const q=groups.find((z,i)=>f>=z[0][1]&&f<(groups[i+1]?groups[i+1][0][1]:z[z.length-1][2]+fps*.4));
    if(q){const pill=D.subs==='pill',sing=D.subs==='karaoke',big=D.subs==='words'||pill,size=Math.round((big?(ratio<1?74:62):(ratio<1?50:46))*U),font=(big?'800 ':'600 ')+size+'px '+F,line=q.map(z=>z[0]).join(' '),ar=rtl(line),ls=wrap(line,font,W*.86),lh=size*1.42,y0=H*(D.spot==='middle'?.52:D.spot==='high'?(D.title?.34:.16):ratio<1?.76:D.color==='cinema'?.80:.86)-(ls.length-1)*lh/2;g.font=font;g.direction=ar?'rtl':'ltr';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
      if(pill)ls.forEach((l,j)=>{const w=g.measureText(l).width,y=y0+j*lh;g.fillStyle=D.accent;g.beginPath();g.roundRect(W/2-w/2-26*U,y-lh*.48,w+52*U,lh*.96,24*U);g.fill()});
      if(!big){const w=Math.max(...ls.map(l=>g.measureText(l).width));g.fillStyle='rgba(8,12,26,.62)';g.beginPath();g.roundRect(W/2-w/2-26*U,y0-lh*.55,w+52*U,lh*ls.length+lh*.1,16*U);g.fill()}
      let i=0;ls.forEach((l,j)=>{const y=y0+j*lh;if(big&&!pill){g.strokeStyle='rgba(6,10,24,.92)';g.lineWidth=size*.2;g.strokeText(l,W/2,y)}g.fillStyle='#FFFFFF';g.fillText(l,W/2,y);
        if(big||sing){const ws=l.split(' '),total=g.measureText(l).width,sp=g.measureText(' ').width;let x=W/2+(ar?total/2:-total/2);g.save();for(const z of ws){const w=g.measureText(z).width,now=q[i];if(now&&f>=now[1]&&(sing||f<now[2])){g.beginPath();g.rect(ar?x-w-sp*.4:x-sp*.4,y-lh*.6,w+sp*.8,lh*1.2);g.clip();g.fillStyle='#FFD84D';g.fillText(l,W/2,y)}x+=(ar?-1:1)*(w+sp);i++}g.restore()}})}
    if(D.credit){g.font='500 '+Math.round(22*U)+'px '+F;g.textAlign='left';g.direction='ltr';g.textBaseline='bottom';g.fillStyle='rgba(255,255,255,.75)';g.fillText(D.credit,18*U,H-14*U)}
    if(logo){const k=Math.min(W*.2/logo.width,H*.06/logo.height,1e3),w=logo.width*k,h=logo.height*k,p=9*U,x=W-w-28*U,y=28*U;g.globalAlpha=.94;g.fillStyle='#FFFFFF';g.beginPath();g.roundRect(x-p,y-p,w+2*p,h+2*p,10*U);g.fill();g.drawImage(logo,x,y,w,h);g.globalAlpha=1}
    const cf=Math.round(fps*.5);if(before&&D.cut!=='cut'&&f<cf){const e=ease((f+1)/cf);
      if(D.cut==='fade'){g.globalAlpha=1-e;g.drawImage(before,0,0,W,H)}
      else if(D.cut==='zoom'){g.globalAlpha=1-e;const z=1+e*.5;g.drawImage(before,W/2-W*z/2,H/2-H*z/2,W*z,H*z)}
      else if(D.cut==='slide'){const now=await createImageBitmap(c);g.drawImage(before,e*W,0,W,H);g.drawImage(now,(e-1)*W,0,W,H);now.close()}
      else{g.save();g.beginPath();g.moveTo(0,0);const x=W*(1-e)*1.2;g.lineTo(x,0);g.lineTo(x-W*.2,H);g.lineTo(0,H);g.closePath();g.clip();g.drawImage(before,0,0,W,H);g.restore()}g.globalAlpha=1}
  }
  return {c,frame};
}
/** Pictures only, to look at a scene before making it. */
async function still(at){const s=await stage();const out=[];for(const f of at){await s.frame(Math.max(0,Math.min(D.frames-1,f)));out.push(s.c.toDataURL('image/jpeg',.86).split(',')[1])}return JSON.stringify(out)}
/** The frames from one on, encoded: lengths, which ones are key frames, and the bytes. It stops after a minute with what it has, so a slow phone takes more turns instead of running out of time. */
async function shoot(from=0){
  const turn=new MessageChannel(),breathe=()=>new Promise(r=>{turn.port1.onmessage=r;turn.port2.postMessage(0)}); // not a timer, which slows down while the screen is off
  if(typeof VideoEncoder==='undefined')throw new Error('no encoder');
  const s=await stage(),{W,H,fps,bitrate}=D,able=[];
  for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e01f','avc1.42001f']){for(const more of [{hardwareAcceleration:'prefer-software'},{}]){const q={codec,width:W,height:H,bitrate,framerate:fps,avc:{format:'avc'},...more};try{if((await VideoEncoder.isConfigSupported(q)).supported)able.push(q)}catch{}}}
  if(!able.length)throw new Error('no encoder');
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
  if(bad)throw bad;if(!parts.length)throw fail('nothing came out');
  const all=new Uint8Array(size.reduce((a,b)=>a+b,0));let at=0;for(const p of parts){all.set(p,at);at+=p.length}
  return JSON.stringify({size,key,desc,last:s.c.toDataURL('image/jpeg',.9).split(',')[1],data:text64(all)});
  }
}
`
/** A script for the sealed page: `still` gives pictures of the frames asked for, `shoot` the scene itself, as much of it as fits in one turn. */
export const stageScript = (d: Shot, run: string) => `(async()=>{const D=${JSON.stringify(d).replace(/</g, '\\u003c')};${STAGE};return ${run}})()`
export const STAGE_PAGE = `<!doctype html><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; media-src blob:; img-src blob: data:">`
