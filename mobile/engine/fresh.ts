import { parse } from 'node-html-parser'
import { localText } from './cron'

const DAY = 86_400_000
const MONTHS = [['jan', 'يناير', 'كانون الثاني'], ['feb', 'فبراير', 'شباط'], ['mar', 'مارس', 'آذار'], ['apr', 'أبريل', 'ابريل', 'إبريل', 'نيسان'], ['may', 'مايو', 'أيار'], ['jun', 'يونيو', 'يونيه', 'حزيران'], ['jul', 'يوليو', 'يوليه', 'تموز'], ['aug', 'أغسطس', 'اغسطس', 'آب'], ['sep', 'سبتمبر', 'أيلول'], ['oct', 'أكتوبر', 'اكتوبر', 'تشرين الأول'], ['nov', 'نوفمبر', 'تشرين الثاني'], ['dec', 'ديسمبر', 'كانون الأول']]
const names = MONTHS.map(l => `(${l[0]}[a-z]*|${l.slice(1).join('|')})`).join('|'), which = (m: RegExpMatchArray, from: number) => m.slice(from, from + 12).findIndex(Boolean)
const DMY = new RegExp(`(?<!\\d)(\\d{1,2})\\s+(?:${names})\\.?[,،]?\\s+(20\\d\\d|19\\d\\d)`, 'i'), MDY = new RegExp(`(?<![a-z])(?:${names})\\.?\\s+(\\d{1,2})[,،]?\\s+(20\\d\\d|19\\d\\d)`, 'i')
const AGO: [RegExp, number][] = [[/minute|hour|دقيق|دقائق|ساع/i, DAY / 24], [/day|يوم|أيام|ايام/i, DAY], [/week|أسبوع|اسبوع|أسابيع/i, 7 * DAY], [/month|شهر|أشهر|شهور/i, 30 * DAY], [/year|سنة|عام|سنوات|سنين/i, 365 * DAY]]
const digits = (s: string) => s.replace(/[\u200e\u200f]/g, '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
/** The date a piece of text gives, or 0. A date still to come is an event, not the day something was written. */
export function dateOf(text: string, now = Date.now()): number {
  const s = digits(text), day = (y: number, m: number, d: number) => { const t = new Date(y, m - 1, d, 12).getTime(); return m >= 1 && m <= 12 && d >= 1 && d <= 31 && t < now + 2 * DAY ? Math.min(t, now) : 0 }
  let m = s.match(/(?<!\d)((?:20|19)\d\d)[-/](\d{1,2})[-/](\d{1,2})(?!\d)/); if (m) return day(+m[1], +m[2], +m[3])
  if ((m = s.match(/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.]((?:20|19)\d\d)(?!\d)/))) return +m[2] > 12 ? day(+m[3], +m[1], +m[2]) : day(+m[3], +m[2], +m[1])
  if ((m = s.match(DMY))) return day(+m[14], which(m, 2) + 1, +m[1])
  if ((m = s.match(MDY))) return day(+m[14], which(m, 1) + 1, +m[13])
  if ((m = s.match(/(\d{1,3})\s+(minutes?|hours?|days?|weeks?|months?|years?)\s+ago|(?:قبل|منذ)\s+(\d{1,3})?\s*(\p{L}+)/iu))) { const unit = AGO.find(([r]) => r.test(m![2] ?? m![4])); return unit ? now - unit[1] * +(m[1] ?? m[3] ?? (/(ين|ان)$/.test(m[4]) && !/سنين/.test(m[4]) ? 2 : 1)) : 0 }
  return 0
}
/** When a search result was written: from its own snippet or address. A title about an old year is old whatever its page says. */
export function hitDate(h: { title: string; url: string; note: string; at?: number }, now = Date.now()) {
  const u = h.url.match(/\/(20\d\d)[/-](\d\d)(?:[/-](\d\d))?(?=[/-])/), at = h.at || dateOf(h.note.slice(0, 32), now) || (u ? dateOf(`${u[1]}-${u[2]}-${u[3] ?? '01'}`, now) : 0)
  const year = Math.max(0, ...(digits(h.title).match(/(?<!\d)20\d\d(?!\d)/g) ?? []).map(Number))
  return year && year < new Date(now).getFullYear() ? Math.min(at || Infinity, new Date(year, 11, 31).getTime()) : at
}
/** What a page says of itself: the day it was published and the day it was last changed. */
/** A day without an hour is that day here, not midnight in London, which is still the day before further west. */
export const dayOr = (v: string, now: number) => { const d = v.trim(); return /^\d{4}-\d\d-\d\d$/.test(d) ? Math.min(Date.parse(`${d}T12:00`), now) : Date.parse(d) }
export function pageDates(html: string, now = Date.now()) {
  const said = (r: RegExp) => { const t = dayOr(html.match(r)?.[1] ?? '', now); return t > 0 && t < now + 2 * DAY ? t : 0 }, doc = parse(html, { blockTextElements: { script: false, style: false } })
  const meta = (...l: string[]) => { for (const n of l) for (const k of ['property', 'name', 'itemprop']) { const e = doc.querySelector(`[${k}="${n}"]`), v = e?.getAttribute('content') ?? e?.getAttribute('datetime'), t = v ? dayOr(v, now) || dateOf(v, now) : 0; if (t && t < now + 2 * DAY) return t } return 0 }
  const made = said(/"datePublished"\s*:\s*"([^"]+)"/) || meta('article:published_time', 'datePublished', 'date', 'pubdate', 'publishdate', 'dc.date', 'DC.date.issued', 'citation_publication_date')
  const changed = said(/"dateModified"\s*:\s*"([^"]+)"/) || meta('article:modified_time', 'dateModified', 'og:updated_time', 'last-modified')
  const v = !made && !changed ? (doc.querySelector('article time[datetime]') ?? doc.querySelector('main time[datetime]'))?.getAttribute('datetime') ?? '' : '', shown = v ? dateOf(v, now) : 0
  return { made: made || shown, changed: changed > made + DAY ? changed : 0 }
}
const iso = (t: number) => localText(new Date(t)).slice(0, 10)
/** One form for every date shown to the model, so it can be found again in a text. */
export const stamp = (made: number, changed = 0) => made && changed ? `[تاريخ: اتنشر ${iso(made)}، اتحدّث ${iso(changed)}]` : made || changed ? `[تاريخ: ${iso(made || changed)}]` : ''
const STAMP = /\[تاريخ: ([^\]]*)\] ?/g
export const unstamped = (s: string) => s.replace(STAMP, '')
export const stampOf = (s: string) => s.match(/\[تاريخ: [^\]]*\]/)?.[0] ?? ''
/** The newest day a stamp gives. */
export const stamped = (s: string) => Math.max(0, ...[...s.matchAll(STAMP)].flatMap(m => m[1].match(/\d{4}-\d\d-\d\d/g) ?? []).map(d => dateOf(d)))

