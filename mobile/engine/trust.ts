/** How much a site can be leaned on, from its address alone. It orders and labels sources and never hides one. */
const on = (l: string) => new RegExp(`(^|\\.)(${l.trim().split(/\s+/).join('|').replace(/\./g, '\\.')})$`)
const OFFICIAL = /(^|\.)(gov|gob|gouv|mil|edu)(\.[a-z]{2})?$|\.(ac|sch)\.[a-z]{2}$|\.int$|(^|\.)(europa\.eu|un\.org|worldbank\.org|imf\.org|oecd\.org|iso\.org|w3\.org|ietf\.org)$/
const KNOWN = on(`reuters.com apnews.com afp.com bbc.com bbc.co.uk theguardian.com nytimes.com washingtonpost.com economist.com ft.com bloomberg.com wsj.com npr.org cnn.com aljazeera.net aljazeera.com skynewsarabia.com alarabiya.net france24.com dw.com asharq.com aawsat.com
  ahram.org.eg almasryalyoum.com shorouknews.com akhbarelyom.com enterprise.press nature.com science.org sciencedirect.com ieee.org acm.org springer.com nejm.org thelancet.com bmj.com mayoclinic.org clevelandclinic.org medlineplus.gov cochrane.org webmd.com britannica.com statista.com pewresearch.org
  developer.mozilla.org docs.python.org learn.microsoft.com developer.android.com developer.apple.com ai.google.dev developers.openai.com docs.github.com khanacademy.org ocw.mit.edu espn.com fifa.com cafonline.com olympics.com wikipedia.org techcrunch.com theverge.com arstechnica.com wired.com`)
const WEAK = on('quora.com reddit.com pinterest.com medium.com blogspot.com wordpress.com tumblr.com fandom.com answers.com wattpad.com scribd.com brainly.com facebook.com x.com twitter.com instagram.com tiktok.com telegram.me t.me')
const hostOf = (u: string) => (u.match(/^https?:\/\/([^/?#:]+)/i)?.[1] ?? u).toLowerCase().replace(/^www\./, '')
/** 3 official, 2 well known, 1 not known, 0 anyone may write there. */
export const trust = (url: string) => { const h = hostOf(url); return OFFICIAL.test(h) ? 3 : KNOWN.test(h) ? 2 : WEAK.test(h) ? 0 : 1 }
export const trustText = (url: string) => ['رأي أشخاص، مش مصدر مؤكد', '', 'مصدر معروف', 'جهة رسمية أو تعليمية'][trust(url)]
export const TRUST = 'المصادر: ابني الكلام على "جهة رسمية" و"مصدر معروف" الأول، وماتاخدش رقم أو معلومة مهمة من "رأي أشخاص" إلا لو مصدر أقوى بيأكدها. كل معلومة برابطها، واللي مصدره واحد أو ضعيف قول ده صراحة.'
