// The studio's sound: voices, music made on the spot and their mix. Kept as text because it runs in a sealed page. No backticks or template holes inside.
export const MUSICS = ['none', 'calm', 'happy', 'epic', 'tech', 'sad', 'lofi', 'orient', 'mine'] as const
/** Sounds made on the spot. The last five go on for as long as they are asked to. */
export const FX = ['whoosh', 'swish', 'pop', 'tick', 'shutter', 'ding', 'boom', 'riser', 'rain', 'wind', 'sea', 'heart', 'clock'] as const
/** One sound beside the voice: when it starts and ends in seconds, how loud it is, how long it comes and goes, and whether it steps back while someone talks. */
export type Strip = { at: number; to: number; /** 0 to 10. */ volume: number; fadeIn: number; fadeOut: number; duck: boolean }
export type Sound = { seconds: number; voices: { at: number; data: string }[]; /** 0 to 10. */ voice: number; music: Strip & { mood: (typeof MUSICS)[number]; file?: string }; tracks: (Strip & { fx?: (typeof FX)[number]; file?: string })[]; /** Plain sound to listen to, instead of what goes into a film. */ raw?: boolean }

const TOOLS = String.raw`
const bin=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u},text64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
`
/** Any recording as 24 kHz mono sound, evened out in loudness and without the silence at its ends. */
export const plainScript = (data: string) => `(async()=>{const S=${JSON.stringify(data)};${TOOLS}${String.raw`
const c=new OfflineAudioContext(1,24000,24000),b=await c.decodeAudioData(bin(S).buffer),n=Math.min(b.length,24000*120),x=new Float32Array(n);for(let k=0;k<b.numberOfChannels;k++){const d=b.getChannelData(k);for(let i=0;i<n;i++)x[i]+=d[i]/b.numberOfChannels}
let top=0;for(const v of x)top=Math.max(top,Math.abs(v));if(top<.004)return 'silent';const edge=top*.03;let from=0,to=n-1;while(from<to&&Math.abs(x[from])<edge)from++;while(to>from&&Math.abs(x[to])<edge)to--;from=Math.max(0,from-1200);to=Math.min(n,to+2400);
const o=new Int16Array(to-from),g=.89/top;for(let i=0;i<o.length;i++)o[i]=Math.max(-1,Math.min(1,x[from+i]*g))*32767;return text64(new Uint8Array(o.buffer))})()`}`

/** The whole sound of a film, encoded. */
export const mixScript = (d: Sound) => `(async()=>{const D=${JSON.stringify(d)};${TOOLS}${String.raw`
const R=48000,len=Math.ceil(D.seconds*R),c=new OfflineAudioContext(2,len,R),out=c.createDynamicsCompressor();out.threshold.value=-10;out.ratio.value=3;out.attack.value=.004;out.release.value=.18;out.connect(c.destination);
const rec=async s=>{try{return await c.decodeAudioData(bin(s).buffer)}catch{throw new Error('track file')}},spans=[];
// A sound has its own level and its own coming and going, and steps back while someone talks.
const strip=(t,full)=>{const e=Math.min(D.seconds,t.to||D.seconds),a=Math.min(t.at,e),v=t.volume/10*full,g=c.createGain(),q=c.createGain(),half=(e-a)/2,i=Math.min(t.fadeIn,half),o=Math.min(t.fadeOut,half);g.gain.setValueAtTime(0,0);if(i>.01){g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(v,a+i)}else g.gain.setValueAtTime(v,a);g.gain.setValueAtTime(v,e-o);g.gain.linearRampToValueAtTime(0,e+.005);g.connect(q);q.connect(out);
  if(t.duck)for(const [x,y] of spans){q.gain.setTargetAtTime(.36,Math.max(0,x-.15),.12);q.gain.setTargetAtTime(1,y,.35)}return {g,a,e}};
