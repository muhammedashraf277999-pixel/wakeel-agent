export type Gift = { text: string; name: string | null; mime: string | null; data: Uint8Array | null; sheet?: Uint8Array | null; error: 'refused' | 'big' | 'read' | null }
// Windows gives desktop programs no share screen to appear in; files are attached and links are pasted there.
export const onShared = (_on: () => void) => () => {}
export const gift = (): Gift | null => null
export const dropGift = () => {}
export const asPhoto = async (b: Uint8Array) => b
