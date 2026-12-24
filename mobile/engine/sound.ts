// The studio's sound: voices, music made on the spot and their mix. Kept as text because it runs in a sealed page. No backticks or template holes inside.
export const MUSICS = ['none', 'calm', 'happy', 'epic', 'tech', 'sad', 'mine'] as const
/** Sounds made on the spot. The last five go on for as long as they are asked to. */
export const FX = ['whoosh', 'pop', 'ding', 'boom', 'riser', 'rain', 'wind', 'sea', 'heart', 'clock'] as const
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
const R=48000,len=Math.ceil(D.seconds*R),c=new OfflineAudioContext(2,len,R),out=c.createDynamicsCompressor();out.threshold.value=-12;out.ratio.value=4;out.connect(c.destination);
const rec=async s=>{try{return await c.decodeAudioData(bin(s).buffer)}catch{throw new Error('track file')}},spans=[];
// A sound has its own level and its own coming and going, and steps back while someone talks.
const strip=(t,full)=>{const e=Math.min(D.seconds,t.to||D.seconds),a=Math.min(t.at,e),v=t.volume/10*full,g=c.createGain(),q=c.createGain(),half=(e-a)/2,i=Math.min(t.fadeIn,half),o=Math.min(t.fadeOut,half);g.gain.setValueAtTime(0,0);if(i>.01){g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(v,a+i)}else g.gain.setValueAtTime(v,a);g.gain.setValueAtTime(v,e-o);g.gain.linearRampToValueAtTime(0,e+.005);g.connect(q);q.connect(out);
  if(t.duck)for(const [x,y] of spans){q.gain.setTargetAtTime(.32,Math.max(0,x-.15),.12);q.gain.setTargetAtTime(1,y,.35)}return {g,a,e}};
for(const v of D.voices){const p=new Int16Array(bin(v.data).buffer),b=c.createBuffer(1,Math.max(1,p.length),24000),q=b.getChannelData(0);for(let i=0;i<p.length;i++)q[i]=p[i]/32768;const s=c.createBufferSource();s.buffer=b;const warm=c.createBiquadFilter();warm.type='lowshelf';warm.frequency.value=180;warm.gain.value=2;const air=c.createBiquadFilter();air.type='highshelf';air.frequency.value=5000;air.gain.value=2.5;s.connect(warm);warm.connect(air);const loud=c.createGain();loud.gain.value=D.voice/10;air.connect(loud);loud.connect(out);s.start(v.at);spans.push([v.at,v.at+b.duration])}
const M0=D.music,{g:fade,a:first}=strip(M0,.55);
if(M0.mood==='mine'&&M0.file){const b=await rec(M0.file),s=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(fade);s.start(first)}
else if(M0.mood!=='none'){const M={calm:[76,[[57,60,64],[53,57,60],[60,64,67],[55,59,62]],0,.5],happy:[112,[[60,64,67],[55,59,62],[57,60,64],[53,57,60]],1,1],epic:[92,[[50,53,57],[46,50,53],[53,57,60],[48,52,55]],2,1],tech:[118,[[57,60,64],[57,60,65],[53,57,60],[55,59,62]],1,.8],sad:[62,[[57,60,64],[52,55,59],[53,57,60],[52,56,59]],0,.4]}[M0.mood],[bpm,chords,beat,busy]=M,B=60/bpm,hz=n=>440*Math.pow(2,(n-69)/12);
  const room=c.createConvolver(),ir=c.createBuffer(2,R*1.8,R);let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;for(let k=0;k<2;k++){const d=ir.getChannelData(k);for(let i=0;i<d.length;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/d.length,3)}room.buffer=ir;const wet=c.createGain();wet.gain.value=.35;room.connect(wet);wet.connect(fade);
  const tone=(type,f,at,dur,vol,cut,pan,slow)=>{if(at>=D.seconds)return;const o=c.createOscillator(),g=c.createGain(),l=c.createBiquadFilter(),p=c.createStereoPanner();o.type=type;o.frequency.value=f;l.type='lowpass';l.frequency.value=cut;p.pan.value=pan;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(vol,at+(slow?dur*.3:.008));if(slow)g.gain.linearRampToValueAtTime(0,at+dur*1.15);else g.gain.exponentialRampToValueAtTime(.0008,at+dur);o.connect(l);l.connect(g);g.connect(p);p.connect(fade);p.connect(room);o.start(at);o.stop(at+dur*1.2)};
  const nb=c.createBuffer(1,R*.3,R),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=rnd()*2-1;const hit=(at,vol,f,dur)=>{if(at>=D.seconds)return;const s=c.createBufferSource(),h=c.createBiquadFilter(),g=c.createGain();s.buffer=nb;h.type='highpass';h.frequency.value=f;g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.0008,at+dur);s.connect(h);h.connect(g);g.connect(fade);s.start(at);s.stop(at+dur)};
  const kick=(at,vol)=>{if(at>=D.seconds)return;const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(130,at);o.frequency.exponentialRampToValueAtTime(42,at+.14);g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.0008,at+.3);o.connect(g);g.connect(fade);o.start(at);o.stop(at+.32)};
  for(let bar=0,t=0;t<D.seconds;bar++,t+=B*4){const ch=chords[bar%4],late=bar>=2;
    ch.forEach((n,i)=>{tone(M0.mood==='epic'?'sawtooth':'triangle',hz(n),t,B*4,.075,M0.mood==='epic'?900:1300,(i-1)*.5,true);tone('sine',hz(n+12)*1.003,t,B*4,.03,3000,(1-i)*.6,true)});
    tone('sine',hz(ch[0]-12),t,B*(beat?1.6:4),.17,400,0,!beat);if(beat)tone('sine',hz(ch[0]-12),t+B*2,B*1.6,.15,400,0,false);
    if(late)for(let i=0;i<8;i++)if(busy>.45||i%2===0)tone(M0.mood==='tech'?'square':'triangle',hz(ch[[0,1,2,1,0,2,1,2][(i+bar)%8]]+12),t+i*B/2,B*.9,M0.mood==='tech'?.028:.06,M0.mood==='tech'?1800:2600,i%2?.35:-.35,false);
    if(beat&&late)for(let i=0;i<4;i++){if(beat===2?i%2===0:true)kick(t+i*B,beat===2?.42:.26);if(i%2)hit(t+i*B,.07,1800,.14);hit(t+i*B+B/2,.03,7000,.05)}}}
