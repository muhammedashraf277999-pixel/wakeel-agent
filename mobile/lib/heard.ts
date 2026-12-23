import { flat } from '../engine/find'

const plain = (s: string) => flat(s).replace(/[\u064b-\u0652]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
const set = (s: string) => new Set(s.split(',').map(plain))
const YES = set('أيوه,ايوا,أيوة,اه,آه,نعم,موافق,أوافق,ماشي,تمام,أكيد,أيوه موافق,اه موافق,أيوه تمام,أيوه ابعت,أيوه نفذ,أيوه امسح,أيوه كمل,نفذ,yes,yeah,yes please,ok,okay,allow,go ahead'), NO = set('لأ,لا,لاء,لا لا,لأ شكرا,لا شكرا,مش موافق,لأ مش موافق,ارفض,مرفوض,بلاش,لأ بلاش,إلغاء,الغي,الغيها,لا متبعتش,متبعتش,ما تبعتش,no,nope,no thanks,refuse,cancel,do not')
const STOP = set('وقف,وقّف,قف,استوب,ستوب,بس,بس كده,بس كفاية,كفاية,وقف خلاص,خلاص وقف,وقف الشغل,وقف المهمة,اسكت,stop,stop it,enough'), END = set('اقفل,اقفل المكالمة,اقفل المحادثة,انهي المحادثة,مع السلامة,سلام,باي,خلصنا,خلاص شكرا,شكرا مع السلامة,bye,goodbye,end the call,hang up')
/** A word that steers the conversation. Only when it is all that was said: "وقف" inside a request is part of the request, and a yes never comes out of a longer sentence. */
export function heard(s: string): 'yes' | 'no' | 'stop' | 'end' | null {
  const p = plain(s); return NO.has(p) ? 'no' : YES.has(p) ? 'yes' : STOP.has(p) ? 'stop' : END.has(p) ? 'end' : null
}
