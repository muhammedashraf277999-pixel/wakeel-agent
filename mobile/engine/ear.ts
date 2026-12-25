import { b64 } from './mail'
import { aside, SEALED } from './page'
import { ApiError, type Platform } from './platform'

// Hearing Egyptian Arabic on the device itself, with no internet. Midad by Ehab Negm (CC-BY-4.0) runs on ONNX Runtime (MIT); both are fetched once, when the person asks for them.
// The parts live in the hidden page's own store, not in the database: they are public, large, and the page can take them in small pieces.
const HF = 'https://huggingface.co/ehabnegm/Midad/resolve/', ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
export type EarPart = { name: string; url: string; hash: string; /** Known only roughly before it arrives. */ about: number }
/** Fixed versions, and used only when they are byte for byte the published ones. */
export const EAR: EarPart[] = [
  { name: 'ort', url: `${ORT}ort.wasm.bundle.min.mjs`, hash: '51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd', about: 77_024 },
  { name: 'wasm', url: `${ORT}ort-wasm-simd-threaded.wasm`, hash: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d', about: 14_848_852 },
  { name: 'words', url: `${HF}784c004b89e71fc954673df0bf2f8182ca62bd65/tokenizer.model`, hash: 'e92e03078371ae5b88133e9fc8b638d0fa9afc1da757996e0a325a32372fa50b', about: 258_000 },
  { name: 'model', url: `${HF}5e4367a145217db1c6a85d60f88300b4666b2ad3/midad.q4.onnx`, hash: 'cf57debe29fe9b935a8acbd8ca70aa7a6c3ddbb9694f309381773f75ffee8a65', about: 72_700_000 },
]
export const EAR_SIZE = EAR.reduce((n, x) => n + x.about, 0)
const PIECE = 3_000_000
/** Longer recordings go to a provider, or in parts. */
export const EAR_MINUTES = 20

const base = `const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),D=await new Promise((ok,no)=>{const r=indexedDB.open('ear',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}),
db=(mode,fn)=>new Promise((ok,no)=>{const t=D.transaction('p',mode),r=fn(t.objectStore('p'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error||new Error('store'))}),
sum=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');`
const page = (body: string) => `(async()=>{${base}try{${body}}finally{D.close()}})()`
const J = JSON.stringify

const have = page(`return JSON.stringify(await db('readonly',s=>s.getAllKeys()))`)
const put = (key: string, data: Uint8Array) => page(`const d=raw(${J(b64(data))});await db('readwrite',s=>s.put(d,${J(key)}));return 'ok'`)
const seal = (x: EarPart, n: number) => page(`const l=[];for(let i=0;i<${n};i++){const p=await db('readonly',s=>s.get(${J(x.name)}+':'+i));if(!p)return 'missing';l.push(p)}
const b=new Blob(l);l.length=0;const all=new Uint8Array(await b.arrayBuffer()),ok=await sum(all)===${J(x.hash)};await db('readwrite',s=>{if(ok)s.put(all,${J(x.name)});return s.delete(IDBKeyRange.bound(${J(`${x.name}:`)},${J(`${x.name};`)}))});return ok?'ok':'bad'`)

// Features as NeMo makes them for this model: 80 log-mel bands, 25 ms window, 10 ms step, each band brought to mean 0 and deviation 1.
const HEAR = `const {got,wav,times}=d;const SR=16000,N=512,W=400,H=160,M=80,win=new Float64Array(N);for(let i=0;i<W;i++)win[i+56]=.5-.5*Math.cos(2*Math.PI*i/(W-1));
const hz=m=>m<15?m*200/3:1000*Math.exp((m-15)*Math.log(6.4)/27),mel=f=>f<1000?f*3/200:15+Math.log(f/1000)*27/Math.log(6.4),top=mel(SR/2),edge=[...Array(M+2)].map((_,i)=>hz(top*i/(M+1))),bank=[];
for(let m=0;m<M;m++){const [a,b,c]=edge.slice(m,m+3),w=[];for(let k=0;k<=N/2;k++){const f=k*SR/N,v=Math.min((f-a)/(b-a),(c-f)/(c-b));if(v>0)w.push([k,v*2/(c-a)])}bank.push(w)}
const cos=new Float64Array(N/2),sin=new Float64Array(N/2),rev=new Uint16Array(N);for(let i=0;i<N/2;i++){cos[i]=Math.cos(2*Math.PI*i/N);sin[i]=-Math.sin(2*Math.PI*i/N)}for(let i=0;i<N;i++){let r=0;for(let b=0;b<9;b++)r|=(i>>b&1)<<(8-b);rev[i]=r}
const feats=x=>{const T=Math.floor(x.length/H)+1,o=new Float32Array(M*T),re=new Float64Array(N),im=new Float64Array(N),pw=new Float64Array(N/2+1),at=i=>i<0||i>=x.length?0:i?x[i]-.97*x[i-1]:x[0];
for(let t=0;t<T;t++){for(let i=0;i<N;i++){re[rev[i]]=win[i]?at(t*H+i-N/2)*win[i]:0;im[i]=0}
for(let s=2;s<=N;s*=2)for(let i=0;i<N;i+=s)for(let k=0;k<s/2;k++){const q=k*N/s,a=i+k,b=a+s/2,xr=re[b]*cos[q]-im[b]*sin[q],xi=re[b]*sin[q]+im[b]*cos[q];re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}
for(let k=0;k<=N/2;k++)pw[k]=re[k]*re[k]+im[k]*im[k];for(let m=0;m<M;m++){let v=0;for(const [k,w] of bank[m])v+=pw[k]*w;o[m*T+t]=Math.log(v+2**-24)}}
for(let m=0;m<M;m++){let a=0,v=0;for(let t=0;t<T;t++)a+=o[m*T+t];a/=T;for(let t=0;t<T;t++)v+=(o[m*T+t]-a)**2;v=Math.sqrt(v/Math.max(1,T-1))+1e-5;for(let t=0;t<T;t++)o[m*T+t]=(o[m*T+t]-a)/v}return [o,T]};
const vocab=[],num=(b,i)=>{let v=0,s=1,c;do{c=b[i++];v+=(c&127)*s;s*=128}while(c&128);return [v,i]},utf=new TextDecoder();
for(let b=got.words,i=0;i<b.length;){let tag,n;[tag,i]=num(b,i);if((tag&7)===2){[n,i]=num(b,i);if(tag===10){let piece='',kind=1;for(let j=i;j<i+n;){let t,l;[t,j]=num(b,j);if((t&7)===2){[l,j]=num(b,j);if(t===10)piece=utf.decode(b.subarray(j,j+l));j+=l}else if((t&7)===5)j+=4;else{[l,j]=num(b,j);if(t===24)kind=l}}vocab.push(kind===1||kind===4?piece:'')}i+=n}else if((tag&7)===5)i+=4;else if((tag&7)===1)i+=8;else [n,i]=num(b,i)}
const u=URL.createObjectURL(new Blob([got.ort],{type:'text/javascript'})),ort=await import(u);ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=got.wasm;ort.env.logLevel='error';
const net=await ort.InferenceSession.create(got.model,{executionProviders:['wasm']}),out=[],blank=vocab.length;
const say=async x=>{if(x.length<H*2)return;const [f,T]=feats(x),r=await net.run({audio_signal:new ort.Tensor('float32',f,[1,M,T]),length:new ort.Tensor('int64',BigInt64Array.from([BigInt(T)]),[1])}),z=r[net.outputNames[0]],[,L,V]=z.dims;let last=-1,s='';
for(let t=0;t<L;t++){let b=0;for(let v=1;v<V;v++)if(z.data[t*V+v]>z.data[t*V+b])b=v;if(b!==last&&b!==blank)s+=vocab[b]??'';last=b}s=s.replace(/\\u2581/g,' ').trim();if(s)out.push((times?'['+Math.floor(at/60)+':'+String(Math.floor(at%60)).padStart(2,'0')+'] ':'')+s)};
let rest=wav,at=0;while(rest.length>30*SR){let cut=0,low=Infinity;for(let i=15*SR;i<30*SR-1600;i+=1600){let e=0;for(let j=i;j<i+1600;j++)e+=rest[j]*rest[j];if(e<low){low=e;cut=i+800}}await say(rest.subarray(0,cut));rest=rest.subarray(cut);at+=cut/SR}await say(rest);return out.join(times?'\\n':' ')`
const hear = (parts: EarPart[], sound: Uint8Array, times: boolean) => page(`const got={};for(const [n,h] of ${J(parts.map(x => [x.name, x.hash]))}){const b=await db('readonly',s=>s.get(n));if(!b||await sum(b)!==h)return JSON.stringify({need:1});got[n]=b}
let au;try{au=await new OfflineAudioContext(1,1,16000).decodeAudioData(raw(${J(b64(sound))}).buffer)}catch{return JSON.stringify({error:'sound'})}
if(au.duration>${EAR_MINUTES * 60})return JSON.stringify({error:'long'});
const wav=new Float32Array(au.length);for(let c=0;c<au.numberOfChannels;c++){const d=au.getChannelData(c);for(let i=0;i<d.length;i++)wav[i]+=d[i]/au.numberOfChannels}
return JSON.stringify({text:await ${aside(HEAR)}({got,wav,times:${times}})})`)

export type Ear = ReturnType<typeof createEar>
/** One for the whole app: the parts are the same for every account on the device. */
export function createEar(p: Platform, parts: EarPart[] = EAR, pause = 2000) {
  const can = !!p.runPage && !!p.slice, run = async (s: string, seconds = 60) => {
    const r = await p.runPage!(SEALED, s, seconds, true); if (!r.startsWith('error: ')) return r
    throw new ApiError(500, /quota/i.test(r) ? 'المساحة الفاضية على الجهاز مش مكفية. فضّي حوالي 300 ميجا وجرّب تاني' : 'الجهاز معرفش يحفظ ملفات الصوت. اقفل التطبيق وافتحه وجرّب تاني')
  }
  let going: { done: number; total: number } | null = null, error = '', ready: boolean | null = null, stop = false, turn: Promise<unknown> = Promise.resolve()
  const names = async () => JSON.parse(await run(have)) as string[]
  async function check() { if (ready === null) ready = can && await names().then(l => parts.every(x => l.includes(x.name)), () => false); return ready }
  /** A short loss of connection, or a busy phone, does not end the download. */
  async function steady<T>(fn: () => Promise<T>): Promise<T> { for (let n = 1; ; n++) try { return await fn() } catch (e) { if (n === 5 || stop) throw e; await new Promise(r => setTimeout(r, pause * n)) } }
  async function fetchAll() {
    const kept = await names(), size = new Map(parts.map(x => [x.name, x.about])), sum = () => [...size.values()].reduce((a, b) => a + b, 0); let done = 0
    for (const x of parts) {
      if (kept.includes(x.name)) { done += x.about; continue }
      let total = Infinity, n = 0, whole: Uint8Array | null = null
      for (; n * PIECE < total; n++) {
        if (stop) return
        going = { done, total: sum() }
        // A piece that is here already was kept before the connection was lost. The first one is asked for again, since it tells the size.
        if (n && kept.includes(`${x.name}:${n}`)) { done += Math.min(PIECE, total - n * PIECE); continue }
        const r: { data: Uint8Array; total: number } = whole ? { data: whole, total } : await steady(() => p.slice!(x.url, n * PIECE, PIECE))
        if (n && r.total !== total) throw new ApiError(502, 'الملف اللي وصل مش هو الأصلي، فاترفض')
        // Some servers take no notice of the piece that was asked for and send the whole file every time.
        if (r.data.length > PIECE && r.data.length === r.total) { const all: Uint8Array = whole = r.data; r.data = all.subarray(n * PIECE, (n + 1) * PIECE) }
        if (!r.data.length || r.total > x.about * 1.2 + 1000) throw new ApiError(502, 'الملف اللي وصل مش هو الأصلي، فاترفض')
        total = r.total; size.set(x.name, total); await steady(() => run(put(`${x.name}:${n}`, r.data))); done += r.data.length
      }
      if (await run(seal(x, n), 180) !== 'ok') throw new ApiError(502, 'الملف اللي وصل مش هو الأصلي، فاترفض. جرب تاني من شبكة تانية')
    }
    ready = true
  }
  return {
    ready: check,
    async state() { return { can, ready: await check(), size: EAR_SIZE, going, error } },
    /** Goes on by itself; the screen asks for the state. */
    start() { if (!can) throw new ApiError(400, 'فهم الصوت من غير نت مش متاح على الجهاز ده'); if (going) return; error = ''; stop = false; going = { done: 0, total: EAR_SIZE }; void fetchAll().catch(e => { error = (e as Error).message || 'التحميل وقف' }).finally(() => { going = null }) },
    async clear() { stop = true; ready = false; going = null; error = ''; if (can) await run(page(`await db('readwrite',s=>s.clear());return 'ok'`)) },
    /** The words of a recording. One at a time, since each takes a few hundred megabytes for a moment. */
    hear(sound: Uint8Array, /** Each stretch on its own line, after its time. */ times = false): Promise<string> {
      const go = async () => {
        const r = JSON.parse(await run(hear(parts, sound, times), 900)) as { text?: string; need?: number; error?: string }
        if (r.need) { ready = false; throw new ApiError(409, 'ملفات فهم الصوت من غير نت محتاجة تتحمل تاني من شاشتها') }
        if (r.error) throw new ApiError(400, r.error === 'long' ? `التسجيل أطول من ${EAR_MINUTES} دقيقة` : 'الجهاز معرفش يقرا التسجيل ده')
        return r.text ?? ''
      }
      const r = turn.then(go, go); turn = r.catch(() => {}); return r
    },
  }
}