for(const v of D.voices){const p=new Int16Array(bin(v.data).buffer),b=c.createBuffer(1,Math.max(1,p.length),24000),q=b.getChannelData(0);for(let i=0;i<p.length;i++)q[i]=p[i]/32768;const s=c.createBufferSource();s.buffer=b;
  // As a voice is treated in a studio: no rumble, less mud, more presence, and an even level.
  const eq=(type,f,db,q)=>{const z=c.createBiquadFilter();z.type=type;z.frequency.value=f;z.gain.value=db;z.Q.value=q||.7;return z},even=c.createDynamicsCompressor();even.threshold.value=-24;even.ratio.value=3;even.attack.value=.006;even.release.value=.16;const air=eq('highshelf',7000,3),line=[s,eq('highpass',75,0),eq('lowshelf',170,1.5),eq('peaking',380,-2.5,1),eq('peaking',3200,3,.9),even,air];line.reduce((x,y)=>(x.connect(y),y));const loud=c.createGain();loud.gain.value=D.voice/10;air.connect(loud);loud.connect(out);s.start(v.at);spans.push([v.at,v.at+b.duration])}
const M0=D.music,{g:fade,a:first}=strip(M0,.55);
if(M0.mood==='mine'&&M0.file){const b=await rec(M0.file),s=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(fade);s.start(first)}
else if(M0.mood!=='none'){
  // Eight bars are played, two at a time because fewer notes at once are much quicker, with every tail running on into the beginning. They are laid again for as long as the film lasts. A long film costs no more than a short one.
  const T={calm:{bpm:82,ch:[[53,57,60,64,67],[57,60,64,67],[50,57,60,65],[55,58,62,65]],root:[41,45,38,43],scale:[65,67,69,72,74,76]},
    happy:{bpm:114,ch:[[60,64,67,74],[55,59,62,69],[57,60,64,71],[53,57,60,67]],root:[36,43,45,41],scale:[72,74,76,79,81,84]},
    epic:{bpm:96,ch:[[50,57,62,65],[46,53,58,62],[53,57,60,65],[48,55,60,64]],root:[38,34,41,36],scale:[74,77,79,81,84,86]},
    tech:{bpm:120,ch:[[57,60,64,71],[53,57,60,67],[60,64,67,71],[55,59,62,69]],root:[33,41,36,43],scale:[69,72,74,76,79,81]},
    sad:{bpm:68,ch:[[57,60,64,71],[52,59,64,67],[53,57,60,64],[52,56,59,62]],root:[45,40,41,40],scale:[69,71,72,76,77,79]},
    lofi:{bpm:80,ch:[[50,53,57,60,64],[55,59,62,65],[48,52,55,59,62],[57,60,64,67]],root:[38,43,36,45],scale:[69,72,74,76,79,81],swing:.14},
    orient:{bpm:98,ch:[[50,57,62],[50,57,62],[55,58,62],[50,57,62]],root:[38,38,43,38],scale:[74,75,78,79,81,82,84]}}[M0.mood],m=M0.mood,B=60/T.bpm,bar=B*4,loop=Math.round(bar*8*R)/R;
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,hz=n=>440*Math.pow(2,(n-69)/12);
  const ir=c.createBuffer(2,R*2.2,R);for(let k=0;k<2;k++){const d=ir.getChannelData(k);let lp=0;for(let i=0;i<d.length;i++){const e=Math.pow(1-i/d.length,2.6);lp+=((rnd()*2-1)-lp)*(.25+.55*e);d[i]=lp*e*1.6}}
  const nb=c.createBuffer(1,R,R),nd=nb.getChannelData(0);for(let i=0;i<R;i++)nd[i]=rnd()*2-1;
  const play=async write=>{const n=Math.round(loop*R),o=c.createBuffer(2,n,R);for(let q=0;q<4;q++){const r=await two(I=>write(I,fn=>{for(const b of [q*2,q*2+1])fn((b-q*2)*bar,b,T.ch[b%4],T.root[b%4])})),from=Math.round(q*2*bar*R);for(let k=0;k<2;k++){const d=o.getChannelData(k),v=r.getChannelData(k);for(let i=0;i<v.length;i++)d[(from+i)%n]+=v[i]}}return o};
  const two=async write=>{const x=new OfflineAudioContext(2,Math.round(bar*4*R),R),dry=x.createGain(),pump=x.createGain();dry.connect(x.destination);pump.connect(dry);
    const room=x.createConvolver();room.buffer=ir;const wet=x.createGain();wet.gain.value=.30;room.connect(wet);wet.connect(dry);
    const echo=x.createDelay(1.5),back=x.createGain(),dull=x.createBiquadFilter();echo.delayTime.value=B*.75;back.gain.value=.34;dull.type='lowpass';dull.frequency.value=2600;echo.connect(dull);dull.connect(back);back.connect(echo);dull.connect(dry);
    const env=(at,v,a,d,to,pan)=>{const g=x.createGain(),p=x.createStereoPanner();p.pan.value=pan||0;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+a);g.gain.exponentialRampToValueAtTime(.0006,at+a+d);g.connect(p);for(const z of to)p.connect(z);return g},tone=(to,type,f,at,len,cents)=>{const o=x.createOscillator();o.type=type;o.frequency.setValueAtTime(f,at);if(cents)o.detune.value=cents;o.connect(to);o.start(at);o.stop(at+len);return o},cutoff=(to,type,f,q)=>{const l=x.createBiquadFilter();l.type=type;l.frequency.value=f;l.Q.value=q||.7;l.connect(to);return l},noise=(to,at,len)=>{const s=x.createBufferSource();s.buffer=nb;s.connect(to);s.start(at,rnd()*.5,len)};
    write({
      pad(ns,at,len,v,f){ns.forEach((n,i)=>{const g=x.createGain(),p=x.createStereoPanner();p.pan.value=(i/(ns.length-1||1)-.5)*1.1;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+len*.28);g.gain.setValueAtTime(v,at+len*.8);g.gain.linearRampToValueAtTime(0,at+len*1.18);g.connect(p);p.connect(pump);p.connect(room);const l=cutoff(g,'lowpass',f*.6,.9);l.frequency.setValueAtTime(f*.6,at);l.frequency.linearRampToValueAtTime(f*1.3,at+len*.6);l.frequency.linearRampToValueAtTime(f*.6,at+len*1.18);for(const d of [-9,8])tone(l,'sawtooth',hz(n),at,len*1.2,d)})},
      // A struck string: a bright start that dies sooner than the note itself.
      keys(n,at,v,len,pan){const f=hz(n),g=env(at,v,.004,len,[pump,room],pan);tone(g,'sine',f,at,len+.1);tone(env(at,v*.42,.003,len*.45,[pump,room],pan),'sine',f*2.001,at,len*.6);tone(env(at,v*.20,.002,len*.16,[pump],pan),'triangle',f*4.01,at,len*.3);noise(cutoff(env(at,v*.10,.001,.02,[pump],pan),'bandpass',2400,1),at,.03)},
      pluck(n,at,v,len,pan,type){const g=env(at,v,.003,len,[pump,echo,room],pan),l=cutoff(g,'lowpass',4200,2.2);l.frequency.setValueAtTime(5200,at);l.frequency.exponentialRampToValueAtTime(700,at+len*.7);tone(l,type||'sawtooth',hz(n),at,len+.1,-5);tone(l,'triangle',hz(n),at,len+.1,5)},
      bass(n,at,v,len){const g=env(at,v,.012,len,[pump]);tone(g,'sine',hz(n),at,len+.1);tone(cutoff(env(at,v*.30,.008,len*.6,[pump]),'lowpass',420),'sawtooth',hz(n),at,len+.1)},
      kick(at,v){const o=tone(env(at,v,.002,.26,[dry]),'sine',150,at,.32);o.frequency.exponentialRampToValueAtTime(44,at+.09);noise(cutoff(env(at,v*.22,.001,.012,[dry]),'highpass',2500),at,.02);pump.gain.setTargetAtTime(.45,at,.008);pump.gain.setTargetAtTime(1,at+.09,.09)},
      clap(at,v){for(const d of [0,.011,.022])noise(cutoff(env(at+d,v*(d>.02?1:.6),.001,d>.02?.15:.012,[dry,room]),'bandpass',1700,.9),at+d,.2)},
      snare(at,v){noise(cutoff(env(at,v,.001,.13,[dry,room]),'highpass',1300),at,.16);const o=tone(env(at,v*.8,.001,.09,[dry]),'triangle',220,at,.12);o.frequency.exponentialRampToValueAtTime(150,at+.07)},
      hat(at,v,len,pan){noise(cutoff(env(at,v,.001,len||.035,[dry],pan),'highpass',8200),at,(len||.035)+.02)},
      tom(at,v,f){const o=tone(env(at,v,.003,.42,[dry,room]),'sine',f*1.7,at,.5);o.frequency.exponentialRampToValueAtTime(f,at+.10);noise(cutoff(env(at,v*.25,.001,.05,[dry]),'lowpass',900),at,.06)},
      doum(at,v){const o=tone(env(at,v,.002,.24,[dry,room]),'sine',165,at,.3);o.frequency.exponentialRampToValueAtTime(88,at+.05);noise(cutoff(env(at,v*.2,.001,.02,[dry]),'lowpass',1200),at,.03)},
      tek(at,v){noise(cutoff(env(at,v,.001,.045,[dry,room],.2),'bandpass',3600,1.6),at,.06);tone(env(at,v*.5,.001,.05,[dry],.2),'triangle',860,at,.07)},
      dust(v){const s=x.createBufferSource();s.buffer=nb;s.loop=true;const g=x.createGain();g.gain.value=v;s.connect(cutoff(cutoff(g,'highpass',1500),'lowpass',5200));g.connect(dry);s.start(0);s.stop(bar*2)},
    });
    return x.startRendering()};
  // A short phrase that comes back with a small change, as a tune does.
  const phrase=[];for(let i=0,at=3;i<16;i++){at=Math.max(0,Math.min(T.scale.length-1,at+[-2,-1,-1,1,1,2,0][Math.floor(rnd()*7)]));phrase.push(at)}
  const sw=i=>i%2?(T.swing||0)*B:0;
  const tune=await play((I,bars)=>{if(m==='lofi')I.dust(.002);bars((t,b,ch,r)=>{const mel=(i,oct)=>T.scale[phrase[(i+(b%4===3?5:0))%16]]+(oct||0);
    if(m==='calm'){I.pad(ch,t,bar,.020,1500);ch.forEach((n,i)=>I.keys(n+12,t+i*B*.5,.085,2.4,(i-2)*.25));for(const i of [5,6])I.keys(mel(i+b%2*3,0),t+i*B*.5+B*.5,.075,1.8,.3);I.bass(r,t,.20,bar*.9)}
    else if(m==='sad'){I.pad(ch,t,bar,.022,1000);[0,1,2,3,2,1].forEach((j,i)=>I.keys(ch[j%ch.length]+(j>2?0:12),t+i*B*.66,.09,2.6,(j-1.5)*.25));if(b%2)I.keys(mel(b,12),t+B*2,.07,3,.25);I.bass(r,t,.17,bar)}
    else if(m==='happy'){I.pad(ch,t,bar,.012,2600);for(let i=0;i<8;i++){if([0,3,6].includes(i))for(const n of ch.slice(0,3))I.pluck(n+12,t+i*B*.5,.050,.34,(n%3-1)*.4,'square');if((i*5+b)%3)I.pluck(mel(i+(b%2)*8),t+i*B*.5,.062,.42,i%2?.35:-.35)}for(const i of [0,1.5,2,3.5])I.bass(r+(i===3.5?7:0),t+i*B,.26,B*.7)}
    else if(m==='epic'){I.pad(ch,t,bar,.030,1500+b*180);for(let i=0;i<16;i++)I.pluck(ch[[0,2,1,2][i%4]]+(i%8>5?12:0),t+i*B/4,i%4?.040:.070,.16,i%2?.3:-.3);if(b%2===0)I.pad([mel(b)-12,mel(b)],t,bar*2,.016,3200);I.bass(r,t,.30,bar);I.bass(r,t+B*2,.22,B*1.8)}
    else if(m==='tech'){I.pad(ch,t,bar,.017,1700);for(let i=0;i<16;i++)if(i%16!==7)I.pluck(ch[(i*3+b)%ch.length]+(i%5===0?24:12),t+i*B/4,i%4===0?.060:.040,.20,Math.sin(i)*.5,i%3?'sawtooth':'square');for(let i=0;i<8;i++)if(i%2)I.bass(r+12,t+i*B*.5,.24,B*.42)}
    else if(m==='lofi'){for(const at of [0,2.5])ch.forEach((n,i)=>I.keys(n+(i>2?0:12),t+at*B+sw(at*2)+i*.012,.075,1.9,(i-2)*.2));for(const i of [3,5,6])if((i+b)%3)I.keys(mel(i),t+i*B*.5+sw(i),.066,1.1,.3);I.bass(r,t,.30,B*1.6);I.bass(r+(b%2?7:0),t+B*2.5+sw(5),.26,B*1.2)}
    else{I.pad([ch[0],ch[1]],t,bar,.020,900);for(let i=0;i<8;i++){const n=mel(i+b%2*8);if((i*3+b)%4!==1){I.pluck(n-12,t+i*B*.5,.085,.40,-.15);if(i%4===2){I.pluck(n-12,t+i*B*.5+B*.17,.05,.2,.1);I.pluck(n-11,t+i*B*.5+B*.085,.04,.12,.1)}}}I.bass(r,t,.26,B*1.4);I.bass(r+7,t+B*2,.2,B*1.2)}})});
  const beat=await play((I,bars)=>bars((t,b)=>{const fill=b===7;
    if(m==='happy'||m==='tech'){for(let i=0;i<4;i++){I.kick(t+i*B,.62);if(i%2)I.clap(t+i*B,.26);I.hat(t+i*B+B/2,.12,.09,.2)}for(let i=0;i<16;i++)I.hat(t+i*B/4,i%4===2?.05:.028,.025,i%2?.3:-.3);if(fill)for(let i=0;i<4;i++)I.snare(t+B*3+i*B/4,.10+i*.05)}
    else if(m==='epic'){for(const i of [0,1.5,2.5])I.tom(t+i*B,.62,54);I.clap(t+B*2,.24);for(let i=0;i<8;i++)I.hat(t+i*B/2,.05,.05,i%2?.3:-.3);if(b%2)for(const [i,f] of [[3,120],[3.25,100],[3.5,82],[3.75,66]])I.tom(t+i*B,.40,f)}
    else if(m==='lofi'){for(const i of [0,2.5,...(b%2?[1.75]:[])])I.kick(t+i*B+sw(i*2%2),.55);for(const i of [1,3])I.snare(t+i*B+.012,.20);for(let i=0;i<8;i++)I.hat(t+i*B/2+sw(i),i%2?.035:.055,.03,.25)}
    else if(m==='orient'){for(const [i,k] of [[0,'doum'],[.5,'tek'],[1.5,'tek'],[2,'doum'],[3,'tek'],...(b%2?[[3.5,'tek'],[3.75,'tek']]:[[2.75,'tek']])])I[k](t+i*B,k==='doum'?.55:.22);for(let i=0;i<8;i++)I.hat(t+i*B/2,.030,.05,-.3)}
    else{for(const i of [0,2])I.kick(t+i*B,m==='calm'?.24:.12);if(m==='calm')for(let i=0;i<8;i++)I.hat(t+i*B/2,.020,.05,i%2?.4:-.4)}}));
  // The beat comes in after two bars, rests for two in the middle of a long film, and stops for the last breath.
  let sum=0;{const a=tune.getChannelData(0),b=beat.getChannelData(0);for(let i=0;i<a.length;i+=16)sum+=(a[i]+b[i])**2;sum=Math.sqrt(sum/(a.length/16))}const even=.17/Math.max(.01,sum);
  const lay=(buf,at,from,to)=>{if(to-at<.05)return;const s=c.createBufferSource(),g=c.createGain();s.buffer=buf;s.loop=true;s.connect(g);g.connect(fade);g.gain.setValueAtTime(even,at);g.gain.setValueAtTime(even,Math.max(at,to-.06));g.gain.linearRampToValueAtTime(0,to);s.start(at,from%loop);s.stop(to+.01)},len=D.seconds-first,nBars=Math.floor(len/bar),tail=D.seconds+.1,on=nBars>5?2:nBars>2?1:0;
  lay(tune,first,0,tail);const rest=nBars>=16?Math.floor(nBars/2):0,stop=nBars>3?first+Math.floor((len-.9)/B)*B-B:tail;if(rest){lay(beat,first+on*bar,on*bar,first+rest*bar);lay(beat,first+(rest+2)*bar,(rest+2)*bar,stop)}else lay(beat,first+on*bar,on*bar,stop)}
