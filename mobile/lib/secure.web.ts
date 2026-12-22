// The web build only previews the interface: secrets stay in memory and are gone on reload.
const m = new Map<string, string>()
export const getSecret = async (k: string) => m.get(k) ?? null
export const setSecret = async (k: string, v: string) => void m.set(k, v)
export const delSecret = async (k: string) => void m.delete(k)
