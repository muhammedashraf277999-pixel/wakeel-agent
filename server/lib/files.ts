import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'
import { v7 } from 'uuid'
import { sha256, type Vault } from './crypto'
import type { Db } from './db'
import { env } from './env'

export const MAX_FILE = 10_000_000
const TEXT: Record<string, string> = { txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html' }
const pathOf = (key: string) => join(env().FILES_DIR, key)

/** Type comes from the bytes, not from what the sender claims. */
export function detectMime(name: string, data: Buffer) {
  const ext = name.split('.').at(-1)!.toLowerCase()
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return ext === 'pdf' ? 'application/pdf' : null
  if (!TEXT[ext] || data.includes(0)) return null
  try { new TextDecoder('utf-8', { fatal: true }).decode(data) } catch { return null }
  return TEXT[ext]
}

export async function saveFile(c: Db, v: Vault, who: { tenantId: string; userId: string | null }, name: string, data: Buffer, runId?: string) {
  const clean = name.replace(/[\p{Cc}/\\:*?"<>|]/gu, '_').slice(-120)
  const mime = detectMime(clean, data)
  if (!data.length || data.length > MAX_FILE) throw new Error('حجم الملف غير مسموح')
  if (!mime) throw new Error('الأنواع المسموحة: txt, md, csv, json, html, pdf')
  const { rows: [q] } = await c.query('select coalesce(sum(size_bytes),0)::bigint as n from files')
  if (q.n + data.length > 1_000_000_000) throw new Error('مساحة الملفات امتلأت')
  const key = randomUUID(), id = v7()
  await mkdir(env().FILES_DIR, { recursive: true })
  await writeFile(pathOf(key), v.seal(data, `file:${key}`), { mode: 0o600 })
  await c.query('insert into files (id, tenant_id, uploaded_by, run_id, storage_key, original_name, mime, size_bytes, sha256) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [id, who.tenantId, who.userId, runId ?? null, key, clean, mime, data.length, sha256(data)])
  return { id, name: clean }
}
export const loadFile = async (v: Vault, key: string) => v.openRaw(await readFile(pathOf(key)), `file:${key}`)

export async function fileText(mime: string, data: Buffer) {
  if (mime !== 'application/pdf') return data.toString()
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(data)), { mergePages: true })
  return text
}
