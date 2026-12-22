"""Drives the release build on an emulator: sign in, read data, go offline, queue a task, restart. Needs root adb."""
import json, re, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP = 'app.wakeel.mobile'
created, up = [], True
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self):
        if not up: self.connection.close(); return
        body = self.rfile.read(int(self.headers.get('content-length') or 0))
        p = self.path.split('?')[0]
        if p == '/api/tasks' and self.command == 'POST': created.append(json.loads(body))
        out = {'/api/auth/login': {'access': 'a', 'refresh': 'refresh-1'}, '/api/auth/refresh': {'access': 'a', 'refresh': 'refresh-2'},
               '/api/me': {'name': 'Test', 'email': 'a@b.co', 'ready': True, 'telegram': {'available': False, 'linked': False}},
               '/api/tasks': [{'id': '1', 'title': 'SAVEDTASK', 'status': 'done', 'cron': None, 'next_run_at': None, 'last_run_at': '2026-01-01T00:00:00Z', 'agent': 'x'}] if self.command == 'GET' else {}}.get(p, [])
        data = json.dumps(out).encode()
        self.send_response(200); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = reply
threading.Thread(target=ThreadingHTTPServer(('0.0.0.0', 3097), H).serve_forever, daemon=True).start()

def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120)
    return r.stdout if raw else r.stdout.decode(errors='replace')
def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    return re.findall(r'text="([^"]*)"[^>]*?class="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', adb('shell', 'cat', '/sdcard/ui.xml'))
def find(label, edit=False, wait=40):
    end = time.time() + wait
    while time.time() < end:
        for t, cls, desc, *b in nodes():
            if (label in (t, desc) or (not edit and label in t)) and (not edit or 'EditText' in cls):
                x1, y1, x2, y2 = map(int, b); return (x1 + x2) // 2, (y1 + y2) // 2
        time.sleep(1)
    shot('fail'); print(adb('logcat', '-d', '-t', '300', '*:E')[-6000:]); print([n[:3] for n in nodes()]); sys.exit(f'not found: {label}')
def tap(label, **k): x, y = find(label, **k); adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(1)
def type_in(label, text): tap(label, edit=True); adb('shell', 'input', 'text', text); adb('shell', 'input', 'keyevent', '111'); time.sleep(1)
def shot(name): open(f'shot-{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def launch(): adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')

print(adb('install', '-r', sys.argv[1])); adb('logcat', '-c'); launch()
find('دخول', wait=90); shot('login'); print('ok  app starts')
type_in('عنوان السيرفر', 'http://10.0.2.2:3097'); type_in('الإيميل', 'a@b.co'); type_in('كلمة المرور', 'password1234'); type_in('كود التحقق', '123456')
tap('دخول'); find('SAVEDTASK'); shot('tasks'); print('ok  sign in and task list')
time.sleep(3); up = False
adb('shell', 'am', 'force-stop', APP); launch(); find('SAVEDTASK', wait=90); print('ok  saved tasks open without a connection after a restart')
tap('مهمة جديدة'); type_in('عايز الوكيل يعمل إيه؟', 'offlinetask'); tap('نفّذ دلوقتي'); find('offlinetask'); shot('offline'); assert not created; print('ok  task queued offline')
adb('root'); time.sleep(3)
path = adb('shell', f'find /data/data/{APP} -name wakeel.db').strip()
head = subprocess.run(['adb', 'exec-out', f'cat {path} {path}-wal'], capture_output=True).stdout
assert path and len(head) > 100 and not head.startswith(b'SQLite format 3') and b'SAVEDTASK' not in head and b'offlinetask' not in head; print('ok  phone database is encrypted')
up = True; end = time.time() + 60
while not created and time.time() < end: time.sleep(1)
assert len(created) == 1 and created[0]['prompt'] == 'offlinetask', created; print('ok  queued task sent once when back online')
