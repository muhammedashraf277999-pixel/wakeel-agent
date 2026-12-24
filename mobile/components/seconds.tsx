import { useState } from 'react'
import { Field } from './ui'

/** A number that may be empty while it is written. */
export function Seconds({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [s, setS] = useState(value ? String(value) : '')
  return <Field label={label} value={s} keyboardType="decimal-pad" ltr maxLength={5} style={{ flex: 1 }} onChangeText={v => { const w = v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٫]/g, '.'); setS(w); const n = Number(w); if (Number.isFinite(n)) onChange(Math.max(0, Math.min(600, n))) }} />
}