/** Words that ask about the past on purpose. Then age says nothing against a page. */
const PAST = /تاريخ (?!النهارده|اليوم)|تاريخي|زمان|قديم|(السنة|العام|الشهر|الاسبوع|الأسبوع) (اللي فات|الماضي)|(اللي فات(ت)?|الماضي(ة)?)(?!\p{L})|من سن[ةه]|من سنين|سن[ةه] كام|\b(history|historical|last (year|month)|previous|ago|since|founded)\b/iu
const years = (s: string) => (digits(s).match(/(?<!\d)(?:19|20)\d\d(?!\d)/g) ?? []).map(Number)
export const aboutPast = (said: string, now = new Date()) => PAST.test(said) || years(said).some(y => y < now.getFullYear())
/** A model knows the year it was trained in and writes it into its searches. A past year that the person did not ask for goes. */
export function freshQuery(query: string, said: string | undefined, now = new Date()) {
  if (said !== undefined && PAST.test(said)) return query
  const own = new Set(years(said ?? '')), out = digits(query).replace(/(?<!\d)20\d\d(?!\d)/g, y => (+y >= now.getFullYear() || own.has(+y) ? y : ' ')).replace(/\s+/g, ' ').trim()
  return out === digits(query).replace(/\s+/g, ' ').trim() || out.length < 3 ? query : out
}
export const isOld = (at: number | undefined, now = Date.now()) => !!at && at < now - 366 * DAY
/** Old results go after the rest. Those without a date keep their place: many good pages do not write one. */
export const newFirst = <T extends { at?: number }>(l: T[]) => [...l.filter(h => !isOld(h.at)), ...l.filter(h => isOld(h.at))]
/** How much the age of a page adds to its place, next to how well it fits (0 to 1). */
export const youth = (at: number | undefined, now = Date.now()) => { const d = at ? (now - at) / DAY : -1; return d < 0 ? 0 : d < 90 ? 0.3 : d < 366 ? 0.2 : d < 731 ? -0.25 : -0.45 }
/** What stands under every list of results: today, the newest date in it, and how to speak of what is old. */
export function freshNote(newest: number, past: boolean, now = Date.now()) {
  const today = `النهارده ${iso(now)}.`
  if (past) return `${today} الطلب عن فترة قديمة، فاكتب تاريخ كل معلومة.`
  return `${today} ${newest ? `أحدث تاريخ في النتايج دي ${iso(newest)}.` : 'مفيش تاريخ ظاهر في النتايج دي.'} اكتب من الأحدث، وجنب كل معلومة تاريخها، وماتقدمش معلومة قديمة على إنها الحالية.${!newest || isOld(newest, now) ? ` مالقيناش حاجة من آخر سنة: دوّر مرة كمان بصيغة تانية، ولو برضه مفيش قول لصاحبك صراحة إن ${newest ? `آخر حاجة اتلاقت بتاريخ ${iso(newest)}` : 'تاريخ المعلومات مش معروف'}.` : ''}`
}

