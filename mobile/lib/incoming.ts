import Native from '../modules/wakeel-native'

export type Gift = { text: string; name: string | null; mime: string | null; data: Uint8Array | null; sheet?: Uint8Array | null; error: 'refused' | 'big' | 'read' | null }
let held: Gift | null = null
/** Calls `on` when something shared from another app is waiting, now or later. */
export function onShared(on: () => void) {
  const look = async () => { const g = await Native.takeShared().catch(() => null); if (g && (g.text || g.data || g.error)) { held = g; on() } }
  void look()
  const l = Native.addListener('shared', look)
  return () => l.remove()
}
export const gift = () => held
export const dropGift = () => { held = null }
/** A picture made small enough for a model. */
export const asPhoto = (b: Uint8Array) => Native.shrinkPhoto(b)
