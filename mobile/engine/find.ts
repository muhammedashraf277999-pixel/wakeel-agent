export const flat = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
/** The same in SQL, also without vowel marks, for the text index. */
export const flatSql = (c: string) => ['أ', 'إ', 'آ'].reduce((s, l) => `replace(${s}, '${l}', 'ا')`, `replace(replace(lower(${c}), 'ة', 'ه'), 'ى', 'ي')`)
const MARKS = [...Array.from({ length: 8 }, (_, i) => 1611 + i), 1600]
export const bareSql = (c: string) => MARKS.reduce((s, n) => `replace(${s}, char(${n}), '')`, flatSql(c))
/** A search for the text index: every word, at the start of a word or after the small letters Arabic joins to it. Null when no word is left. */
export function matchOf(typed: string) {
  const l = flat(typed).replace(/[\u0640\u064b-\u0652]/g, '').match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? []
  return l.map(w => { const b = bare(w); return `(${(/[\u0600-\u06ff]/.test(b) ? ['', 'ال', 'و', 'وال', 'ب', 'بال', 'ل', 'لل', 'ف'] : ['']).map(p => `"${p}${b}"*`).join(' OR ')})` }).join(' AND ') || null
}
const bare = (w: string) => w.replace(/^ال(?=.{2})/, '')
/** One slip of the finger apart: a letter missing, added, wrong or in the wrong order. Two slips in a long word. Short words and numbers have no spare letters. */
export function near(a: string, b: string) {
  if (a === b) return true
  const most = Math.min(a.length, b.length) < 4 || /\d/.test(a + b) ? 0 : Math.min(a.length, b.length) < 8 ? 1 : 2
  if (!most || Math.abs(a.length - b.length) > most) return false
  let old: number[] = [], last = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) { const same = a[i - 1] === b[j - 1]; row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], old[j - 2] + 1) }
    old = last; last = row
  }
  return last[b.length] <= most
}
/** True when every word typed starts a word of the text, with or without the Arabic "the". Loose also takes a misspelled word. */
export const hits = (typed: string, text: string, loose = false) => {
  const cut = (s: string) => flat(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean), all = cut(text).flatMap(w => [w, bare(w)])
  return cut(typed).every(w => all.some(x => x.startsWith(w) || x.startsWith(bare(w)) || (loose && near(bare(w), x))))
}
/** The words that orders are made of. A misspelled one is read as the word it is closest to. Everything else, names above all, stays as it was typed. */
const ORDERS = `فكرني ذكرني نبهني النهارده الساعة ساعتين دقيقة دقايق دقيقتين الاسبوع اسبوعين الخميس الثلاثاء التلات الاربعاء الاثنين الاتنين الجمعة السبت الصبح الظهر الضهر العصر المغرب بالليل مواعيدي مواعيد موعد ميعاد اشتريت صرفت دفعت مصاريفي مصاريف المصاريف مصروف احسبلي ملاحظة ملحوظة افتكر جنيه دولار
اكتبلي اكتب ارسملي ارسم صممي صمملي تصميم صورة فيديو ملف اكسيل وورد بوربوينت عرض شرائح جدول تقرير فاتورة ترجملي ترجم ترجمة لخصلي ملخص تلخيص ابحثلي ابحث قارنلي قارن مقارنة اسعار الاسعار سعر اخبار الاخبار احدث اشرحلي اشرح علمني كورس مشروع خطة ايميل بريد رسالة ابعتلي ابعت سيرة ذاتية اعلان بوستر برنامج تطبيق موقع كود
remind tomorrow today calculate spent excel powerpoint document picture image video translate summarize research compare prices latest invoice schedule`.split(/\s+/).map(flat), KNOWN = new Set(ORDERS)
/** Right words that lie one letter from an order. */
const REAL = new Set('سوره سيره جدوي مواعد مواعين الجمعيه تقييم مواقع مواقف مشروب ملاحظه الساعات ساعات دقيق اكتر ارسل رساله رسايل ابعد شرايح السبب العسر النهار اسعاف اعلام اعلاه حساب خطوه الصبر الظهور prince'.split(' '))
export const mend = (text: string) => text.replace(/([\p{L}])\1{2,}/gu, '$1').replace(/\p{L}{5,}/gu, w => {
  const f = flat(w); if (KNOWN.has(f) || REAL.has(f) || KNOWN.has(bare(f))) return w
  const l = ORDERS.filter(o => (o.length > 4 && near(f, o)) || f.replace(/(.)\1/gu, '$1') === o); return l.length === 1 || (l.length > 1 && l.every(o => bare(o) === bare(l[0]))) ? l[0] : w
})
