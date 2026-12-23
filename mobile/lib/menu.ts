import { useSyncExternalStore } from 'react'

/** Whether the side menu of a phone is open. The button is on every main screen and the menu itself sits above them all. */
let open = false
const all = new Set<() => void>()
export const setMenu = (v: boolean) => { open = v; all.forEach(f => f()) }
export const useMenu = () => useSyncExternalStore(f => { all.add(f); return () => { all.delete(f) } }, () => open)
