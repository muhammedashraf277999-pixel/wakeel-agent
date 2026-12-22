// Code the agent wrote runs in a worker of a page that may load nothing. A worker has no page, no storage and can always be stopped.
export const SEALED = `<!doctype html><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; script-src 'unsafe-eval' blob:; worker-src blob:">`
const worker = (code: string) => `const out=[];let size=0;const show=v=>{if(typeof v==='string')return v;if(v instanceof Error)return v.name+': '+v.message;try{return JSON.stringify(v,null,1)??String(v)}catch{return String(v)}};
const log=(...a)=>{if(size<20000){const s=a.map(show).join(' ');size+=s.length;out.push(s)}};for(const k of ['log','info','warn','error','debug'])console[k]=log;console.table=log;const send=postMessage.bind(self);
(async()=>{try{const r=await new (async()=>{}).constructor(${JSON.stringify(code)})();if(r!==undefined)log(r)}catch(e){log(e)}send(out.join('\\n').slice(0,20000)||'(no output)')})()`
/** An expression that gives a promise of the printed text. */
export const sealedRun = (code: string, ms = 8000) => `new Promise(ok=>{const w=new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker(code))}])));const t=setTimeout(()=>{w.terminate();ok('stopped: took more than ${ms / 1000} seconds')},${ms});w.onmessage=e=>{clearTimeout(t);w.terminate();ok(String(e.data))};w.onerror=e=>{clearTimeout(t);ok('error: '+e.message)}})`
