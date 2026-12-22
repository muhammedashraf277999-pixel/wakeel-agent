// Drives the installed desktop app: create an account, connect a model on this computer, run a task, restart, check the file on disk.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

let slept = 0
createServer((req, res) => {
  let raw = ''; req.on('data', d => (raw += d)); req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/v1/models') return res.end('{"data":[{"id":"auto"}]}')
    const m = JSON.parse(raw).messages; if (JSON.stringify(m).includes('hiddentask')) slept++
    res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: `ANSWER ${m.at(-1).content}` } }] }))
  })
}).listen(31415, '127.0.0.1')
const dir = mkdtempSync(join(tmpdir(), 'wakeel-')), executablePath = process.argv[2]
const open = () => _electron.launch({ executablePath, args: process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [], env: { ...process.env, WAKEEL_DATA: dir }, timeout: 60_000 })
let app = await open(), w = await app.firstWindow()
w.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()) })
const press = n => w.getByRole('button', { name: n, exact: true }).click()
try {
  await w.getByLabel('اسمك').fill('Test'); await w.getByLabel('كلمة المرور', { exact: true }).fill('test-pass-2026'); await w.getByLabel('اكتبها تاني').fill('test-pass-2026'); await press('اعمل الحساب')
  await w.getByText('اربط النموذج الأول').click(); await w.getByText('FreeLLMAPI', { exact: true }).click(); await w.getByLabel('المفتاح').fill('k'); await press('التالي: اختيار النموذج'); await press('جرّب الاتصال واحفظ')
  console.log('ok  account and local model')
  await w.getByLabel('اكتب مهمة سريعة').fill('firsttask'); await press('ابعت المهمة'); await w.getByRole('button', { name: 'firsttask' }).click(); await w.getByText('ANSWER firsttask').waitFor(); console.log('ok  task runs')
  assert.equal(await w.evaluate(() => typeof require + typeof process), 'undefinedundefined'); assert.ok(await w.evaluate(() => fetch('https://example.com').then(() => false, () => true))); console.log('ok  screens have no system or internet access')
  await w.screenshot({ path: 'shot-desktop.png' })
  await w.evaluate(() => window.wakeel.call('POST', '/tasks', { id: '00000000-0000-7000-8000-000000000009', prompt: 'hiddentask', runAt: Date.now() + 4000 }))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  for (let i = 0; i < 100 && !slept; i++) await new Promise(r => setTimeout(r, 200))
  assert.equal(slept, 1); assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), false); console.log('ok  keeps working after the window is closed')
  await app.evaluate(({ app }) => app.quit()).catch(() => {}); await new Promise(r => setTimeout(r, 3000))
  app = await open(); w = await app.firstWindow(); await w.getByRole('button', { name: 'firsttask' }).waitFor(); console.log('ok  still signed in after a restart')
  await app.evaluate(({ app }) => app.quit()).catch(() => {}); await new Promise(r => setTimeout(r, 2000))
  const files = readdirSync(join(dir, 'data')); assert.ok(files.some(f => /^user-.*\.db$/.test(f)))
  for (const f of files) for (const s of ['SQLite format', 'firsttask', 'test-pass-2026']) assert.ok(!readFileSync(join(dir, 'data', f)).includes(s), `${s} in ${f}`)
  console.log('ok  data on disk is encrypted'); process.exit(0)
} catch (e) { console.log(e); await w.screenshot({ path: 'shot-desktop-fail.png' }).catch(() => {}); process.exit(1) }
