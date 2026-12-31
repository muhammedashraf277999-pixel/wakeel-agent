/** Numbers as typed on an Arabic keyboard, in the digits the app keeps. */
export const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').replace(/[,٬\s]/g, '')
const two = (s: string) => s.padStart(2, '0')
/** A day as 2027-01-31, also when it was typed as 31/1/2027. A day that is not on the calendar stays as it was typed, and `isDate` refuses it. */
export const dateText = (s: string) => {
  const v = digits(s).replace(/[/.\\]/g, '-'), a = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), b = v.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/), [y, m, d] = a ? a.slice(1) : b ? [b[3], b[2], b[1]] : []
  return y ? `${y}-${two(m)}-${two(d)}` : v
}
export const isDate = (s: string) => { const v = dateText(s); if (!/^\d{4}-\d\d-\d\d$/.test(v)) return false; const [y, m, d] = v.split('-').map(Number), t = new Date(y, m - 1, d); return t.getMonth() === m - 1 && t.getDate() === d }
export const todayText = () => { const d = new Date(); return `${d.getFullYear()}-${two(String(d.getMonth() + 1))}-${two(String(d.getDate()))}` }
