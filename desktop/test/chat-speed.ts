// Time from sending a chat message to the first word on screen, against models that answer at the pace of real free ones.
// Run: npm run speed
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine } from '../../mobile/engine/index'
import { guardedFetch, nodePlatform } from '../platform'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Milliseconds to the first word and to the last. */
const PACE: Record<string, [number, number]> = { 'gemini-2.5-flash': [5000, 9000], 'llama-3.3-70b-versatile': [400, 2400] }
const asked: { model: string; bytes: number; tools: number }[] = []
const reply = 'أهلا يا صاحبي، أنا تمام الحمد لله. '.repeat(12).trim()
const server = createServer(async (req, res) => {
  const parts: Buffer[] = []; for await (const c of req) parts.push(c as Buffer)
  const raw = Buffer.concat(parts)
  if (req.url!.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: req.url!.includes('groq') ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash' }] }))
  const b = JSON.parse(raw.toString()), [first, all] = PACE[b.model], words = reply.split(' ')
  if (b.messages.length > 1) asked.push({ model: b.model, bytes: raw.length, tools: b.tools?.length ?? 0 })
  if (!b.stream) { if (b.messages.length > 1) await sleep(all); return res.end(JSON.stringify({ model: b.model, choices: [{ message: { role: 'assistant', content: reply } }] })) }
  res.writeHead(200, { 'content-type': 'text/event-stream' }); await sleep(first)
  for (const w of words) { res.write(`data: ${JSON.stringify({ model: b.model, choices: [{ delta: { content: `${w} ` } }] })}\n\n`); await sleep((all - first) / words.length) }
  res.end('data: [DONE]\n\n')
})
await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`
const vault = { encrypt: (s: string) => Buffer.from(s).toString('base64'), decrypt: (s: string) => Buffer.from(s, 'base64').toString() }
const e = createEngine(nodePlatform(mkdtempSync(join(tmpdir(), 'speed-')), vault, () => {}, (u, r) => guardedFetch(`${origin}/${u.slice(8)}`, r, true)))
const id = () => crypto.randomUUID()
await e.call('POST', '/accounts', { name: 'a', password: 'speed-test-123' })
for (const [name, baseUrl, model] of [['Google', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.5-flash'], ['Groq', 'https://api.groq.com/openai/v1', 'llama-3.3-70b-versatile']])
  await e.call('POST', '/providers', { id: id(), name, baseUrl, apiKey: 'k', model, auto: true })
const chat = id(), rows: object[] = []
for (const text of ['ازيك عامل ايه', 'قولي نصيحة لليوم', 'ايه رأيك في القهوة', 'شكرا']) {
  const at = Date.now(), mid = id(); let first = 0
  await e.call('POST', `/chats/${chat}`, { id: mid, text })
  for (;;) {
    const live = await e.call('GET', `/chats/${chat}/live`).catch(() => null) as { text: string } | null
    if (!first && live?.text) first = Date.now() - at
    const m = (await e.call('GET', `/chats/${chat}`) as any).messages.at(-1)
    if (['done', 'failed'].includes(m.status)) { const all = Date.now() - at, a = asked.at(-1)!; rows.push({ first: first || all, all, model: a.model, KB: +(a.bytes / 1024).toFixed(1), tools: a.tools, status: m.status }); break }
    await sleep(20)
  }
}
console.table(rows); process.exit(0)
