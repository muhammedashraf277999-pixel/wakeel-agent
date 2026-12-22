const m = new Map<string, string>()
export const readLocal = async <T>(k: string): Promise<T | null> => (m.has(k) ? JSON.parse(m.get(k)!) : null)
export const writeLocal = async (k: string, v: unknown) => void m.set(k, JSON.stringify(v))
export const wipeLocal = async () => m.clear()
