import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { getSecret, setSecret } from './secure'

const MOST = 6
const read = async (): Promise<string[]> => { try { const l = JSON.parse(await getSecret('recent_tools') ?? '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(0, MOST) : [] } catch { return [] } }
/** Remembers which tools are opened, so the ones that are used stand first. Only their addresses, on this device. */
export const opened = (to: string) => void read().then(l => setSecret('recent_tools', JSON.stringify([to, ...l.filter(x => x !== to)].slice(0, MOST)))).catch(() => {})
export function useRecent() { const [l, setL] = useState<string[]>([]); useFocusEffect(useCallback(() => { let on = true; void read().then(x => { if (on) setL(x) }); return () => { on = false } }, [])); return l }
