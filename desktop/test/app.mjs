// Drives the installed desktop app: create an account, connect a model on this computer, run a task, restart, check the file on disk.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

let slept = 0
createServer((req, res) => {
  let raw = ''; req.on('data', d => (raw += d)); req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/v1/models') return res.end('{"data":[{"id":"auto"}]}')
    const m = JSON.parse(raw).messages; if (JSON.stringify(m).includes('hiddentask')) slept++
    const done = m.filter(x => x.role === 'tool'), list = String(m[1]?.content).startsWith('do:') ? JSON.parse(m[1].content.slice(3)) : []
    if (done.length < list.length) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `c${done.length}`, type: 'function', function: { name: list[done.length][0], arguments: JSON.stringify(list[done.length][1]) } }] } }] }))
    if (list.length) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: done.map(x => x.content).join('\n') } }] }))
    res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: `ANSWER ${m.at(-1).content}` } }] }))
  })
}).listen(31415, '127.0.0.1')
const dir = mkdtempSync(join(tmpdir(), 'wakeel-')), executablePath = process.argv[2]
const args = [...process.argv.slice(3), '--remote-debugging-port=9333']
let app
// The shipped app refuses a debugger in its main process, so the test only talks to the window.
async function open() {
  app = spawn(executablePath, args, { env: { ...process.env, WAKEEL_DATA: dir }, stdio: 'inherit' })
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 500))
    const b = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null), page = b?.contexts()[0]?.pages()[0]
    if (page) return page
  }
  throw new Error('the window never opened')
}
const quit = async () => { app.kill(); await new Promise(r => setTimeout(r, 3000)) }
let w = await open()
w.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()) })
const press = n => w.getByRole('button', { name: n, exact: true }).click()
try {
  await w.getByLabel('اسمك').fill('Test'); await w.getByLabel('كلمة المرور', { exact: true }).fill('test-pass-2026'); await w.getByLabel('اكتبها تاني').fill('test-pass-2026'); await press('اعمل الحساب')
  await w.getByText('اربط النموذج الأول').click(); await w.getByText('FreeLLMAPI', { exact: true }).click(); await w.getByLabel('المفتاح').fill('k'); await press('التالي: اختيار النموذج'); await press('جرّب الاتصال واحفظ')
  console.log('ok  account and local model')
  await w.getByLabel('اكتب مهمة سريعة').fill('firsttask'); await press('ابعت المهمة'); await w.getByRole('button', { name: 'firsttask' }).click(); await w.getByText('ANSWER firsttask').waitFor(); console.log('ok  task runs')
  assert.equal(await w.evaluate(() => typeof require + typeof globalThis.process?.versions?.node), 'undefinedundefined'); assert.ok(await w.evaluate(() => fetch('https://example.com').then(() => false, () => true))); console.log('ok  screens have no system or internet access')
  await w.screenshot({ path: 'shot-desktop.png' })
  const work = JSON.stringify([['run_code', { code: 'console.log(6*7); return [1,2].map(x=>x*2)' }], ['run_code', { code: "return await fetch('https://example.com').then(()=>'NET','x').catch(()=>'no net') + ' ' + typeof require + ' ' + typeof document + ' ' + (()=>{try{importScripts('https://example.com/a.js');return 'NET'}catch{return 'no scripts'}})()" }], ['run_code', { code: 'for(;;);' }], ['make_document', { name: 'r.pdf', content: '# تقرير\n\nنص **مهم**\n\n| أ | ب |\n|---|---|\n| 1 | 2 |\n' + 'سطر طويل للتجربة. '.repeat(900) }], ['read_file', { name: 'r.pdf' }], ['device_health', {}]])
  const made = await w.evaluate(async work => {
    const id = '00000000-0000-7000-8000-000000000008', call = async (...a) => (await window.wakeel.call(...a)).value; await call('POST', '/tasks', { id, prompt: `do:${work}` })
    for (let i = 0; i < 150; i++) { const d = await call('GET', `/tasks/${id}`); if (['done', 'failed'].includes(d.status)) return { text: d.runs[0].result ?? d.runs[0].error, pdf: d.files[0] && Array.from((await call('GET', `/files/${d.files[0].id}`)).data) }; await new Promise(r => setTimeout(r, 200)) }
  }, work)
  assert.match(made.text, /42[\s\S]*no net undefined undefined no scripts[\s\S]*more than 8 seconds/, made.text); assert.ok(!made.text.includes('NET')); console.log('ok  runs code sealed from the internet, the system and endless loops')
  writeFileSync('shot-report.pdf', Buffer.from(made.pdf)); assert.equal(Buffer.from(made.pdf.slice(0, 5)).toString(), '%PDF-'); assert.ok(made.pdf.length > 5000); console.log('ok  PDF with Arabic text', made.pdf.length)
  await w.evaluate(() => window.wakeel.call('POST', '/tasks', { id: '00000000-0000-7000-8000-000000000009', prompt: 'hiddentask', runAt: Date.now() + 4000 }))
  // On Windows this sends the same message as the X button.
  if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(app.pid)]); else await w.evaluate(() => { setTimeout(() => window.close()) })
  for (let i = 0; i < 100 && !slept; i++) await new Promise(r => setTimeout(r, 200))
  assert.equal(slept, 1); if (process.platform === 'win32') assert.equal(execFileSync('powershell', ['-Command', `(Get-Process -Id ${app.pid}).MainWindowHandle`]).toString().trim(), '0'); console.log('ok  keeps working after the window is closed')
  await quit(); w = await open(); await w.getByRole('button', { name: 'firsttask' }).waitFor(); console.log('ok  still signed in after a restart')
  await quit()
  const files = readdirSync(join(dir, 'data')); assert.ok(files.some(f => /^user-.*\.db$/.test(f)))
  for (const f of files) for (const s of ['SQLite format', 'firsttask', 'test-pass-2026']) assert.ok(!readFileSync(join(dir, 'data', f)).includes(s), `${s} in ${f}`)
  console.log('ok  data on disk is encrypted'); app.kill(); process.exit(0)
} catch (e) { console.log(e); await w.screenshot({ path: 'shot-desktop-fail.png' }).catch(() => {}); app.kill(); process.exit(1) }
