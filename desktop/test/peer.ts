// The person's other device, for the phone test: links with the code on the phone's screen, syncs, adds something, syncs again.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine } from '../../mobile/engine/index'
import { nodePlatform } from '../platform'

const vault = { encrypt: (s: string) => Buffer.from(s).toString('base64'), decrypt: (s: string) => Buffer.from(s, 'base64').toString() }
const e = createEngine(nodePlatform(mkdtempSync(join(tmpdir(), 'wakeel-peer-')), vault, () => {})), [code, mark] = process.argv.slice(2)
await e.call('POST', '/accounts', { name: 'pc', password: 'test-pass-2026' })
await e.call('POST', '/sync/join', { code, host: '127.0.0.1' })
await e.call('POST', '/sync')
const tasks = (await e.call('GET', '/tasks')).map((t: { title: string }) => t.title), chats = (await e.call('GET', '/chats')).length
assert.ok(tasks.includes(mark), `${mark} did not arrive: ${tasks}`)
await e.call('POST', '/events', { id: '00000000-0000-7000-8000-00000000abcd', title: 'frompc', at: Date.now() + 7200_000 })
await e.call('POST', '/sync')
const s = await e.call('GET', '/sync'); assert.ok(s.last && s.peer); console.log(`PEER ${tasks.length} tasks, ${chats} chats from ${s.peer}, skipped ${s.skipped}`); process.exit(0)
