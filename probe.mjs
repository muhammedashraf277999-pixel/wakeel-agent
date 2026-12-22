const BOT='Mozilla/5.0 (compatible; Wakeel/3.1)'
const get=async(u,h={})=>{try{const r=await fetch(u,{headers:{'user-agent':BOT,...h},signal:AbortSignal.timeout(20000)});return [r.status,await r.text()]}catch(e){return [0,e.message]}}
const qs=['سعر الدولار في مصر اليوم','best laptop 2026 review','ازاي اطبخ كشري','محمد صلاح','electron release notes latest','اعراض نقص فيتامين د']
for(const [n,p] of [['plain',''],['ar-EG','&cc=EG&setlang=ar'],['mkt','&mkt=ar-EG'],['en','&mkt=en-US']]) for(const q of qs){const [s,b]=await get(`https://www.bing.com/search?q=${encodeURIComponent(q)}&format=rss${p}`);console.log(n,'|',q,'|',s,(b.match(/<title>[^<]*<\/title><link>[^<]*/g)??[]).slice(2,6).map(x=>x.replace(/<\/?title>|<link>/g,' ').slice(0,110)).join(' || '))}
for(const q of qs){const [s,b]=await get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss`);console.log('news |',q,s,(b.match(/<title>[^<]*/g)??[]).slice(2,5).join('|').slice(0,250))
const [s2,b2]=await get(`https://${/[؀-ۿ]/.test(q)?'ar':'en'}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=3`);console.log('wiki |',q,s2,b2.slice(0,300))}
for(const u of ['https://api.duckduckgo.com/?q=cairo&format=json','https://search.marginalia.nu/search?query=electron','https://www.qwant.com/?q=test']){const [s,b]=await get(u);console.log(u,s,b.slice(0,150))}
