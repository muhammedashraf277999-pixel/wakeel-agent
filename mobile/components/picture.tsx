import { useQuery } from '@tanstack/react-query'
import { Image } from 'react-native'
import { api } from '../lib/api'
import { useColors } from './ui'

/** Read out of the encrypted database into memory only; nothing is written to the disk. */
export const base64 = (d: Uint8Array) => { let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s) }
export function Picture({ id, name }: { id: string; name: string }) {
  const c = useColors(), uri = useQuery({ queryKey: ['picture', id], staleTime: Infinity, gcTime: 60_000, queryFn: async () => { const f = await api<{ mime: string; data: Uint8Array }>('GET', `/files/${id}`); return `data:${f.mime};base64,${base64(f.data)}` } }).data
  return uri ? <Image accessibilityLabel={name} source={{ uri }} resizeMode="contain" style={{ width: '100%', maxWidth: 520, aspectRatio: 1, borderRadius: 18, backgroundColor: c.soft }} /> : null
}
