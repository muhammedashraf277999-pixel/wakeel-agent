import { executeTask } from '../lib/agent'
import { withoutTenant } from '../lib/db'
import { telegramOn } from '../lib/telegram'
import { deliverDue, pollTelegram } from './telegram'

const LIMIT = 4
const running = new Set<Promise<void>>()
let stop = false
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const log = (what: string) => (e: unknown) => console.error(`${what}:`, e instanceof Error ? e.message : 'unknown')

async function taskLoop() {
  while (!stop) {
    try {
      const free = LIMIT - running.size
      const due = free ? await withoutTenant(async c => (await c.query('select * from claim_due_tasks($1)', [free])).rows) : []
      for (const t of due) {
        const p: Promise<void> = executeTask(t).catch(log('task')).finally(() => running.delete(p))
        running.add(p)
      }
    } catch (e) { log('claim')(e) }
    await sleep(1000)
  }
}
async function forever(name: string, fn: () => Promise<unknown>, pause: number) {
  while (!stop) { await fn().catch(async e => { log(name)(e); await sleep(5000) }); await sleep(pause) }
}

// An unfinished task is picked up again when its lease ends.
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, async () => {
  stop = true
  await Promise.race([Promise.all(running), sleep(25_000)])
  process.exit(0)
})
console.log(`worker started, telegram ${telegramOn() ? 'on' : 'off'}`)
taskLoop()
if (telegramOn()) { forever('delivery', deliverDue, 1000); forever('telegram', pollTelegram, 50) }
