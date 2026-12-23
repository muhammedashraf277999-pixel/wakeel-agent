import { calculate } from './calc'
import { mend } from './find'
import { flat } from './study'

// Plain requests understood by fixed rules, so they work with no model, no key and no internet.
type Args = Record<string, unknown>
export type Order = { tool: string; args: Args } | /** What to answer when a needed part is missing. */ { say: string }
/** The tools that need neither a model nor the internet. Only these run straight from the screens. */
export const FREE = ['calculate', 'add_event', 'list_events', 'add_expense', 'expense_report', 'make_document', 'write_file', 'remember', 'search_files', 'read_file', 'analyze_table', 'plan_day', 'pdf_tools', 'make_design', 'make_chart'] as const

const DAYS: [RegExp, number][] = [[/(?:ال)?(?:احد|حد)/, 0], [/(?:ال)?(?:اثنين|اتنين)/, 1], [/(?:ال)?(?:ثلاثاء|تلات)/, 2], [/(?:ال)?(?:اربعاء|اربع)/, 3], [/(?:ال)?خميس/, 4], [/(?:ال)?جمعه/, 5], [/(?:ال)?سبت/, 6]]
const ENGLISH = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر']
const HOURS: Record<string, number> = { واحده: 1, اتنين: 2, تلاته: 3, ثلاثه: 3, اربعه: 4, خمسه: 5, سته: 6, سبعه: 7, تمانيه: 8, ثمانيه: 8, تسعه: 9, عشره: 10, حداشر: 11, اتناشر: 12 }
const PERIOD = '(?:الصبح|صباحا|بدري|الفجر|الضهر|الظهر|العصر|المغرب|العشا|بالليل|مساء|am|pm|a\\.m\\.|p\\.m\\.)', EDGE = '(?=$|[\\s،,.؛;:!؟?])'
const AT: Record<string, number> = { الصبح: 9, صباحا: 9, بدري: 7, الفجر: 5, الضهر: 12, الظهر: 12, العصر: 16, المغرب: 18, العشا: 20, بالليل: 21, مساء: 19 }
const pad = (n: number) => String(n).padStart(2, '0'), iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, stamp = (d: Date) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
/** Western digits, no vowel marks. Every later step keeps the length, so a place found in the plain copy is the same place in the text. */
const clean = (s: string) => s.replace(/[\u064b-\u0652\u0640\u200e\u200f]/g, '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s+/g, ' ').trim()

/** Takes what it finds out of the text, so what stays is the subject itself. */
class Reader {
  f: string
  constructor(public s: string) { this.f = flat(s) }
  take(r: RegExp | string) { const m = this.f.match(r); if (!m) return null; const cut = (z: string) => `${z.slice(0, m.index)} ${' '.repeat(Math.max(0, m[0].length - 1))}${z.slice(m.index! + m[0].length)}`; this.s = cut(this.s); this.f = cut(this.f); return m }
  rest() { return this.s.replace(/\s+/g, ' ').replace(/^[\s،,.:؛-]+|[\s،,:؛-]+$/g, '').trim() }
}
const MARK = '\u0001'
/** When something should happen, or null when the text does not say. */
function whenOf(r: Reader, now: Date): { at: Date; repeat: string } | null {
  const word = (s: string) => new RegExp(`(?:^|\\s)(?:${s})${EDGE}`), d = new Date(now); d.setSeconds(0, 0)
  const span = r.take(word('(?:بعد|كمان|in)\\s+(?:(نص|ربع|تلت|half an|an?)\\s*(ساعه|hour)?|(\\d+)?\\s*(دقيقه|دقايق|دقيقتين|ساعه|ساعات|ساعتين|يومين|ايام|يوم|اسبوعين|اسابيع|اسبوع|minutes?|hours?|days?|weeks?))(\\s+و(نص|ربع))?'))
  if (span) {
    const part: Record<string, number> = { نص: 30, 'half an': 30, ربع: 15, تلت: 20, a: 60, an: 60 }, u = span[4] ?? '', n = Number(span[3] ?? 1), two = u.endsWith('ين') ? 2 : n
    const minutes = span[1] ? part[span[1]] : /دق|min/.test(u) ? two : /ساع|hour/.test(u) ? two * 60 + (span[6] === 'نص' ? 30 : span[6] === 'ربع' ? 15 : 0) : 0
    if (minutes) { d.setTime(+d + minutes * 60_000); if (d.getFullYear() < 2200) return { at: d, repeat: 'none' } }
    else { d.setDate(d.getDate() + two * (/اسب|week/.test(u) ? 7 : 1)); const c = clockOf(r, word); d.setHours(c?.[0] ?? 9, c?.[1] ?? 0); return { at: d, repeat: 'none' } }
  }
  let repeat = 'none', day: 'none' | 'set' = 'none', weekday = -1
  const every = r.take(word(`كل\\s+(?:يوم\\s+)?(?:${DAYS.map(z => z[0].source).join('|')})|every\\s+(?:${ENGLISH.join('|')})`))
  if (every) { repeat = 'weekly'; weekday = Math.max(DAYS.findIndex(z => new RegExp(`\\s${z[0].source}$`).test(every[0])), ENGLISH.findIndex(e => every[0].includes(e))); r.f = r.f.slice(0, every.index) + MARK + r.f.slice(every.index! + 1) }
  else for (const [rule, name] of [['كل يوم|يوميا|every day|daily', 'daily'], ['كل اسبوع|اسبوعيا|every week|weekly', 'weekly'], ['كل شهر|شهريا|every month|monthly', 'monthly']]) { const m = r.take(word(rule)); if (m) { repeat = name; r.f = r.f.slice(0, m.index) + MARK + r.f.slice(m.index! + 1); break } }
  const mark = (m: RegExpMatchArray) => { day = 'set'; r.f = r.f.slice(0, m.index) + MARK + r.f.slice(m.index! + 1) }
  let m: RegExpMatchArray | null
  if (weekday < 0) {
    if ((m = r.take(word('بعد (?:بكره|بكرا)|day after tomorrow')))) { mark(m); d.setDate(d.getDate() + 2) }
    else if ((m = r.take(word('بكره|بكرا|غدا|tomorrow')))) { mark(m); d.setDate(d.getDate() + 1) }
    else if ((m = r.take(word('النهارده|انهارده|اليوم|today|tonight')))) { mark(m); if (m[0].includes('tonight')) r.f = `${r.f} pm` }
    else if ((m = r.take(word('(?:يوم\\s+)?(\\d{4})-(\\d{1,2})-(\\d{1,2})')))) { mark(m); d.setFullYear(+m[1], +m[2] - 1, +m[3]) }
    else if ((m = r.take(word('(?:يوم\\s+)?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}))?'))) || (m = r.take(word(`(?:يوم\\s+)?(\\d{1,2})\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?`)))) {
      const month = /^\d/.test(m[2]) ? +m[2] - 1 : MONTHS.indexOf(m[2]); if (month > 11 || +m[1] > 31) return null
      mark(m); d.setFullYear(m[3] ? +m[3] : now.getFullYear(), month, +m[1]); if (d.getMonth() !== month) return null
      if (!m[3] && iso(d) < iso(now)) d.setFullYear(d.getFullYear() + 1)
    } else if ((m = r.take(word(`(?:يوم\\s+(?:${DAYS.map(z => z[0].source).join('|')})|(?:${DAYS.map(z => z[0].source.replace('(?:ال)?', 'ال')).join('|')})|(?:on\\s+|next\\s+)?(?:${ENGLISH.join('|')}))(?:\\s+(?:الجاي|الجايه|القادم))?`)))) {
      const hit = m[0].trim().replace(/ (الجاي|الجايه|القادم)$/, '').split(' ').at(-1)!; mark(m); weekday = Math.max(DAYS.findIndex(z => new RegExp(`^${z[0].source}$`).test(hit)), ENGLISH.indexOf(hit))
    }
  }
  const c = clockOf(r, word); if (day === 'none' && repeat === 'none' && !c) return null
  if (weekday >= 0) d.setDate(d.getDate() + (weekday - d.getDay() + 7) % 7)
  d.setHours(c?.[0] ?? 9, c?.[1] ?? 0)
  // Without "morning" or "evening", today means the next time the clock shows that hour, and the small hours of another day mean its afternoon.
  if (c && c[2]) { if (iso(d) === iso(now) && +d <= +now && c[0] < 12) d.setHours(d.getHours() + 12); else if (iso(d) !== iso(now) && c[0] >= 1 && c[0] <= 6) d.setHours(d.getHours() + 12) }
  if (+d <= +now) { if (weekday >= 0) d.setDate(d.getDate() + 7); else if (day === 'none' && repeat === 'none') { d.setDate(d.getDate() + 1); if (c && c[2] && d.getHours() > 18) d.setHours(d.getHours() - 12) } }
  return { at: d, repeat }
}
/** [hour, minute, whether morning or evening was left unsaid] */
function clockOf(r: Reader, word: (s: string) => RegExp): [number, number, boolean] | null {
  const frac = '(?:\\s+(و\\s?نص|و\\s?ربع|و\\s?تلت|الا ربع|الا تلت))?', said = `(?:\\s*(${PERIOD}))?`
  const m = r.take(word(`(?:الساعه|ساعه|at)\\s+(\\d{1,2})(?:[:.](\\d{2}))?${frac}${said}`)) ?? r.take(word(`(?:الساعه|at)\\s+(${Object.keys(HOURS).join('|')})()${frac}${said}`)) ?? r.take(word(`(\\d{1,2}):(\\d{2})()${said}`)) ?? r.take(word(`(\\d{1,2})()${frac}\\s*(${PERIOD})`))
    ?? r.take(new RegExp(`(?:^|${MARK})\\s*(\\d{1,2})()${frac}()(?!\\s*(?:كيلو|جنيه|دقيق|ساع|يوم|مره|مرات|حب|علب|[%/:.\\d]))${EDGE}`))
  if (!m) { const p = r.take(word(PERIOD)); return p && AT[p[0].trim()] !== undefined ? [AT[p[0].trim()], 0, false] : p ? [p[0].includes('p') ? 20 : 9, 0, false] : null }
  let h = HOURS[m[1]] ?? +m[1], min = +(m[2] || 0); const f = m[3] ?? '', p = m[4] ?? ''; if (h > 24 || min > 59) return null
  if (f.includes('الا')) { h = (h || 24) - 1; min = f.includes('ربع') ? 45 : 40 } else if (f) min = f.includes('نص') ? 30 : f.includes('ربع') ? 15 : 20
  if (/بالليل/.test(p)) h = h === 12 ? 24 : h < 5 ? h + 24 : h < 12 ? h + 12 : h
  else if (/الضهر|الظهر/.test(p)) { if (h < 10) h += 12 } else if (/العصر|المغرب|العشا|مساء|^p/.test(p)) { if (h < 12) h += 12 } else if (p && h === 12) h = 0
  return [h, min, !p && h >= 1 && h <= 12 && !/^0/.test(m[1])]
}
const KINDS: [RegExp, string][] = [[/اكل|غدا|عشا|فطار|مطعم|سوبر|خضار|لحم|فراخ|قهوه|food|lunch|dinner|coffee|groceries/, 'أكل'], [/مواصلات|تاكسي|اوبر|بنزين|مترو|اتوبيس|taxi|uber|fuel|transport/, 'مواصلات'], [/فاتوره|كهربا|مايه|غاز|نت|رصيد|موبايل|ايجار|bill|rent|internet/, 'فواتير'], [/دوا|دكتور|صيدلي|كشف|تحليل|medicine|doctor|pharmacy/, 'صحة'], [/هدوم|لبس|جزمه|clothes|shoes/, 'هدوم'], [/كورس|كتاب|كتب|درس|مدرسه|جامعه|book|course|school/, 'تعليم']]
const COINS: [RegExp, string][] = [[/دولار|usd|\$/, 'USD'], [/ريال|sar/, 'SAR'], [/درهم|aed/, 'AED'], [/يورو|eur/, 'EUR'], [/دينار|kwd/, 'KWD']]
function sumOf(s: string) {
  let e = flat(s).replace(/^(احسب|احسبلي|احسب لي|كام|calculate|what is|how much is)\s+/, '').replace(/(يساوي|يبقي|بكام|كام|=|؟|\?)\s*/g, ' ').trim()
  const P = '(\\d[\\d,.]*)\\s*%', N = '(\\d[\\d,.]*)', num = (z: string) => z.replace(/,/g, '')
  e = e.replace(new RegExp(`^${P}\\s*(?:من|of)\\s*${N}$`), (_, a, b) => `${num(b)}*${num(a)}/100`).replace(new RegExp(`^(?:خصم|discount)\\s*${P}\\s*(?:علي|من|on|off)\\s*${N}$`), (_, a, b) => `${num(b)}*(1-${num(a)}/100)`).replace(new RegExp(`^${N}\\s*([+-])\\s*${P}$`), (_, a, o, b) => `${num(a)}*(1${o}${num(b)}/100)`)
  e = e.replace(/\s(?:في|ضرب|times)\s|[×x]/g, '*').replace(/\s(?:علي|قسمه|تقسيم|divided by|over)\s|÷/g, '/').replace(/\s(?:زائد|زايد|جمع|plus)\s/g, '+').replace(/\s(?:ناقص|طرح|minus)\s/g, '-')
  if (e.includes('%') || !/^[\d\s.,+\-*/^()]+$/.test(e) || !/\d\s*[+\-*/^]\s*[(\d-]/.test(e) || /^(\d{1,4}[-/]\d{1,2}([-/]\d{1,4})?|0\d.*)$/.test(s)) return null
  try { calculate(e); return e.replace(/\s+/g, '') } catch { return null }
}
const HELP = 'اكتبها في سطر واحد كده: "فكرني بكرة 9 الصبح أكلم أحمد".'

/** One plain request, or null when it needs a model. It is careful: anything unclear is left alone. */
export function understand(text: string, now = new Date()): Order | null {
  const s = clean(text), f = flat(s); let m: RegExpMatchArray | null
  // The app's own buttons write these, so they work offline too.
  if ((m = f.match(/^رتب لي يوم (\d{4}-\d\d-\d\d) .*?عايز اعمل: ?/)) || (m = f.match(/^plan (\d{4}-\d\d-\d\d) for me .*?i want to: ?/))) return { tool: 'plan_day', args: { date: m[1], todo: s.slice(m[0].length) } }
  if ((m = f.match(/^(?:دور|ابحث|فتش|search)(?: لي)? (?:في )?(?:ملفاتي|الملفات|ملفاتك|my files)(?: وجاوبني، وقول اسم الملف ورقم الصفحه:| and answer, with the file name and page:| عن| علي| for)? ?/)) && s.length > m[0].length + 1) return { tool: 'search_files', args: { query: s.slice(m[0].length).slice(0, 300) } }
  if ((m = f.match(/^(?:دور|ابحث|search)(?: لي)? (?:في )?(?:المكتبه|مكتبتي|my library)(?: عن| علي| for)? ?/)) && s.length > m[0].length + 1) return { tool: 'library', args: { find: s.slice(m[0].length).slice(0, 200) } }
  if ((m = s.match(/^(?:حلل الجدول|Analyze the table) (.+?\.(?:csv|xlsx))(?:$|:)/i))) return { tool: 'analyze_table', args: { file: m[1] } }
  if (s.length > 300 || /\n/.test(text.trim())) return null
  const sum = sumOf(s); if (sum) return { tool: 'calculate', args: { expression: sum } }
  const r = new Reader(s); r.take(/^(?:لو سمحت|من فضلك|ممكن|please|عايزك|يا ريت)\s+/); r.s = r.s.trimStart(); r.f = r.f.trimStart()

  if ((m = r.take(/^(?:فكرني|ذكرني|نبهني|فكريني|تفكرني|remind me)(?=\s)/)) || (m = r.take(/^(?:(?:سجل|ضيف|اضف|حط|احجز)(?: لي| عندي)? (?:موعد|ميعاد)|عندي (?:موعد|ميعاد)|add (?:an )?(?:event|appointment))(?=\s)/))) {
    r.s = r.s.trimStart(); r.f = r.f.trimStart()
    const early = r.take(/(?:^|\s)(?:و?قبلها|و?قبله|و?قبل الموعد|و?قبل الميعاد) ب?\s?(?:(نص ساعه|ربع ساعه|ساعتين|ساعه|يوم)|(\d+) ?(?:دقيقه|دقايق))(?=$|\s)/), w = whenOf(r, now)
    const title = r.rest().replace(/^(?:ب|بان|باني|ان|اني|أن|أني|إن|إني|علشان|عشان|to|that|about|انه)\s+/i, '').replace(/^بـ?\s+/, '').trim()
    if (!w) return { say: `أفكرك إمتى؟ ${HELP}` }
    if (!title) return { say: `أفكرك بإيه؟ ${HELP}` }
    return { tool: 'add_event', args: { title: title.slice(0, 200), at: stamp(w.at), before: early ? { 'نص ساعه': 30, 'ربع ساعه': 15, ساعه: 60, ساعتين: 120, يوم: 1440 }[early[1]] ?? +early[2] : /فكر|ذكر|نبه|remind/.test(m[0]) ? 0 : 30, repeat: w.repeat } }
  }
  if ((m = f.match(/^(?:ايه |ايه هي |هي )?(?:مواعيدي|مواعيد|عندي ايه|جدولي|my events|my appointments|what do i have)(?: (النهارده|انهارده|اليوم|بكره|بكرا|بعد بكره|today|tomorrow))?\s*[؟?]?$/))) {
    if (!m[1]) return { tool: 'list_events', args: {} }
    const d = new Date(now); d.setDate(d.getDate() + (/^بعد/.test(m[1]) ? 2 : /بكر|tom/.test(m[1]) ? 1 : 0)); return { tool: 'plan_day', args: { date: iso(d) } }
  }
  if (/^(?:مصاريفي|تقرير المصاريف|صرفت كام|انا صرفت كام|my spending|how much did i spend)(?: في)?(?: ?(?:الشهر ده|الشهر دا|الشهر اللي فات|this month|last month))?\s*[؟?]?$/.test(f)) { const d = new Date(now.getFullYear(), now.getMonth() - (/فات|last/.test(f) ? 1 : 0), 1); return { tool: 'expense_report', args: { month: iso(d).slice(0, 7) } } }
  if ((m = f.match(/^(?:انا )?(?:صرفت|دفعت|سجل (?:لي )?(?:مصروف|اني صرفت|اني دفعت)|i spent|spent|paid|i paid)\s+(.+)$/)) || (m = f.match(/^(?:انا )?(?:اشتريت|جبت|bought|i bought)\s+(.+)$/))) {
    const b = new Reader(s.slice(s.length - m[1].length)), day = b.take(/(?:^|\s)(?:امبارح|yesterday)(?=$|\s)/), a = b.take(/(?:^|\s)(?:ب|for )?\s?(\d[\d,]*(?:\.\d+)?)\s*(الاف|الف|k)?\s*(جنيهات|جنيه|ج|egp|دولار|usd|\$|ريال|sar|درهم|aed|يورو|eur|دينار|kwd)?(?=$|[\s.،,])/)
    if (!a || /\d/.test(b.f.replace(/\d+ ?(?:كيلو|لتر|علب|قطع)\S*/g, ''))) return null // two amounts need a reader
    const note = b.rest().replace(/^(?:علي|على|في|ل|لل|on|for)\s+/, '').trim(), kind = KINDS.find(k => k[0].test(flat(note)))?.[1] ?? (note.split(' ')[0] || 'متنوع'), d = new Date(now); if (day) d.setDate(d.getDate() - 1)
    return { tool: 'add_expense', args: { amount: Number(a[1].replace(/,/g, '')) * (a[2] ? 1000 : 1), currency: COINS.find(c => a[3] && c[0].test(a[3]))?.[1] ?? 'EGP', category: kind.slice(0, 40), note: note.slice(0, 300), ...(day ? { date: iso(d) } : {}) } }
  }
  if ((m = f.match(/^(?:افتكر|احفظ في ذاكرتك|remember)(?: ان| اني| that)? (?=\S)/)) && !/^افتكر (?:لي|كام|ايه|امتي)/.test(f)) return { tool: 'remember', args: { fact: s.slice(f.startsWith('افتكر اني') ? 'افتكر '.length : m[0].length) } }
  if ((m = f.match(/^(?:اكتب |سجل |احفظ |ضيف )?(?:لي )?(?:ملاحظه|ملحوظه|نوت|note)\s*[:،-]?\s+/)) && s.length > m[0].length) { const body = s.slice(m[0].length); return { tool: 'write_file', args: { name: `ملاحظة ${body.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 40).trim()} ${iso(now)} ${pad(now.getHours())}-${pad(now.getMinutes())}.txt`, content: body } } }
  return null
}

/** The order as typed, and if that says nothing, with its misspelled words read as the ones they are closest to. */
export const orderOf = (text: string, now?: Date) => understand(text, now) ?? understand(mend(text), now)

/** "study two hours, gym, call Ali" into a day around what is booked. The order they wrote is kept. */
export function layDay(todo: string, busy: { at: number; end: number }[], from: number, now = Date.now()) {
  const MIN = 60_000, jobs = todo.split(/[،,;؛\n]| ثم | وبعدين /).map(z => clean(z)).filter(Boolean).slice(0, 24).map(z => {
    const r = new Reader(z), m = r.take(/(?:^|\s)(?:لمده |for )?(?:(نص|ربع|تلت) ساعه|(\d+(?:\.\d+)?)?\s*(ساعتين|ساعه|ساعات|دقيقه|دقايق|hours?|minutes?|mins?))(\s*و\s?(نص|ربع))?(?=$|\s)/), n = Number(m?.[2] ?? 1)
    const minutes = !m ? 45 : m[1] ? { نص: 30, ربع: 15, تلت: 20 }[m[1]]! : /دق|min/.test(m[3]) ? n : (m[3] === 'ساعتين' ? 2 : n) * 60 + (m[5] === 'نص' ? 30 : m[5] ? 15 : 0)
    return { title: r.rest().slice(0, 200) || z.slice(0, 200), minutes: Math.min(Math.max(Math.round(minutes / 5) * 5, 5), 720) }
  })
  const out: { title: string; at: string; minutes: number }[] = [], left: string[] = [], taken = [...busy].sort((a, b) => a.at - b.at), end = from + 23 * 60 * MIN
  let at = Math.max(from + 9 * 60 * MIN, Math.ceil((now + 5 * MIN) / (15 * MIN)) * 15 * MIN)
  for (const j of jobs) {
    let t = at; for (const b of taken) if (t < b.end && b.at < t + j.minutes * MIN) t = Math.ceil(b.end / (5 * MIN)) * 5 * MIN
    if (t + j.minutes * MIN > end) { left.push(j.title); continue }
    const d = new Date(t); out.push({ ...j, at: `${pad(d.getHours())}:${pad(d.getMinutes())}` }); at = t + (j.minutes + (j.minutes >= 60 ? 15 : 5)) * MIN
  }
  return { blocks: out, left }
}
