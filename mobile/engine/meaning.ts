import type { Provider } from './net'
import { text, type Platform } from './platform'
import type { Db } from './db'

// Finding a passage by what it means, not only by its words. The passages go to the person's own provider, so it is off until they turn it on.
const MODELS: [RegExp, string][] = [[/generativelanguage\.googleapis\.com/, 'gemini-embedding-001'], [/api\.cohere\.(ai|com)/, 'embed-v4.0']]
const LONG = 1400, STEP = 1200, BATCH = 40
/** Free keys allow about a hundred passages a minute, so the rest waits for the next search. */
const MOST = 80
type Maker = { v: Provider; model: string }
export const makerOf = (all: Provider[]): Maker | null => { for (const [re, model] of MODELS) { const v = all.find(x => re.test(x.base_url)); if (v) return { v, model } } return null }
/** Length one, kept in a byte for each number. */
export const small = (v: number[]) => { const n = Math.hypot(...v) || 1; return Int8Array.from(v, x => Math.max(-127, Math.min(127, Math.round((x / n) * 127 * 4)))) }
export const alike = (a: Int8Array, b: Int8Array) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i] } return d / (Math.sqrt(x * y) || 1) }
async function vectors(p: Platform, m: Maker, input: string[]): Promise<Int8Array[]> {
  const r = await p.fetch(`${m.v.base_url.replace(/\/+$/, '')}/embeddings`, { method: 'POST', timeout: 40_000, max: 20_000_000, headers: { 'content-type': 'application/json', authorization: `Bearer ${m.v.api_key}` }, body: JSON.stringify({ model: m.model, input, encoding_format: 'float', ...(m.model.startsWith('gemini') ? { dimensions: 768 } : {}) }) })
  if (r.status !== 200) throw new Error(`embeddings ${r.status}`)
  const list = (JSON.parse(text(r.body)).data as { index?: number; embedding: number[] }[]).map((d, i) => ({ i: d.index ?? i, v: small(d.embedding) })).sort((a, b) => a.i - b.i)
  if (list.length !== input.length) throw new Error('embeddings count'); return list.map(x => x.v)
}
export type Paged = { id: string; name: string; mime: string; pages: string[] }
export type Near = { doc: Paged; page: number; at: number; text: string; score: number }
/** The passages closest in meaning. Files not read this way yet are read first, up to a limit each time. */
export async function meant(p: Platform, db: Db, providers: Provider[], docs: Paged[], query: string, most = 5): Promise<Near[]> {
  const m = makerOf(providers); if (!m || !docs.length) return []
  await db.run('delete from passage where model <> ?', m.model)
  const done = new Set((await db.all<{ k: string }>("select file_id || ':' || page || ':' || at as k from passage")).map(x => x.k)), wait: { id: string; page: number; at: number; text: string }[] = []
  for (const d of docs) for (const [page, body] of d.pages.entries()) for (let at = 0; at < body.length && wait.length < MOST; at += STEP) { const t = body.slice(at, at + LONG).trim(); if (t.length > 30 && !done.has(`${d.id}:${page}:${at}`)) wait.push({ id: d.id, page, at, text: `${d.name}\n${t}` }) }
  for (let i = 0; i < wait.length; i += BATCH) {
    const part = wait.slice(i, i + BATCH), got = await vectors(p, m, part.map(x => x.text)).catch(() => null); if (!got) break // the ones already kept still answer
    await db.tx(async q => { for (const [n, x] of part.entries()) await q.run('insert into passage (file_id, page, at, model, v) select id, ?, ?, ?, ? from file where id = ? on conflict do nothing', x.page, x.at, m.model, new Uint8Array(got[n].buffer), x.id) })
  }
  const [q] = await vectors(p, m, [query]), by = new Map(docs.map(d => [d.id, d])), out: Omit<Near, 'text'>[] = []
  for (const r of await db.all<{ file_id: string; page: number; at: number; v: Uint8Array }>('select file_id, page, at, v from passage')) { const doc = by.get(r.file_id); if (doc && r.v.length === q.length) out.push({ doc, page: r.page, at: r.at, score: alike(q, new Int8Array(r.v.slice().buffer)) }) }
  return out.sort((a, b) => b.score - a.score).slice(0, most).map(x => ({ ...x, text: (x.doc.pages[x.page] ?? '').slice(x.at, x.at + 800).trim() })).filter(x => x.text)
}
