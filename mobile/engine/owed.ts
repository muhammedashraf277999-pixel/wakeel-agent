// A reply must not speak of a file that was never made. What it wanted, what it claims, and its dead links are read here from the words alone.
const EXT = 'pptx?|docx?|xlsx?|pdf|csv|zip|txt|md|html?', KIND: [RegExp, string][] = [[/باور ?بو?ينت|بوربوينت|بريزن?تيشن|برزنتيشن|عرض تقديمي|power ?point|presentation|\bpptx?\b/i, 'pptx'], [/[إا]كسي?ل|\bexcel\b|\bxlsx?\b/i, 'xlsx'], [/\bpdf\b|بي ?دي ?[إا]ف/i, 'pdf'], [/وورد|\bword\b|\bdocx?\b/i, 'docx']]
const MAKE = /(?:^|[\s،.])(?:و|ف)?(?:[إاأ]?عمل(?:ل?[يى])?|تعمل(?:ل?[يى])?|جهز(?:لي)?|صمم(?:لي)?|[اأ]نشئ|حضر(?:لي)?|طلع(?:لي)?|[اأ]كتب(?:لي)?|هات(?:لي)?|make|create|generate|build|prepare|(?:عايز|عاوز|محتاج|i want|i need)(?= +(?:ملف|عرض|بريزن|برزن|باور|a |an )(?![^\n]*اللي)))\s([^\n]{0,60})/i
/** The kind of file a request plainly asks to be made. A file that is only read, or that the work starts from, does not count. */
export function fileAsked(prompt: string): string | null {
  const what = prompt.match(MAKE)?.[1]; if (!what || /ملخص|تلخيص|مراجعة|تحليل|ترجم|summary|review|تعديل/i.test(what)) return null
  const hits = KIND.flatMap(([r, kind]) => { const i = what.search(r); return i < 0 ? [] : [{ i, kind }] }).sort((a, b) => a.i - b.i)
  return hits.length && !/(?:^|\s)(?:من|from|(?:عن|about)\s+(?:ال)?(?:ملف|the|file))\s/i.test(what.slice(0, hits[0].i)) ? hits[0].kind : null
}
const LINK = /!?\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?[^)\n]*\)|((?:sandbox:|attachment:|file:|https?:\/\/)[^\s<>()،؛]+)/g
/** An address that only pretends to hold a file: one that no step gave, and that ends like a file or is offered for download. */
const dead = (url: string, label: string, known: string) => /^(sandbox|attachment|file):|^\/(mnt|tmp|home|files?|download)/i.test(url) || (!/^https?:/i.test(url) ? new RegExp(`\\.(${EXT})$`, 'i').test(url) : !known.includes(url.replace(/[.,/]+$/, '')) && (new RegExp(`\\.(${EXT})(?:[?#].*)?$`, 'i').test(url.replace(/[.,]+$/, '')) || /تحميل|حم[ّ]?ل|تنزيل|نز[ّ]?ل|download/i.test(label)))
export const hasDeadLink = (out: string, known: string) => [...out.matchAll(LINK)].some(m => dead(m[2] ?? m[3], m[1] ?? '', known))
/** The reply without them. A line that held nothing else goes too. */
export const dropDead = (out: string, known: string) => out.split(/(```[\s\S]*?```)/).map((part, i) => (i % 2 ? part : part.split('\n').flatMap(line => {
  let cut = false; const left = line.replace(LINK, (all, label: string | undefined, a: string | undefined, b: string | undefined) => { if (!dead(a ?? b!, label ?? '', known)) return all; cut = true; return label && !/تحميل|حم[ّ]?ل|تنزيل|نز[ّ]?ل|اضغط|هنا|download|click|here/i.test(label) ? label : '' })
  return cut && !left.replace(/(?:تقدر|رابط|لينك|التحميل|تحميل|الملف|حمله|نزله|من|هنا|link|download|here|file)|[^\p{L}\p{N}]/giu, '') ? [] : [cut ? left.replace(/\s*[:：]\s*$/, '.').replace(/ {2,}/g, ' ') : left]
}).join('\n'))).join('').trim()
/** The reply says that a file is ready. */
export const claimsFile = (out: string) => /(?:^|[\s،.])(?:الملف|ملف ال[^\n]{1,20}|العرض|البريزنتيشن|المستند)[^\n.؟?]{0,30}(?:جاهز|مرفق|اتعمل|اتحفظ|تحت)|(?:عملت|جهزت|حفظت|أنشأت|انشأت|أرفقت)(?:لك|لكم)?\s[^\n.؟?]{0,25}(?:ملف|عرض|مستند|بريزنتيشن|باور|pptx|pdf|docx|xlsx)|(?:file|presentation|document) (?:is|has been) (?:ready|attached|created)/i.test(out)
export const OWED = 'مراجعة قبل التسليم (مش كلام صاحبك): مفيش ملف اتعمل في الطلب ده'