// ---- the added sounds
const NOISE=c.createBuffer(1,R*4,R);{const d=NOISE.getChannelData(0);let s=11;for(let i=0;i<d.length;i++){s=(s*16807)%2147483647;d[i]=s/1073741823.5-1}}
const amp=(to,pts)=>{const g=c.createGain();pts.forEach(([t,v],i)=>i?g.gain.linearRampToValueAtTime(v,t):g.gain.setValueAtTime(v,t));g.connect(to);return g},band=(to,type,f,q)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q||.7;b.connect(to);return b},hiss=(to,a,e)=>{const s=c.createBufferSource();s.buffer=NOISE;s.loop=true;s.connect(to);s.start(a);s.stop(e);return s},osc=(to,type,f,a,e)=>{const o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f,a);o.connect(to);o.start(a);o.stop(e);return o},wave=(f,depth,to,a,e)=>{const g=c.createGain();g.gain.value=depth;g.connect(to);osc(g,'sine',f,a,e)};
const MAKE={
  whoosh:(g,a)=>{const b=band(amp(g,[[a,0],[a+.28,1],[a+.7,0]]),'bandpass',300,1.2);b.frequency.setValueAtTime(300,a);b.frequency.exponentialRampToValueAtTime(3200,a+.35);b.frequency.exponentialRampToValueAtTime(500,a+.7);hiss(b,a,a+.7)},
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
const mix=await c.startRendering();let peak=0;for(let k=0;k<2;k++)for(const v of mix.getChannelData(k))peak=Math.max(peak,Math.abs(v));if(peak>.9)for(let k=0;k<2;k++){const d=mix.getChannelData(k);for(let i=0;i<d.length;i++)d[i]*=.9/peak}
if(D.raw){const l=mix.getChannelData(0),r=mix.getChannelData(1),o=new Int16Array(len>>1);for(let i=0;i<o.length;i++)o[i]=(l[i*2]+l[i*2+1]+r[i*2]+r[i*2+1])*8191;return text64(new Uint8Array(o.buffer))}
if(typeof AudioEncoder==='undefined')throw new Error('no sound encoder');
let cfg=null;for(const q of [{codec:'mp4a.40.2',sampleRate:R,numberOfChannels:2,bitrate:128000},{codec:'opus',sampleRate:R,numberOfChannels:2,bitrate:112000}])try{if((await AudioEncoder.isConfigSupported(q)).supported){cfg=q;break}}catch{}if(!cfg)throw new Error('no sound encoder');
const parts=[],size=[];let desc='',bad=null;const enc=new AudioEncoder({output:(x,m)=>{const u=new Uint8Array(x.byteLength);x.copyTo(u);parts.push(u);size.push(u.length);const d=m&&m.decoderConfig&&m.decoderConfig.description;if(d)desc=text64(new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d))},error:e=>{bad=e}});enc.configure(cfg);
const a=mix.getChannelData(0),b=mix.getChannelData(1),step=cfg.codec==='opus'?4800:4096;for(let i=0;i<len;i+=step){if(bad)throw bad;const n=Math.min(step,len-i),z=new Float32Array(n*2);z.set(a.subarray(i,i+n),0);z.set(b.subarray(i,i+n),n);const d=new AudioData({format:'f32-planar',sampleRate:R,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i*1e6/R),data:z});enc.encode(d);d.close();if(enc.encodeQueueSize>24)await new Promise(r=>enc.addEventListener('dequeue',r,{once:true}))}
await enc.flush();enc.close();if(bad)throw bad;const all=new Uint8Array(size.reduce((x,y)=>x+y,0));let at=0;for(const p of parts){all.set(p,at);at+=p.length}
return JSON.stringify({opus:cfg.codec==='opus',size,desc,data:text64(all)})})()`}`
