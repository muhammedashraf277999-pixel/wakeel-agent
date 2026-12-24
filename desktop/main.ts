import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, powerSaveBlocker, protocol, safeStorage, shell, Tray } from 'electron'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { basename, join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createEngine } from '../mobile/engine'
import { ApiError } from '../mobile/engine/platform'
import { folder, nodePlatform } from './platform'

const web = join(__dirname, '../web'), ORIGIN = 'app://wakeel', hidden = process.argv.includes('--hidden')
let win: BrowserWindow | null = null, tray: Tray | null = null, quitting = false

if (process.env.WAKEEL_DATA) app.setPath('userData', process.env.WAKEEL_DATA) // used by the automatic test
if (!app.requestSingleInstanceLock()) app.exit()
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function show() {
  if (win) { win.show(); return win.focus() }
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 560, show: false, title: 'وكيلي', icon: join(web, 'icon.png'), autoHideMenuBar: true, backgroundColor: '#080C0B',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  })
  win.once('ready-to-show', () => win?.show())
  win.on('close', e => { if (!quitting) { e.preventDefault(); win?.hide() } }) // keeps working next to the clock
  win.on('closed', () => { win = null })
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault() })
  win.loadURL(`${ORIGIN}/`)
}

/** A hidden page with no network at all, gone when the work is done. */
async function sealed<T>(html: string, limit: number, fn: (w: BrowserWindow) => Promise<T>, keep = false): Promise<T> {
  const w = new BrowserWindow({ show: false, width: 800, height: 1100, webPreferences: { partition: keep ? 'persist:ear' : randomUUID(), sandbox: true, contextIsolation: true, nodeIntegration: false, webgl: false, backgroundThrottling: false } }), s = w.webContents.session
  s.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(data|blob):|^app:\/\/page\/$/.test(d.url) }))
  s.setPermissionRequestHandler((_w, _p, cb) => cb(false)); w.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault())
  try {
    await s.setProxy({ proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' })
    // An address of its own, which counts as secure, so the page may encode video. It answers with this page only.
    if (keep) s.protocol.unhandle('app')
    s.protocol.handle('app', () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
    await w.loadURL('app://page/')
    return await Promise.race([fn(w), new Promise<never>((_, no) => { setTimeout(() => no(new Error('أخد وقت طويل')), limit); w.webContents.on('render-process-gone', () => no(new Error('استهلك ذاكرة كبيرة واتوقف'))) })])
  } finally { w.destroy() }
}

app.on('second-instance', show)
app.on('before-quit', () => { quitting = true })
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  app.setAppUserModelId('app.wakeel.desktop')
  if (!safeStorage.isEncryptionAvailable()) throw new Error('The system credential store is not available')
  const engine = createEngine({ ...nodePlatform(join(app.getPath('userData'), 'data'), {
    encrypt: s => safeStorage.encryptString(s).toString('base64'), decrypt: s => safeStorage.decryptString(Buffer.from(s, 'base64')),
  }, (title, body) => { const n = new Notification({ title, body }); n.on('click', show); n.show() }),
    runPage: (html, script, seconds = 15, keep) => sealed(html, seconds * 1000, async w => String(await w.webContents.executeJavaScript(script)), keep),
    pdf: html => sealed(html, 60_000, async w => new Uint8Array(await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }))),
    folder: { ...folder, pick: async () => { const o = { properties: ['openDirectory' as const] }, r = win ? await dialog.showOpenDialog(win, o) : await dialog.showOpenDialog(o); return r.canceled ? null : { root: r.filePaths[0], name: basename(r.filePaths[0]) || r.filePaths[0] } } },
  })

  const s = (await import('electron')).session.defaultSession
  // The microphone, and only for this app's own screens.
  s.setPermissionRequestHandler((w, p, cb, d) => cb(p === 'media' && w.getURL().startsWith(`${ORIGIN}/`) && (d as { mediaTypes?: string[] }).mediaTypes?.every(m => m === 'audio') === true))
  protocol.handle('app', async req => {
    const file = normalize(join(web, decodeURIComponent(new URL(req.url).pathname)))
    const real = file.startsWith(web + sep) && existsSync(file) && !file.endsWith(sep) ? file : join(web, 'index.html')
    const r = await net.fetch(pathToFileURL(real).toString()), headers = new Headers(r.headers)
    // The screens talk only to this app; nothing shown on them can reach the internet.
    headers.set('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    return new Response(r.body, { headers })
  })
  ipcMain.handle('call', async (e, method: unknown, path: unknown, body: unknown) => {
    if (!e.senderFrame?.url.startsWith(`${ORIGIN}/`)) return { status: 403, error: 'forbidden' }
    try { return { value: await engine.call(String(method), String(path), body) } } catch (x) { return x instanceof ApiError ? { status: x.status, error: x.message } : { status: 500, error: 'error' } }
  })
  await engine.call('POST', '/restore').catch(() => null)

  // The screen may turn off, but the computer does not fall asleep by itself while someone is signed in and it is plugged in.
  let awake = -1
  const power = async () => {
    const on = !powerMonitor.isOnBatteryPower() && !!(await engine.call('GET', '/accounts')).current
    if (on && awake < 0) awake = powerSaveBlocker.start('prevent-app-suspension')
    if (!on && awake >= 0) { powerSaveBlocker.stop(awake); awake = -1 }
  }
  setInterval(() => power().catch(() => {}), 30_000); power().catch(() => {})

  if (app.isPackaged && !process.env.WAKEEL_DATA) app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] })
  tray = new Tray(nativeImage.createFromPath(join(web, 'icon.png')).resize({ width: 32, height: 32 }))
  tray.setToolTip('وكيلي شغال')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'افتح وكيلي', click: show }, { type: 'separator' }, { label: 'اقفل خالص', click: () => app.quit() }]))
  tray.on('click', show)
  if (!hidden) show()
}).catch(e => { console.error(e instanceof Error ? e.message : 'start failed'); app.exit(1) })
