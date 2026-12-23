// Drives the installed desktop app: create an account, connect a model on this computer, run a task, restart, check the file on disk.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

let slept = 0, finish
const roles = []
const RICH = '## الخلاصة\n**أنسب اختيار** في حدود الميزانية هو الموديل الأول. المصدر: https://www.pcmag.com/picks/the-best-laptops\n\n| الموديل | الرام | السعر |\n|---|---|---|\n| ThinkPad E14 | 16 GB | 38,500 |\n| IdeaPad 5 | 16 GB | 34,900 |\n\n### ليه؟\n- **الشاشة** أوضح في الشمس\n- البطارية بتكمل 11 ساعة\n1. اشتري من موزع معتمد\n2. راجع الضمان\n\n```\nconsole.log("ok")\n```'
const COURSE = { title: 'Excel', learner: 'مبتدئ، 5 ساعات في الأسبوع', lessons: ['الجداول والمعادلات الأساسية', 'الدوال: SUM وIF وXLOOKUP', 'الجداول المحورية', 'الرسوم البيانية'].map(title => ({ title, aim: 'تقدر تعمل كشف مصاريف وتحسب إجمالياته بنفسك.', sources: [] })) }
const QUIZ = { lesson: 1, questions: ['إيه اللي بيبدأ بيه أي معادلة؟', 'إزاي تثبّت خلية جوه المعادلة؟', 'تجمع العمود من A1 لـ A9 إزاي؟'].map((q, i) => ({ q, options: [['=', '#', '@'], ['$A$1', 'A1!', '(A1)'], ['=SUM(A1:A9)', '=A1+A9', 'SUM A1-A9']][i], answer: 0, why: 'Excel بيقرا الخلية كمعادلة لما تبدأ بعلامة يساوي.' })) }
const GADGET = { title: 'حاسبة القسط', description: 'القسط الشهري من المبلغ والمدة', kind: 'code', inputs: [{ k: 'amount', label: 'المبلغ', type: 'number', sample: 12000 }, { k: 'months', label: 'عدد الشهور', type: 'number', sample: 12 }], body: 'return `القسط: **${input.amount / input.months}** جنيه`' }
createServer((req, res) => {
  let raw = ''; req.on('data', d => (raw += d)); req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/v1/models') return res.end('{"data":[{"id":"auto"}]}')
    const m = JSON.parse(raw).messages; roles.push(String(m[0]?.content)); if (JSON.stringify(m).includes('hiddentask')) slept++
    const done = m.filter(x => x.role === 'tool'), asked = String(m.findLast(x => x.role === 'user')?.content), list = asked.startsWith('عايز أتعلم') ? [['set_lessons', COURSE]] : asked.startsWith('اشرحلي الدرس') ? [['make_quiz', QUIZ]] : String(m[1]?.content).startsWith('do:') ? JSON.parse(m[1].content.slice(3)) : []
    if (done.length < list.length) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `c${done.length}`, type: 'function', function: { name: list[done.length][0], arguments: JSON.stringify(list[done.length][1]).replace('$URL', String(done.at(-1)?.content).match(/https?:\/\/[^\s"]+/)?.[0] ?? 'none') } }] } }] }))
    if (JSON.stringify(m).includes('حاسبة قسط شهري')) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: JSON.stringify(GADGET) } }] }))
    if (m.at(-1).content === 'holdtask') { finish = () => res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: 'ANSWER holdtask' } }] })); return }
    if (String(m.at(-1).content).includes('أفضل لابتوب')) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: RICH } }] }))
    if (list.length) return res.end(JSON.stringify({ model: 'auto', choices: [{ message: { role: 'assistant', content: done.map(x => x.content).join('\n') } }] }))
    if (JSON.parse(raw).stream && m.at(-1).content === 'liveturn') {
      const piece = content => res.write(`data: ${JSON.stringify({ model: 'auto', choices: [{ delta: { content } }] })}\n\n`)
      res.setHeader('content-type', 'text/event-stream'); piece('أول الكلام'); finish = () => { piece(' وآخره'); res.end('data: [DONE]\n\n') }; return
    }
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
const press = n => w.getByRole('button', { name: n, exact: true }).filter({ visible: true }).last().click()
try {
  await w.getByLabel('اسمك').fill('Test'); await w.getByLabel('كلمة المرور', { exact: true }).fill('test-pass-2026'); await w.getByLabel('اكتبها تاني').fill('test-pass-2026'); await press('اعمل الحساب')
  // No key yet: plain requests are done by fixed rules.
  await press('الأدوات'); await w.getByRole('button', { name: 'من غير إنترنت', exact: true }).filter({ visible: true }).last().click(); await w.getByLabel('الأمر', { exact: true }).fill('فكرني بكرة 9 الصبح أكلم أحمد'); await w.waitForTimeout(800); await w.screenshot({ path: 'shot-offline.png' }); await press('نفّذ'); await w.getByText(/اتسجل: .*09:00/).waitFor(); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-plain.png' }); console.log('ok  a reminder in plain words with no key')
  for (let i = 0; i < 8 && !await w.getByRole('button', { name: 'المهام', exact: true }).filter({ visible: true }).count(); i++) { await w.getByRole('button', { name: 'رجوع' }).filter({ visible: true }).last().click(); await w.waitForTimeout(700) } await press('المهام')
  await w.getByText('اربط النموذج الأول').click(); await w.getByText('FreeLLMAPI', { exact: true }).click(); await w.getByLabel('المفتاح').fill('k'); await press('جرّب الاتصال واحفظ')
  console.log('ok  account and local model')
  await w.getByLabel('اكتب مهمة سريعة').fill('firsttask'); await press('ابعت المهمة'); await w.getByRole('button', { name: 'firsttask', exact: true }).click(); await w.getByText('ANSWER firsttask').waitFor(); console.log('ok  task runs')
  assert.equal(await w.evaluate(() => typeof require + typeof globalThis.process?.versions?.node), 'undefinedundefined'); assert.ok(await w.evaluate(() => fetch('https://example.com').then(() => false, () => true))); console.log('ok  screens have no system or internet access')
  await w.screenshot({ path: 'shot-desktop.png' })
  await w.getByRole('button', { name: 'رجوع' }).click(); await w.getByLabel('اكتب مهمة سريعة').fill('أفضل لابتوب للبرمجة'); await press('ابعت المهمة'); await w.getByRole('button', { name: 'أفضل لابتوب للبرمجة', exact: true }).click(); await w.getByText('ThinkPad E14').waitFor(); await w.getByText('الخلاصة', { exact: true }).waitFor()
  await w.screenshot({ path: 'shot-result.png' }); await w.getByRole('button', { name: 'رجوع' }).click(); await w.getByLabel('اكتب مهمة سريعة').waitFor(); await w.waitForTimeout(600); await w.screenshot({ path: 'shot-home.png' })
  await press('الإعدادات'); await w.getByText('مفاتيح النماذج').waitFor(); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-settings.png' }); await press('إضافة مفتاح'); await w.getByLabel('المفتاح').fill('sk-or-v1-x'); await w.getByText('50 طلب مجاني').waitFor(); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-provider.png' }); await w.getByRole('button', { name: 'رجوع' }).click(); await press('المهام'); console.log('ok  side menu, formatted result, key recognised')
  await press('الشات'); await press('محادثة جديدة'); await w.getByLabel('اكتب رسالتك').fill('hello chat'); await w.getByLabel('اكتب رسالتك').press('Enter'); await w.getByText('ANSWER hello chat').waitFor()
  await w.getByLabel('اكتب رسالتك').fill('liveturn'); await press('ابعت الرسالة'); await w.getByText('أول الكلام', { exact: true }).waitFor(); finish(); await w.getByText('أول الكلام وآخره').waitFor(); await w.getByRole('button', { name: 'مشاركة' }).waitFor(); console.log('ok  the answer shows while it is written')
  await w.getByLabel('اكتب رسالتك').fill('أفضل لابتوب للبرمجة'); await press('ابعت الرسالة'); await w.getByText('ThinkPad E14').waitFor(); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-chat.png' })
  await w.getByRole('button', { name: 'رجوع' }).click(); await w.getByRole('button', { name: 'hello chat', exact: true }).waitFor(); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-chats.png' })
  await press('اتعلم حاجة جديدة'); await w.getByLabel('عايز تتعلم إيه؟ أي مهارة').fill('Excel'); await w.waitForTimeout(500); await w.screenshot({ path: 'shot-learn.png' }); await press('ابدأ الكورس')
  const back = () => w.getByRole('button', { name: 'رجوع' }).filter({ visible: true }).last().click(), seen = n => w.getByRole('button', { name: n, exact: true }).filter({ visible: true }).last(), shot = async n => { await w.waitForTimeout(600); await w.screenshot({ path: `shot-${n}.png` }) }
  await seen('افتح الكورس').click(); await seen('ابدأ الدرس').waitFor(); await shot('course'); await seen('ابدأ الدرس').click(); await seen('اختبر نفسك في الدرس').click()
  for (const o of ['=', '$A$1', '=A1+A9']) await w.getByRole('radio', { name: o, exact: true }).click(); await press('صحّح'); await w.getByText('67%', { exact: true }).filter({ visible: true }).first().waitFor(); await shot('quiz'); await seen('صفحة الكورس').click(); await w.getByText('67%', { exact: true }).filter({ visible: true }).first().waitFor(); await shot('course-after'); console.log('ok  a course, its lesson and a marked quiz')
  for (let i = 0; i < 8 && !await seen('أخبار كل يوم').count(); i++) { await back(); await w.waitForTimeout(700) } await w.getByRole('button', { name: 'أخبار كل يوم', exact: true }).filter({ visible: true }).first().click(); await w.getByLabel('الموضوع', { exact: true }).fill('الذكاء الاصطناعي، AI'); await shot('news'); console.log('ok  daily news screen'); await back()
  // The hub and the screens behind it.
  await seen('اتعلم حاجة جديدة').click(); await w.getByText('مدرس لغات', { exact: true }).filter({ visible: true }).waitFor(); await shot('hub')
  await seen('كروت المراجعة').click(); await shot('cards'); await back(); await seen('تقدمك').click(); await w.getByText('هدفك اليومي').waitFor(); await w.getByRole('radio', { name: /10 نقط/ }).click(); await shot('progress'); await back()
  await seen('مكتبتي').click(); await w.getByLabel('دوّر في كل اللي اتكتب').waitFor(); await shot('library'); await back(); console.log('ok  progress, cards and library')
  await seen('مدرس لغات').click(); await w.getByRole('radio', { name: 'مطعم', exact: true }).click(); await w.getByRole('radio', { name: 'كتابة', exact: true }).click(); await shot('tutor'); await press('ابدأ المحادثة'); await w.getByText(/ANSWER يلا نتكلم/).waitFor(); assert.match(roles.at(-1), /مدرس محادثة الإنجليزية[\s\S]*مطعم/); console.log('ok  language tutor keeps its instructions')
  await seen('محادثة صوتية').click(); await w.getByText('المايك مقفول أو مش موجود').waitFor(); await shot('call'); await w.getByRole('button', { name: 'اقفل المكالمة' }).waitFor({ state: 'detached' }); console.log('ok  a voice conversation without a microphone ends and says why')
  for (let i = 0; i < 8 && !await seen('الإعدادات').count(); i++) { await back(); await w.waitForTimeout(700) } await seen('الإعدادات').click(); await seen('مزامنة الموبايل والكمبيوتر').click(); await seen('اعرض كود الربط').click(); await w.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/).waitFor(); await shot('sync')
  const code = await w.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/).textContent(); execFileSync('node', ['out/peer.mjs', code, 'firsttask'], { stdio: 'inherit', timeout: 90_000 }); await w.getByText(/مربوط بـ/).waitFor(); await shot('synced'); await back(); await seen('المواعيد').click(); await w.getByText('frompc').first().waitFor(); console.log('ok  syncs with another device, both ways'); await seen('المهام').click(); await w.waitForTimeout(500)
  await seen('الأدوات').click(); await w.getByRole('button', { name: 'فريق الوكلاء', exact: true }).filter({ visible: true }).first().click(); await press('المبرمج'); await w.getByLabel('اسم الوكيل').waitFor(); await press('حفظ'); await w.getByText('تعليماته الدائمة').waitFor({ state: 'detached' }); await w.waitForTimeout(600); await w.screenshot({ path: 'shot-agents.png' }); await w.getByRole('button', { name: 'رجوع' }).click(); await press('المهام'); console.log('ok  chat keeps a conversation, learning plan starts one')
  // Files, the day and what it remembers.
  await w.evaluate(async () => { await window.wakeel.call('POST', '/files', { name: 'sales.csv', data: new TextEncoder().encode('city,amount\nCairo,10\nGiza,5\nCairo,7\n') }); await window.wakeel.call('POST', '/memories', { id: '00000000-0000-7000-8000-000000000011', text: 'بحب الردود قصيرة' }) }); await w.waitForTimeout(5000) // past the time a screen trusts what it has
  await seen('ملفاتي').click(); await seen('اعمل حاجة بـ sales.csv').click(); await seen('حلله وارسمه').waitFor(); await shot('files'); await w.getByLabel('اسأل ملفاتك').fill('مبيعات القاهرة'); await press('هات الإجابة بمكانها'); await w.getByText(/ANSWER دوّر في ملفاتي/).waitFor()
  for (let i = 0; i < 8 && !await seen('المواعيد').count(); i++) { await back(); await w.waitForTimeout(700) } await seen('المواعيد').click(); await w.getByLabel('عايز تعمل إيه؟').fill('مذاكرة وجيم'); await shot('plan'); await seen('الإعدادات').click(); await seen('ذاكرتك').click(); await w.getByText('بحب الردود قصيرة').waitFor(); await seen('تعديل').click(); await w.getByLabel('المعلومة').fill('بحب الردود المفصلة'); await press('احفظ'); await w.getByText('بحب الردود المفصلة').waitFor(); await shot('memory'); await seen('انسى').click(); await w.getByText('لسه مش فاكر حاجة').waitFor(); await back(); await seen('المهام').click(); await w.waitForTimeout(500); console.log('ok  asks the files, plans the day, edits what it remembers')
  // The agents and tools, from the one screen that lists them all.
  const home = async () => { for (let i = 0; i < 8 && !await seen('الشات').count(); i++) { await back(); await w.waitForTimeout(700) } await seen('الشات').click() }, tool = async n => { await home(); await seen('الأدوات').click(); await w.waitForTimeout(500); await seen(n).click(); await w.waitForTimeout(700) }
  await home(); await seen('كل الأدوات').click(); await w.getByLabel('دوّر على أداة').waitFor(); await shot('tools'); await w.getByLabel('دوّر على أداة').fill('الفاتوره'); await seen('تقدمي').waitFor({ state: 'detached' }); await seen('قوالب ملفات').waitFor(); await shot('tools-find'); await w.getByLabel('دوّر على أداة').fill(''); await seen('تقدمي').waitFor(); console.log('ok  every tool on one screen, with search')
  await tool('ابحث في النت'); await w.getByLabel('الموضوع', { exact: true }).fill('القهوة المختصة'); await shot('research'); await press('ابدأ البحث'); await w.getByText(/ANSWER ابحث في النت كله عن: القهوة/).waitFor()
  await tool('مهام متسلسلة'); await w.getByRole('radio', { name: 'أخبار وملف PDF', exact: true }).click(); await press('ضيف خطوة'); await w.getByLabel('الخطوة 4', { exact: true }).fill('ابعته لي'); await shot('flow'); await press('احفظ السلسلة'); await w.getByText('أخبار وملف PDF (1 من 4)').filter({ visible: true }).first().waitFor(); await shot('flow-saved')
  await tool('وكيل الشغل'); await w.getByLabel('الوظيفة اللي عايزها', { exact: true }).fill('محاسب'); await shot('job'); await seen('اعمل سيرة ذاتية').click(); await w.getByText(/ANSWER اعمل لي سيرة ذاتية/).waitFor(); assert.match(roles.at(-1), /خبير توظيف[\s\S]*محاسب[\s\S]*ما تكتبش أي خبرة/)
  await tool('وكيل الشغل'); await w.waitForFunction(() => [...document.querySelectorAll('input')].some(x => x.value === 'محاسب'))
  await tool('وكيل المحتوى'); await w.getByRole('radio', { name: 'فيديو قصير', exact: true }).click(); await w.getByLabel('الموضوع', { exact: true }).fill('عرض الجمعة'); await shot('content'); await press('اكتب'); await w.getByText(/ANSWER اكتب واحد: سكريبت/).waitFor()
  await home(); await seen('الإعدادات').click(); await seen('موديل من غير نت على الكمبيوتر').click(); await w.getByText('أول خطوة: برنامج Ollama').waitFor(); await shot('local'); console.log('ok  research, chains, job, content and local model screens'); await home()
  // Files and designs from the person's own words, a tool made from a description, and how far a task is.
  await tool('اعمل ملف أو صورة'); await w.getByLabel('كلامك أو الموضوع').fill('خطة إطلاق المتجر\n\nالخطوات\n- نختار المورد\n- نجهز الصور'); await w.getByRole('radio', { name: 'أزرق', exact: true }).click(); await shot('make'); const calls = roles.length; await press('نسّق كلامي'); await seen('افتح خطة إطلاق المتجر.pdf').waitFor()
  await w.getByRole('radio', { name: 'بوستر أو بوست', exact: true }).click(); await w.getByLabel('كلامك أو الموضوع').fill('عرض الجمعة على القهوة\nخصم 20% طول اليوم\n- توصيل مجاني\n- واي فاي'); await press('نسّق كلامي'); await w.getByRole('button', { name: /^افتح .*\.png$/ }).filter({ visible: true }).first().waitFor(); await shot('make-design'); assert.equal(roles.length, calls); console.log('ok  a file and a poster from plain words, no model asked')
  await tool('أدواتي الخاصة'); await w.getByLabel('عايز أداة تعمل إيه؟').fill('حاسبة قسط شهري: المبلغ والمدة'); await press('اعملها'); await w.getByText(/القسط: 1000 جنيه|1000/).first().waitFor(); await press('احفظ الأداة'); await press('كل أدواتي'); await w.getByRole('button', { name: 'حاسبة القسط', exact: true }).filter({ visible: true }).first().click(); await w.getByLabel('المبلغ', { exact: true }).fill('24000'); await w.getByLabel('عدد الشهور').fill('10'); await press('شغّل'); await w.getByText(/2400/).filter({ visible: true }).first().waitFor(); await shot('gadget'); console.log('ok  a tool made from a description, saved and run')
  await home(); await seen('المهام').click(); await w.getByLabel('اكتب مهمة سريعة').fill('holdtask'); await press('ابعت المهمة'); await w.getByRole('progressbar').filter({ visible: true }).first().waitFor(); await seen('holdtask').click(); await w.getByRole('progressbar').filter({ visible: true }).first().waitFor(); await shot('working'); finish(); await w.getByText('ANSWER holdtask').waitFor(); await w.getByRole('progressbar').filter({ visible: true }).waitFor({ state: 'detached' }); await home(); console.log('ok  progress shows while a task runs and goes when it ends')
  // A narrow window has the phone's menu.
  await w.setViewportSize({ width: 420, height: 860 }); await w.waitForTimeout(800); await press('القائمة'); await seen('اقفل القائمة').waitFor(); await shot('menu'); await seen('اقفل القائمة').click(); await w.getByRole('button', { name: 'اقفل القائمة' }).waitFor({ state: 'detached' }); await press('القائمة'); await seen('كل الأدوات').click(); await w.getByLabel('دوّر على أداة').waitFor(); await w.setViewportSize({ width: 1280, height: 860 }); await w.waitForTimeout(800); console.log('ok  the side menu on a narrow window')
  // Tools that need no model.
  await tool('أدوات PDF'); await w.getByRole('radio', { name: 'تحويل', exact: true }).click(); await w.waitForTimeout(500); await seen('sales.csv').click(); await seen('حوّله').click(); await seen('افتح sales.pdf').waitFor(); await shot('pdf'); await back(); await w.waitForTimeout(700)
  await tool('من غير إنترنت'); await seen('تحليل جدول').click(); await seen('sales.csv').click(); await seen('احسب وارسم').click(); await seen('افتح chart.png').waitFor(); await w.getByText('مجموع amount').first().waitFor(); await shot('table'); await back(); await w.waitForTimeout(700); await back(); await w.waitForTimeout(700)
  await tool('قوالب ملفات'); await seen('فاتورة').click(); await w.getByLabel('من (اسمك أو شركتك)').fill('استوديو النور'); await w.getByLabel('إلى (العميل)').fill('شركة الأمل'); await w.getByLabel('البنود: كل بند في سطر').fill('تصميم شعار، 1، 1,500\nكارت شخصي، 200، 2'); await w.getByLabel('الضريبة % (اختياري)').fill('14'); await seen('اعمل الملف').click(); await seen('افتح فاتورة شركة الأمل.pdf').waitFor(); await shot('template')
  writeFileSync('shot-invoice.pdf', Buffer.from(await w.evaluate(async () => { const f = (await window.wakeel.call('GET', '/files')).value.find(z => z.name.startsWith('فاتورة')); return Array.from((await window.wakeel.call('GET', `/files/${f.id}`)).value.data) }))); console.log('ok  PDF, table and template screens without a model'); await home()
  if (process.env.LIVE) {
    // The shipped app on the real internet, through its own tools.
    const web = await w.evaluate(async work => { const id = '00000000-0000-7000-8000-000000000007', call = async (...a) => (await window.wakeel.call(...a)).value; await call('POST', '/tasks', { id, prompt: `do:${work}` }); for (let i = 0; i < 300; i++) { const d = await call('GET', `/tasks/${id}`); if (['done', 'failed'].includes(d.status)) return d.steps.filter(s => s.kind === 'tool').map(s => ({ name: s.name, status: s.status, out: s.output })); await new Promise(r => setTimeout(r, 300)) } }, JSON.stringify([['web_search', { query: 'سعر الدولار في مصر اليوم' }], ['read_page', { url: '$URL' }]]))
    for (const s of web) console.log(`live ${s.name} ${s.status}: ${s.out.slice(0, 700).replace(/\s+/g, ' ')}`)
    assert.equal(web[0].status, 'done'); console.log('ok  real web search from the installed app')
  }
  const work = JSON.stringify([['run_code', { code: 'console.log(6*7); return [1,2].map(x=>x*2)' }], ['run_code', { code: "return await fetch('https://example.com').then(()=>'NET','x').catch(()=>'no net') + ' ' + typeof require + ' ' + typeof document + ' ' + (()=>{try{importScripts('https://example.com/a.js');return 'NET'}catch{return 'no scripts'}})()" }], ['run_code', { code: 'for(;;);' }], ['make_document', { name: 'r.pdf', content: '# تقرير\n\nنص **مهم**\n\n| أ | ب |\n|---|---|\n| 1 | 2 |\n' + 'سطر طويل للتجربة. '.repeat(500) }], ['read_file', { name: 'r.pdf' }], ['device_health', {}], ['make_document', { name: 'k.pdf', content: 'filler text. '.repeat(500) + '\n\nKilimanjaro budget 777' }], ['search_files', { query: 'Kilimanjaro budget' }], ['analyze_table', { file: 'sales.csv', group_by: 'city', value: 'amount', chart: 'bar' }]])
  const made = await w.evaluate(async work => {
    const id = '00000000-0000-7000-8000-000000000008', call = async (...a) => (await window.wakeel.call(...a)).value; await call('POST', '/tasks', { id, prompt: `do:${work}` })
    for (let i = 0; i < 150; i++) { const d = await call('GET', `/tasks/${id}`); if (['done', 'failed'].includes(d.status)) return { text: d.runs[0].result ?? d.runs[0].error, pdf: d.files[0] && Array.from((await call('GET', `/files/${d.files[0].id}`)).data) }; await new Promise(r => setTimeout(r, 200)) }
  }, work)
  assert.match(made.text, /42[\s\S]*no net undefined undefined no scripts[\s\S]*more than 8 seconds/, made.text); assert.ok(!made.text.includes('NET')); console.log('ok  runs code sealed from the internet, the system and endless loops')
  assert.match(made.text, /k\.pdf، صفحة [2-9]\][\s\S]*777/); assert.match(made.text, /Cairo \| 17 \| 2/); assert.match(made.text, /chart\.png/); console.log('ok  finds a page in a PDF, computes a table and draws it')
  writeFileSync('shot-report.pdf', Buffer.from(made.pdf)); assert.equal(Buffer.from(made.pdf.slice(0, 5)).toString(), '%PDF-'); assert.ok(made.pdf.length > 5000); console.log('ok  PDF with Arabic text', made.pdf.length)
  await w.evaluate(() => window.wakeel.call('POST', '/tasks', { id: '00000000-0000-7000-8000-000000000009', prompt: 'hiddentask', runAt: Date.now() + 4000 }))
  // On Windows this sends the same message as the X button.
  if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(app.pid)]); else await w.evaluate(() => { setTimeout(() => window.close()) })
  for (let i = 0; i < 100 && !slept; i++) await new Promise(r => setTimeout(r, 200))
  assert.equal(slept, 1); if (process.platform === 'win32') assert.equal(execFileSync('powershell', ['-Command', `(Get-Process -Id ${app.pid}).MainWindowHandle`]).toString().trim(), '0'); console.log('ok  keeps working after the window is closed')
  await quit(); w = await open(); await w.getByRole('button', { name: 'firsttask', exact: true }).waitFor(); console.log('ok  still signed in after a restart')
  await quit()
  const files = readdirSync(join(dir, 'data')); assert.ok(files.some(f => /^user-.*\.db$/.test(f)))
  for (const f of files) for (const s of ['SQLite format', 'firsttask', 'test-pass-2026']) assert.ok(!readFileSync(join(dir, 'data', f)).includes(s), `${s} in ${f}`)
  console.log('ok  data on disk is encrypted'); app.kill(); process.exit(0)
} catch (e) { console.log(e); await w.screenshot({ path: 'shot-desktop-fail.png' }).catch(() => {}); app.kill(); process.exit(1) }
