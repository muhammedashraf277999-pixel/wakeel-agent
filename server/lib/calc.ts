/** Arithmetic only: + - * / % ^ and parentheses. No eval. */
export function calculate(src: string) {
  const t = src.replace(/[,\s]/g, '').match(/\d+(\.\d+)?|\*\*|[-+*/%^()]/g) ?? []
  if (t.join('') !== src.replace(/[,\s]/g, '') || t.length > 500) throw new Error('عملية حسابية غير مفهومة')
  let i = 0
  const atom = (): number => {
    const x = t[i++]
    if (x === '-') return -power()
    if (x === '+') return power()
    if (x === '(') { const v = sum(); if (t[i++] !== ')') throw new Error('قوس ناقص'); return v }
    if (x === undefined || !/^\d/.test(x)) throw new Error('عملية حسابية غير مفهومة')
    return Number(x)
  }
  const power = (): number => { const a = atom(); return t[i] === '^' || t[i] === '**' ? (i++, a ** power()) : a }
  const product = (): number => {
    let a = power()
    while (t[i] === '*' || t[i] === '/' || t[i] === '%') { const o = t[i++], b = power(); a = o === '*' ? a * b : o === '/' ? a / b : a % b }
    return a
  }
  const sum = (): number => {
    let a = product()
    while (t[i] === '+' || t[i] === '-') a = t[i++] === '+' ? a + product() : a - product()
    return a
  }
  const v = sum()
  if (i !== t.length || !Number.isFinite(v)) throw new Error('عملية حسابية غير مفهومة')
  return Number(v.toPrecision(15))
}
