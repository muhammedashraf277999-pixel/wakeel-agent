import { t } from './i18n'

export type Step = { label: string; say: string; /** Goes into the box, to be finished by the person. */ fill?: boolean }
const WEB = ['web_search', 'read_web', 'deep_research', 'read_page', 'check_facts']
/** What people usually want after such an answer. Read from the answer itself, so it costs no request. At most three. */
export function nextSteps({ result, files, used }: { result: string; files: string[]; used: string[] }): Step[] {
  const has = (...n: string[]) => used.some(u => n.includes(u)), table = /^\|.*\|\s*\n\|[\s:|-]+\|/m.test(result), l: Step[] = []
  if (has('weather')) l.push({ label: t('نبهني لو هتمطر', 'Tell me if it will rain'), say: 'نبهني لو هتمطر' })
  if (has('prayer_times')) l.push({ label: t('نبهني قبل كل صلاة', 'Alert me before each prayer'), say: 'نبهني قبل كل صلاة بـ 10 دقايق' })
  if (has('money_rates')) l.push(/عيار/.test(result) ? { label: t('نبهني عند سعر معين', 'Alert me at a price'), say: 'نبهني لو جرام الدهب عيار 21 وصل ', fill: true } : { label: t('نبهني عند سعر معين', 'Alert me at a price'), say: 'نبهني لو الدولار وصل ', fill: true })
  if (l.length || result.length < 300 && !files.length) return l
  const doc = files.find(f => /\.(docx|pdf|pptx)$/i.test(f)), sheet = files.find(f => /\.(xlsx|csv)$/i.test(f))
  if (sheet) l.push({ label: t('حلل أرقامه', 'Analyze its numbers'), say: t(`حلل الملف ${sheet} وقولي أهم 5 ملاحظات بالأرقام`, `Analyze ${sheet} and give me the five main findings with figures`) })
  if (doc) l.push({ label: t('ترجمه إنجليزي', 'Translate to Arabic'), say: t(`ترجم الملف ${doc} للإنجليزي`, `Translate ${doc} into Arabic`) }, { label: t('عدّل فيه', 'Change it'), say: t(`عدّل في الملف ${doc}: `, `Change this in ${doc}: `), fill: true })
  if (!files.length) {
    if (table) l.push({ label: t('حوّلها إكسل', 'Make it Excel'), say: t('حوّل الجدول اللي فات لملف إكسل منظم', 'Turn that table into a tidy Excel file') })
    if (has(...WEB)) l.push({ label: t('تابعها كل يوم', 'Follow it daily'), say: t('تابع الموضوع ده كل يوم وابعتلي الجديد بس', 'Follow this subject daily and send me only what is new') })
    if (result.length > 900) l.push({ label: t('اختصرها في 5 نقط', 'Five points'), say: t('اختصر ردك اللي فات في 5 نقط', 'Sum up your last answer in five points') })
    if (has(...WEB)) l.push({ label: t('اعملها عرض', 'Make slides'), say: t('اعمل من الكلام ده عرض PowerPoint', 'Make a PowerPoint from this') })
  }
  return l.slice(0, 3)
}
