import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Chips, More, Note } from './ui'
import { api, useApi } from '../lib/api'
import { t } from '../lib/i18n'

/** Puts something in the room of a client or project. Not shown before there is one. */
export function Room({ kind, id, now }: { kind: 'chat' | 'task' | 'file' | 'project'; id: string; now: string | null }) {
  const client = useQueryClient(), list = useApi<{ id: string; title: string }[]>('/spaces').data ?? [], [error, setError] = useState('')
  const move = async (to: string) => { setError(''); try { await api('POST', '/spaces/move', { kind, ref: id, to: to || null }); await client.invalidateQueries() } catch (e) { setError((e as Error).message) } }
  if (!list.length) return null
  return <More title={now ? `${t('مساحة', 'Space')}: ${list.find(s => s.id === now)?.title ?? ''}` : t('حطها في مساحة عميل أو مشروع', 'Put it in a client or project space')}><Chips value={now ?? ''} onChange={move} items={[{ v: '', label: t('بره المساحات', 'None') }, ...list.map(s => ({ v: s.id, label: s.title }))]} />{error ? <Note bad text={error} /> : null}</More>
}
