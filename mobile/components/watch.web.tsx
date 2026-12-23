import { useQuery } from '@tanstack/react-query'
import { createElement, useEffect } from 'react'
import { api } from '../lib/api'

/** Plays a finished video here, from memory only. */
export function Watch({ id, name }: { id: string; name: string }) {
  const url = useQuery({ queryKey: ['video', id], staleTime: Infinity, gcTime: 0, queryFn: async () => URL.createObjectURL(new Blob([(await api<{ data: BlobPart }>('GET', `/files/${id}`)).data], { type: 'video/mp4' })) }).data
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url ? createElement('video', { src: url, controls: true, 'aria-label': name, style: { width: '100%', maxHeight: 560, borderRadius: 18, background: '#000' } }) : null
}
