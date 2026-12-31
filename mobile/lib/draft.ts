import { useEffect, useRef, useState } from 'react'
import { api } from './api'

/** A form that remembers what was typed last time. */
export function useDraft<T extends Record<string, string | number>>(name: 'job' | 'content' | 'food', first: T) {
  const [f, set] = useState(first), touched = useRef(false)
  useEffect(() => { api<{ value: Partial<T> | null }>('GET', `/draft/${name}`).then(r => { if (r.value && !touched.current) set(o => ({ ...o, ...r.value })) }).catch(() => {}) }, [name])
  return { f, on: <K extends keyof T>(k: K) => (v: T[K]) => { touched.current = true; set(o => ({ ...o, [k]: v })) }, keep: () => api('POST', `/draft/${name}`, { value: f }) }
}
