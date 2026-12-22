const BOT='Mozilla/5.0 (compatible; Wakeel/2.0)', CH='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const q=encodeURIComponent('سعر الدولار في مصر اليوم')
const get=async(n,u,h={},o={})=>{const t=Date.now();try{const r=await fetch(u,{...o,headers:h,signal:AbortSignal.timeout(20000)});const b=await r.text();console.log(`## ${n}: ${r.status} ${b.length}b ${Date.now()-t}ms ${r.url.slice(0,120)} ct=${r.headers.get('content-type')}`);return b}catch(e){console.log(`## ${n}: ERR ${e.message} ${e.cause?.code??''}`);return ''}}
const c=(b,re)=>(b.match(re)??[]).length
const jobs=[]
for(const [ua,h] of [['bot',{'user-agent':BOT}],['chrome',{'user-agent':CH,'accept-language':'ar,en;q=0.8',accept:'text/html,application/xhtml+xml'}]]){
 let b=await get('ddg html '+ua,`https://html.duckduckgo.com/html/?q=${q}`,h);console.log('  results',c(b,/result__a/g),'anomaly',/anomaly/i.test(b))
 b=await get('ddg html POST '+ua,`https://html.duckduckgo.com/html/`,{...h,'content-type':'application/x-www-form-urlencoded'},{method:'POST',body:`q=${q}&b=`});console.log('  results',c(b,/result__a/g),'anomaly',/anomaly/i.test(b))
 b=await get('ddg lite '+ua,`https://lite.duckduckgo.com/lite/?q=${q}`,h);console.log('  results',c(b,/result-link/g),'anomaly',/anomaly/i.test(b))
 b=await get('bing '+ua,`https://www.bing.com/search?q=${q}&setlang=ar`,h);console.log('  results',c(b,/class="b_algo/g));console.log('  ',(b.match(/<h2[^>]*><a[^>]*href="[^"]*"/g)??[]).slice(0,4).join('\n   ').slice(0,700))
 b=await get('bing rss '+ua,`https://www.bing.com/search?q=${q}&format=rss`,h);console.log('  items',c(b,/<item>/g),(b.match(/<title>[^<]*<\/title><link>[^<]*/g)??[]).slice(0,5).join(' | ').slice(0,700))
 b=await get('mojeek '+ua,`https://www.mojeek.com/search?q=${q}`,h);console.log('  results',c(b,/class="ob"/g))
 b=await get('brave '+ua,`https://search.brave.com/search?q=${q}`,h);console.log('  results',c(b,/data-type="web"/g))
 b=await get('startpage '+ua,`https://www.startpage.com/do/search?q=${q}`,h);console.log('  results',c(b,/result-title/g))
 b=await get('gnews '+ua,`https://news.google.com/rss/search?q=${q}&hl=ar&gl=EG&ceid=EG:ar`,h);console.log('  items',c(b,/<item>/g),(b.match(/<title>[^<]*/g)??[]).slice(1,4).join(' | '),(b.match(/<link>[^<]*/g)??[])[1]?.slice(0,150))
 b=await get('bing news '+ua,`https://www.bing.com/news/search?q=${q}&format=rss`,h);console.log('  items',c(b,/<item>/g),(b.match(/<link>[^<]*/g)??[]).slice(1,3).join(' ').slice(0,400))
 b=await get('wikipedia '+ua,`https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent('القاهرة')}&format=json`,h);console.log('  hits',c(b,/"title"/g))
 b=await get('article youm7 '+ua,`https://www.youm7.com/`,h); b=await get('article aljazeera '+ua,`https://www.aljazeera.net/`,h); b=await get('article bbc '+ua,`https://www.bbc.com/arabic`,h); b=await get('masrawy '+ua,'https://www.masrawy.com/',h)
}
console.log('==== jina'); let j=await get('jina reader','https://r.jina.ai/https://www.bbc.com/arabic',{});console.log(j.slice(0,200))
console.log('==== youtube'); const id='dQw4w9WgXcQ'
let w=await get('watch',`https://www.youtube.com/watch?v=${id}`,{'user-agent':CH,'accept-language':'en'}); console.log(' captionTracks',/captionTracks/.test(w),'consent',/consent\.youtube/.test(w)); const key=w.match(/"INNERTUBE_API_KEY":"([^"]+)/)?.[1]; console.log(' key',!!key)
await get('oembed',`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`)
for(const [n,v,ua] of [['ANDROID','20.10.38','com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip'],['IOS','20.10.4','com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'],['WEB','2.20250925.01.00',CH]]){
 const b=await get('player '+n,`https://www.youtube.com/youtubei/v1/player?prettyPrint=false${key?'&key='+key:''}`,{'content-type':'application/json','user-agent':ua},{method:'POST',body:JSON.stringify({context:{client:{clientName:n,clientVersion:v}},videoId:id})})
 try{const p=JSON.parse(b);console.log('  play',p.playabilityStatus?.status,p.playabilityStatus?.reason,'title',p.videoDetails?.title,'len',p.videoDetails?.lengthSeconds);const t=p.captions?.playerCaptionsTracklistRenderer?.captionTracks??[];console.log('  tracks',t.map(x=>x.languageCode+(x.kind??'')).join(','));if(t[0]){const s=await get('  caption',t[0].baseUrl.replace(/&fmt=\w+/,'')+'&fmt=json3',{'user-agent':ua});console.log('   ',s.slice(0,250))}
 console.log('  formats with url',(p.streamingData?.adaptiveFormats??[]).filter(f=>f.url).length)}catch(e){console.log('  bad',b.slice(0,200))}}