/** For every prompt: what the model remembers stopped before today. */
export const FRESH = () => `معلوماتك من التدريب قديمة وواقفة قبل النهارده، والسنة دي ${new Date().getFullYear()}. أي حاجة بتتغير (أسعار، أخبار، نتايج، قوانين، إصدارات، مناصب، مواعيد، أحسن منتجات، إحصائيات) ممنوع تجاوبها من ذاكرتك: ابحث الأول، واعتمد على أحدث مصدر، واكتب تاريخ المعلومة جنبها. ماتكتبش سنة قديمة في كلمات البحث إلا لو صاحبك طلبها. لو مفيش جديد قول آخر تاريخ لقيته، ولو البحث فشل قول إنه فشل وماتقدمش كلامك على إنه حديث.`
/** Things that change without the question saying "now": pay, rules, specifications, who holds a post, what is best to buy, dates of events. */
const MOVES = /مرتبات|رواتب|الحد الأدنى|الحد الادنى|رسوم|تأشير|فيزا|(موعد|مواعيد) (ال)?(قط[اا]?ر|مترو|طيران|ماتش|امتحان|معرض|رمضان|العيد|عيد)|شروط|(قانون|قوانين) (?!(ال)?(نيوتن|أوم|اوم|فيزيا|حركة))|لائحة|تعداد|عدد سكان|(?<!\p{L})(ال)?(رئيس|وزير|محافظ)(?!\p{L})|مدير(ة)? شركة|صاحب شركة|مواصفات|مميزات (الإصدار|موبايل|عربية)|([أا]حسن|[أا]فضل) (موبايل|تليفون|لابتوب|عربي[ةه]|شاش[ةه]|سماع[ةه]|كاميرا|برنامج|تطبيق|موقع|شرك[ةه]|بنك|فندق|مطعم|كورس|جامع[ةه]|موديل|نموذج)|وظايف|وظائف|فرص عمل|تنسيق|نتيج[ةه] (الثانوي|الامتحان)|لسه (شغال|موجود|متاح|عايش)|(بيتباع|متاح|متوفر) (فين|في)|\b(salar(y|ies)|minimum wage|visa|fees?|law|regulations?|population|president|minister|ceo|specs?|specifications?|best (phone|laptop|car|app|tool|bank|hotel|model)|schedule|opening hours|still (alive|open|available|working)|version|jobs in)\b/iu
const NOW = /سعر|أسعار|اسعار|بكام|[أا]خبار|[أا]خر (خبر|[إا]صدار|تحديث|تطورات|المستجدات|الجديد|حاجة نزلت)|[أا]حدث|مستجدات|حالي[اًة]|(الجو|الطقس|طقس|حرار[ةه])(?!\p{L})|دولار|يورو|الريال|دهب|ذهب|بورص|بتكوين|ماتش|مبارا|الدوري|ترتيب ال|مين (كسب|فاز|رئيس|وزير|مدرب)|نزل(ت)? جديد|\b(prices?|latest|newest|news|current(ly)?|weather|exchange rate|stock|who won|this year|released?|up to date)\b/iu
const MADE = /اكتب|[إا]علان|بوست|ترجم|صي[غا]|صحح|رد على|احسب|فكرني|ذكرني|سجل|ضيف|احفظ|\b(write|translate|rewrite|remind|calculate|save)\b/i
/** A question whose answer changes with time. Not one that asks for a text, a sum or a reminder: those have their own check. */
export const timely = (s: string) => (NOW.test(s) || (MOVES.test(s) && s.length < 400)) && !MADE.test(s)