/** The request is for something to be done, not told or written. */
const ACT = /(?:^|[\s،.])(?:و|ف)?(?:ضيف|[اأ]ضف|افتح|ابعت|[اأ]رسل|امسح|احذف|احفظ|سجل|عدل|احجز|شيل|انقل|رجع|غير|فكرني|ذكرني|ظبط|اضبط|[اأ]نشئ|انشأ|اكتب(?= في(?:ها|ه|هم)?(?:\s|$)))ي?(?:ها|هو|ه|هم)?(?:ل(?:ي|ه|ها|هم|نا))?(?!\p{L})|\b(?:add|open|send|delete|save|book|move|remind|create)\b/iu
export const wantsDone = (prompt: string) => prompt.length < 300 && ACT.test(prompt)
const SAYS_DONE = /(?<!\p{L})و?تم(?:ت)?\s+(?:ال)?(?:فتح|[إاأ]ضاف|حذف|مسح|[إاأ]رسال|تسجيل|حفظ|تعديل|تحديث|[إاأ]نشاء|حجز|جدول|ضبط|تنفيذ|نقل|كتاب|تغيير|استرجاع)|(?<!\p{L})و?(?:ضفت|[أا]ضفت|بعت|[أا]رسلت|مسحت|حذفت|سجلت|حفظت|عدلت|[أا]نشأت|حجزت|ظبطت|فتحت|نقلت|غيرت|كتبت|اتضاف|اتبعت|اتمسح|اتسجل|اتحفظ|اتعدل|اتظبط|اتحجز|اتفتح|اتنقل)(?:ت)?(?:ها|ه|هم|لك|لكم|هالك|هولك)?(?!\p{L})|\bI(?:'ve| have)? (?:added|opened|sent|deleted|saved|created|booked|moved)\b|\b(?:has|have) been (?:added|opened|sent|deleted|saved|created|booked|moved)\b/iu
const SAYS_BROKEN = /(?:حصل|حدث|ظهر|فيه|واجهت|واجهتني)[^\n.؟?]{0,12}(?:خط[أا]|مشكل)|تعذ[ّ]?ر|(?<!\p{L})(?:م[اه]? ?[اأ]?قدرتش|ما ?عرفتش|لم أتمكن|لم أستطع)|\b(?:an error|something went wrong|could ?n.t)\b/iu
export const saysDone = (out: string) => out.length < 700 && SAYS_DONE.test(out), saysBroken = (out: string) => out.length < 700 && SAYS_BROKEN.test(out)
/** The real cause of a failed step, in words for the person. Null when it only speaks to the model. */
export const causeOf = (output: string) => {
  const s = output.replace(/^خطأ: /, '').split('\n')[0].trim(), table = s.startsWith('فيه أكتر من جدول'), names = table || s.startsWith('فيه أكتر من صفحة') ? [...output.matchAll(/^[0-9a-f-]{32,36} \| (.+)$/gm)].map(m => m[1]) : []
  if (names.length) return `عندك أكتر من ${table ? 'جدول' : 'صفحة'} في نوشن: ${names.join('، ')}. قولي ${table ? 'أضيفها في أنهي واحد' : 'أحطها جوه أنهي واحدة'}.`
  if (/^Notion رد بخطأ/.test(s)) return s
  return !s || s.length > 300 || /\b(id|table|args|jobs|find|\w+_\w+)\b|اسأل المستخدم|الأداة/.test(s) ? null : s
}
export const UNDONE = 'مراجعة قبل التسليم (مش كلام صاحبك): مفيش أي خطوة اتنفذت في الطلب ده'
