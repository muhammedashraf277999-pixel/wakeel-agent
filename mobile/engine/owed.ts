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
