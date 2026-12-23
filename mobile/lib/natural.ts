import { api } from './api'

/** The Egyptian voice of the person's own key, or null for the voice of the device. Lessons in another language keep the device's voice for it. */
export const natural = async (text: string, other: string) => {
  if (!other.startsWith('en') || !/[\u0600-\u06ff]/.test(text) || text.length > 1200) return null
  return (await api<{ data: Uint8Array | null }>('POST', '/say', { text: text.trim() }).catch(() => null))?.data ?? null
}
