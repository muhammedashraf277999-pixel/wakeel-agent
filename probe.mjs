const UAS={desk:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Wakeel/3.1.0 Chrome/140.0.0.0 Safari/537.36',phone:'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Wakeel/3.1.0 Chrome/140.0.0.0 Mobile Safari/537.36'}
const qs=['سعر الدولار في مصر اليوم','best laptop 2026 review','ازاي اطبخ كشري','محمد صلاح','electron release notes latest','اعراض نقص فيتامين د']
for(const [n,ua] of Object.entries(UAS)){for(const q of qs){
 const get=async u=>{try{const r=await fetch(u,{headers:{'user-agent':ua,'accept-language':'ar,en;q=0.8',accept:'text/html'},signal:AbortSignal.timeout(20000)});return [r.status,await r.text()]}catch(e){return [0,e.message]}}
 let [s,b]=await get(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`);console.log('ddg',n,q,s,(b.match(/result__a/g)??[]).length,(b.match(/uddg=[^&"]*/g)??[]).slice(0,3).map(x=>decodeURIComponent(decodeURIComponent(x)).slice(5,90)).join(' | '))
 ;[s,b]=await get(`https://www.bing.com/search?q=${encodeURIComponent(q)}`);console.log('bing',n,q,s,(b.match(/class="b_algo/g)??[]).length,[...b.matchAll(/<h2[^>]*><a[^>]*?(?:&amp;|\?)u=a1([\w-]+)/g)].slice(0,4).map(x=>Buffer.from(x[1],'base64url').toString().slice(0,90)).join(' | '))
 await new Promise(r=>setTimeout(r,1500))}}
