import { words } from './web'
import { passages } from './wide'

/** One question and its answer, oldest first in every list here. */
export type Turn = { asked: string; say: string }

/** Tells the model whose topic a short message belongs to. */
export const TOPIC = 'خليك في موضوع المحادثة دي: الرسالة القصيرة أو اللي مش قايلة موضوعها (زي "والسعر؟" أو "كمل" أو "طب والتاني") تخص آخر موضوع كان ماشي، فكمّل عليه بنفس الأسماء والأرقام والقرارات اللي اتقالت، ولو هتبحث اكتب اسم الموضوع نفسه في البحث. ماتفتحش مواضيع تانية من نفسك، وماتجيبش حاجة من مهمة أو محادثة تانية إلا لو هو طلبها. لو بدأ موضوع جديد بوضوح رد على الجديد بس، ولو رجع لموضوع قديم من المحادثة كمّله من مكان ما وقف.'

// A message that only makes sense after the one before it.
const NEXT = /^(طب|طيب|كمان|وكمان|برضه|وبرضه|بالنسبة|كم[ّ]?ل|وس[ّ]?ع|زود|و(?!الله|عليكم|شكر|انت|إنت|حشت|او)\p{L}{2,}|what about|how about|and |also |continue\b|go on\b)/iu
export const follows = (s: string) => s.trim().length < 120 && NEXT.test(s.trim())
/** What the conversation is about: the newest message that says its own topic. */
export const subject = (asked: string[]) => asked.findLast(s => !follows(s)) ?? asked.at(-1) ?? ''
/** Asks for something made earlier, so results of other tasks may be shown to the model. */
export const REFERS = /اللي (فات|بعت|عمل|قلت|طلع)|قبل كده|آخر (نتيجة|مهمة|ملف|تقرير|رسالة)|النتيجة دي|\b(last|previous|earlier)\b/i

const line = (s: string, n: number) => { const o = s.replace(/<\/?tool_output>/gi, '').replace(/\s+/g, ' ').trim(); return o.length > n ? `${o.slice(0, n)} …` : o }
/** The turns too old to be sent whole, short: what the person said, what was answered, and more of those that speak of `about`. The first one always stays. */
export function gist(turns: Turn[], about: string, most: number) {
  const want = [...new Set(words(about))], rows = turns.map((z, i) => { const has = new Set(words(`${z.asked} ${z.say}`)); return { z, i, n: want.filter(w => has.has(w)).length } })
  const order = [...rows].sort((a, b) => b.n - a.n || +(b.i === 0) - +(a.i === 0) || b.i - a.i), first = order.findIndex(r => r.i === 0); if (first > 0) order.unshift(...order.splice(first, 1))
  const close = new Set(order.filter(r => r.n).slice(0, 3)); let room = most
  return order.flatMap(r => {
    const s = `- صاحبك: ${line(r.z.asked, 300)}\n  ردك: ${close.has(r) ? line(passages(r.z.say, want, 1200), 1200) : line(r.z.say, 160)}`
    return room < s.length ? [] : (room -= s.length, [{ i: r.i, s }])
  }).sort((a, b) => a.i - b.i).map(r => r.s).join('\n')
}

const REPLY = '\n\n[رد على الرسالة دي]\n'
/** A Telegram reply carries the message it answers. It is kept apart, as data. */
export const replyTo = (text: string, quote?: string) => (quote?.trim() ? `${text}${REPLY}${quote.trim().slice(0, 3000)}` : text)
export const reply = (prompt: string) => { const at = prompt.indexOf(REPLY); return at < 0 ? { text: prompt, quote: '' } : { text: prompt.slice(0, at), quote: prompt.slice(at + REPLY.length) } }

/** "You are slow", said to the assistant and not about a phone or a site. */
export const isSlowTalk = (s: string) => s.length < 120 && /بطي[ءئ]|بتت[أا]خر|بت[أا]خد وقت|[اإ]ت[أا]خرت|\bslow\b/iu.test(s) && /(?<!\p{L})(?:رد(?:ك|ودك)|[اأإ]نت|وكيل\p{L}*|بترد|بتنفذ|عليا|معايا|you|your)(?!\p{L})/iu.test(s) && !/موبايل|تليفون|جهاز|كمبيوتر|لاب|موقع|شبك|(?<!\p{L})(?:ال)?(?:نت|واي ?فاي|سيارة|عربي[ةه])(?!\p{L})|[إا]نترنت|ليه مديري|phone|laptop|internet|site/iu.test(s)
export const SPED = 'معاك حق، وآسف. خليت نفسي من دلوقتي على وضع "أسرع": الطلبات البسيطة تتنفذ على طول من غير مراجعة طويلة.\n\nلو عايز ترجع للوضع التلقائي هتلاقيه في الإعدادات. ولو طلب معين اتأخر، قولي عليه.'
export const ABOUT_ME = 'لو صاحبك بيشتكي منك أو بيقيّمك (مش فاهم، ردك طويل، غلطت)، ده كلام عنك إنت: اعترف في سطر وصلّح اللي قبله على طول، من غير بحث ولا مقال عن الذكاء الاصطناعي.'