// ---- the added sounds
const NOISE=c.createBuffer(1,R*4,R);{const d=NOISE.getChannelData(0);let s=11;for(let i=0;i<d.length;i++){s=(s*16807)%2147483647;d[i]=s/1073741823.5-1}}
const amp=(to,pts)=>{const g=c.createGain();pts.forEach(([t,v],i)=>i?g.gain.linearRampToValueAtTime(v,t):g.gain.setValueAtTime(v,t));g.connect(to);return g},band=(to,type,f,q)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q||.7;b.connect(to);return b},hiss=(to,a,e)=>{const s=c.createBufferSource();s.buffer=NOISE;s.loop=true;s.connect(to);s.start(a);s.stop(e);return s},osc=(to,type,f,a,e)=>{const o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f,a);o.connect(to);o.start(a);o.stop(e);return o},wave=(f,depth,to,a,e)=>{const g=c.createGain();g.gain.value=depth;g.connect(to);osc(g,'sine',f,a,e)};
const MAKE={
  whoosh:(g,a)=>{const b=band(amp(g,[[a,0],[a+.28,1],[a+.7,0]]),'bandpass',300,1.2);b.frequency.setValueAtTime(300,a);b.frequency.exponentialRampToValueAtTime(3200,a+.35);b.frequency.exponentialRampToValueAtTime(500,a+.7);hiss(b,a,a+.7)},
  swish:(g,a)=>{const p=c.createStereoPanner();p.pan.setValueAtTime(.7,a);p.pan.linearRampToValueAtTime(-.7,a+.34);p.connect(g);const b=band(amp(p,[[a,0],[a+.13,.9],[a+.36,0]]),'bandpass',900,.9);b.frequency.setValueAtTime(700,a);b.frequency.exponentialRampToValueAtTime(5200,a+.15);b.frequency.exponentialRampToValueAtTime(900,a+.36);hiss(b,a,a+.38);const o=osc(amp(p,[[a,0],[a+.1,.10],[a+.3,0]]),'sine',180,a,a+.32);o.frequency.exponentialRampToValueAtTime(90,a+.3)},
  tick:(g,a)=>{hiss(band(amp(g,[[a,1.4],[a+.018,0]]),'bandpass',4200,3),a,a+.02);osc(amp(g,[[a,.35],[a+.05,0]]),'sine',1250,a,a+.06)},
  shutter:(g,a)=>{for(const [d,f] of [[0,3000],[.075,2100]]){hiss(band(amp(g,[[a+d,1.5],[a+d+.035,0]]),'bandpass',f,1.4),a+d,a+d+.04)}osc(amp(g,[[a,.3],[a+.06,0]]),'sine',140,a,a+.07)},
  pop:(g,a)=>{const o=osc(amp(g,[[a,0],[a+.006,.9],[a+.13,0]]),'sine',320,a,a+.14);o.frequency.exponentialRampToValueAtTime(980,a+.08)},
  ding:(g,a)=>{[[1318.5,.5],[2637,.22],[3951,.1]].forEach(([f,v])=>osc(amp(g,[[a,0],[a+.005,v],[a+.25,v*.45],[a+1.6,0]]),'sine',f,a,a+1.6))},
  boom:(g,a)=>{const o=osc(amp(g,[[a,0],[a+.01,1],[a+.3,.5],[a+1.6,0]]),'sine',120,a,a+1.6);o.frequency.exponentialRampToValueAtTime(34,a+.5);hiss(band(amp(g,[[a,0],[a+.01,.5],[a+.5,0]]),'lowpass',260),a,a+.5)},
  riser:(g,a)=>{const l=band(amp(g,[[a,0],[a+2.4,.55],[a+2.5,0]]),'lowpass',300);l.frequency.exponentialRampToValueAtTime(6000,a+2.4);hiss(l,a,a+2.5);const o=osc(amp(g,[[a,0],[a+2.4,.22],[a+2.5,0]]),'sawtooth',90,a,a+2.5);o.frequency.exponentialRampToValueAtTime(720,a+2.4)},
  rain:(g,a,e)=>{hiss(band(amp(g,[[a,.5]]),'highpass',1800),a,e);hiss(band(amp(g,[[a,.35]]),'lowpass',420),a,e)},
  wind:(g,a,e)=>{const v=amp(g,[[a,.8]]),b=band(v,'bandpass',420,1.6);wave(.13,220,b.frequency,a,e);wave(.21,.35,v.gain,a,e);hiss(b,a,e)},
  heart:(g,a,e)=>{for(let t=a;t<e;t+=.95)for(const [x,v] of [[0,1],[.24,.7]]){const o=osc(amp(g,[[t+x,0],[t+x+.015,v],[t+x+.18,0]]),'sine',74,t+x,t+x+.2);o.frequency.exponentialRampToValueAtTime(42,t+x+.16)}},
  clock:(g,a,e)=>{let k=0;for(let t=a;t<e;t+=.5,k++)hiss(band(amp(g,[[t,3],[t+.03,0]]),'bandpass',k%2?2100:2900,6),t,t+.035)},
  sea:(g,a,e)=>{const v=amp(g,[[a,.55]]),b=band(v,'lowpass',700);wave(.12,.4,v.gain,a,e);wave(.12,380,b.frequency,a,e);hiss(b,a,e)},
};
for(const t of D.tracks){if(t.at>=D.seconds)continue;const {g,a,e}=strip(t,.8);if(t.file){const s=c.createBufferSource();s.buffer=await rec(t.file);s.connect(g);s.start(a);s.stop(e)}else MAKE[t.fx](g,a,e)}
const mix=await c.startRendering();
// As loud as people are used to on a phone, measured where there is sound, with the highest peaks rounded off and never cut.
{const l=mix.getChannelData(0),r=mix.getChannelData(1),w=R*.4,lv=[];for(let i=0;i+w<=len;i+=w){let s=0;for(let j=0;j<w;j+=8)s+=l[i+j]*l[i+j]+r[i+j]*r[i+j];lv.push(s/(w/4))}const top=Math.max(1e-9,...lv),live=lv.filter(x=>x>top*.03),rms=Math.sqrt(live.reduce((s,x)=>s+x,0)/Math.max(1,live.length)),gain=D.voices.length||D.music.mood!=='none'?Math.max(.4,Math.min(D.voices.length?4:1.6,.155/Math.max(1e-5,rms))):1;
for(const d of [l,r])for(let i=0;i<d.length;i++){const v=d[i]*gain,a=Math.abs(v);d[i]=a<.78?v:Math.sign(v)*(.78+.17*Math.tanh((a-.78)/.17))}}
if(D.raw){const l=mix.getChannelData(0),r=mix.getChannelData(1),o=new Int16Array(len>>1);for(let i=0;i<o.length;i++)o[i]=(l[i*2]+l[i*2+1]+r[i*2]+r[i*2+1])*8191;return text64(new Uint8Array(o.buffer))}
if(typeof AudioEncoder==='undefined')throw new Error('no sound encoder');
let cfg=null;for(const q of [{codec:'mp4a.40.2',sampleRate:R,numberOfChannels:2,bitrate:128000},{codec:'opus',sampleRate:R,numberOfChannels:2,bitrate:112000}])try{if((await AudioEncoder.isConfigSupported(q)).supported){cfg=q;break}}catch{}if(!cfg)throw new Error('no sound encoder');
const parts=[],size=[];let desc='',bad=null;const enc=new AudioEncoder({output:(x,m)=>{const u=new Uint8Array(x.byteLength);x.copyTo(u);parts.push(u);size.push(u.length);const d=m&&m.decoderConfig&&m.decoderConfig.description;if(d)desc=text64(new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d))},error:e=>{bad=e}});enc.configure(cfg);
const a=mix.getChannelData(0),b=mix.getChannelData(1),step=cfg.codec==='opus'?4800:4096;for(let i=0;i<len;i+=step){if(bad)throw bad;const n=Math.min(step,len-i),z=new Float32Array(n*2);z.set(a.subarray(i,i+n),0);z.set(b.subarray(i,i+n),n);const d=new AudioData({format:'f32-planar',sampleRate:R,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i*1e6/R),data:z});enc.encode(d);d.close();if(enc.encodeQueueSize>24)await new Promise(r=>enc.addEventListener('dequeue',r,{once:true}))}
await enc.flush();enc.close();if(bad)throw bad;const all=new Uint8Array(size.reduce((x,y)=>x+y,0));let at=0;for(const p of parts){all.set(p,at);at+=p.length}
return JSON.stringify({opus:cfg.codec==='opus',size,desc,data:text64(all)})})()`}`
