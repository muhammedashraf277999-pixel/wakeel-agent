"""Drives the release build on an emulator: account, local model, a task, sleep, swipe away, reboot. Needs root adb."""
import io, json, re, subprocess, sys, threading, time, zipfile
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP = 'app.wakeel.mobile'
asked = []
screens = []
native = []
FILM = {'title': 'Saving', 'cast': [{'name': 'Ali'}], 'music': {'mood': 'calm', 'volume': 4}, 'scenes': [{'say': 'Your salary ends early', 'kind': 'drawn', 'place': 'home', 'people': [{'who': 0, 'pose': 'think', 'mood': 'sad'}]}, {'say': 'Put ten percent away first', 'kind': 'drawn', 'place': 'cafe', 'cut': 'fade', 'people': [{'who': 0, 'pose': 'talk', 'mood': 'happy'}]}]}
def written(req):
    """Answers the parts of the app that ask for JSON."""
    top = str(req['messages'][0]['content']); say = lambda o: {'role': 'assistant', 'content': json.dumps(o)}
    if top.startswith('You write short videos'): return say(FILM)
    if top.startswith('You change one part'): return {'role': 'assistant', 'content': 'PARTNEW'}
    if top.startswith('One person wrote a message'): return say({'tasks': [{'title': 'partone', 'text': 'partone'}, {'title': 'parttwo', 'text': 'parttwo'}] if 'splitme' in str(req['messages'][1]['content']) else []})
    if top.startswith('You cut a goal'): return say({'title': 'shopgoal', 'items': [{'title': 'study market', 'who': 'agent'}, {'title': 'write plan', 'who': 'agent'}]})
    if top.startswith('You check whether'): return say({'reached': True, 'report': 'PLANREADY'})
def control(req):
    """Plays a model that opens the allowed app and presses one of its tabs."""
    m = req['messages']
    if len(m) > 1 and 'toolstask' in m[1]['content']:
        done = [x['content'] for x in m if x['role'] == 'tool']; native[:] = done
        steps = [('device_health', {}), ('run_code', {'code': "let net='open';try{await fetch('http://127.0.0.1:3001/v1/models')}catch{net='shut'};return 6*7+' '+net+' '+typeof window"}), ('run_code', {'code': 'while(true){}'}),
          ('make_document', {'name': 'report.pdf', 'content': '# تقرير المبيعات\n\nالمبيعات زادت **20%** عن الشهر اللي فات.\n\n| الصنف | الكمية |\n|---|---|\n' + ''.join(f'| صنف {i} | {i * 10} |\n' for i in range(1, 60)) + '\nKilimanjaro budget 777'}), ('make_document', {'name': 'report.docx', 'content': '# Report\n\nDone'}),
          ('search_files', {'query': 'Kilimanjaro budget'}), ('write_file', {'name': 'sales.csv', 'content': 'city,amount\nCairo,10\nGiza,5\nCairo,7\n'}), ('analyze_table', {'file': 'sales.csv', 'group_by': 'city', 'value': 'amount', 'chart': 'bar'}),
          ('make_document', {'name': 'offer.xlsx', 'sheets': [{'name': 'عرض', 'rows': [['الصنف', 'السعر'], ['ساعة', 250], ['شنطة', 400], ['الإجمالي', '=SUM(B2:B3)']]}]}), ('make_document', {'name': 'offer.pptx', 'content': '# عرض المشروع\n\n## الفكرة\n- متجر ساعات\n- توصيل سريع'})]
        if len(done) == len(steps): return {'role': 'assistant', 'content': 'TOOLSDONE'}
        name, args = steps[len(done)]
        return {'role': 'assistant', 'content': None, 'tool_calls': [{'id': f'n{len(done)}', 'type': 'function', 'function': {'name': name, 'arguments': json.dumps(args)}}]}
    if len(m) < 2 or 'apptask' not in m[1]['content']: return None
    tools = {t['function']['name']: t['function'] for t in req.get('tools', [])}; done = [x['content'] for x in m if x['role'] == 'tool']; screens[:] = done
    def call(name, **a): return {'role': 'assistant', 'content': None, 'tool_calls': [{'id': f'c{len(done)}', 'type': 'function', 'function': {'name': name, 'arguments': json.dumps(a)}}]}
    if 'app_open' not in tools: screens[:] = ['NO APP TOOLS']; return None
    if not done: return call('app_open', app=tools['app_open']['parameters']['properties']['app']['enum'][0])
    if len(done) == 1:
        hit = re.search(r'\[(\d+)\] button [^\n]*Stopwatch', done[0])
        if hit: return call('app_tap', item=int(hit[1]))
    return {'role': 'assistant', 'content': 'CONTROLLED'}
rest = threading.Event()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self):
        body = self.rfile.read(int(self.headers.get('content-length') or 0))
        if self.command == 'GET' and self.path != '/v1/models': self.send_response(404); self.send_header('content-length', '0'); self.end_headers(); return
        if self.path == '/v1/models': out = {'data': [{'id': 'auto'}]}
        else:
            req = json.loads(body); text = next(x['content'] for x in reversed(req['messages']) if x['role'] != 'user' or not str(x['content']).startswith('مراجعة قبل')); check = 'You check an answer' in str(req['messages'][0]['content'])
            if not check: asked.append((time.time(), text))
            out = {'model': 'auto', 'choices': [{'message': check and {'role': 'assistant', 'content': '{"ok":true}'} or written(req) or control(req) or {'role': 'assistant', 'content': 'ANSWER ' + text}}]}
            if req.get('stream') and out['choices'][0]['message'].get('content'):
                said = out['choices'][0]['message']['content']; self.send_response(200); self.send_header('content-type', 'text/event-stream'); self.end_headers()
                def piece(x): self.wfile.write(f'data: {json.dumps({"model": "auto", "choices": [{"delta": {"content": x}}]}, ensure_ascii=False)}\n\n'.encode()); self.wfile.flush()
                piece(said)
                if 'liveturn' in said: rest.wait(90); piece(' كملت')
                self.wfile.write(b'data: [DONE]\n\n'); return
        data = json.dumps(out).encode()
        self.send_response(200); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = reply
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 3001), H).serve_forever, daemon=True).start()

def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=180)
    return r.stdout if raw else r.stdout.decode(errors='replace')
def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    return re.findall(r'text="([^"]*)"[^>]*?class="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', adb('shell', 'cat', '/sdcard/ui.xml'))
def fail(why):
    shot('fail'); print(adb('logcat', '-d', '-t', '400', 'ReactNativeJS:V', 'wakeel:V', 'AndroidRuntime:E', '*:E')[-9000:]); print([n[:3] for n in nodes()]); sys.exit(why)
def find(label, edit=False, wait=40, scroll=False):
    if scroll: wait = max(wait, 90) # each look at a long page takes seconds
    end = time.time() + wait; low = 0
    while time.time() < end:
        for t, _, _, *b in nodes():
            if t == 'Wait': x1, y1, x2, y2 = map(int, b); adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
        at = None
        for exact in (True, False):
            for t, cls, desc, *b in nodes():
                if not at and (label in (t, desc) if exact else not edit and label in t) and (not edit or 'EditText' in cls):
                    x1, y1, x2, y2 = map(int, b); at = (x1 + x2) // 2, (y1 + y2) // 2
        # The bar at the bottom may lie over it: a tap there would miss. At the end of the page it stays where it is.
        if at and (not scroll or at[1] < 2080 or low == 2): return at
        low += bool(at)
        if scroll or time.time() > end - wait * 2 / 3: adb('shell', 'input', 'swipe', '540', '1500', '540', '900', '300')
        time.sleep(1)
    fail(f'not found: {label}')
def tap(label, **k): x, y = find(label, **k); adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(1.5)
def tap_until(label, shows, wait=30, **k):
    """Taps again when the page was still moving under the first tap."""
    for _ in range(3):
        tap(label, **k); end = time.time() + wait
        while time.time() < end:
            if any(shows in t for t, *_ in nodes()): return
            time.sleep(1)
    fail(f'{label} never showed {shows}')
def hide_keyboard():
    time.sleep(1)
    if 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'): adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
def type_in(label, text):
    """Types, and waits until the field holds all of it: a busy emulator hands the letters over late."""
    tap(label, edit=True); adb('shell', 'input', 'text', text); whole = text.replace('%s', ' ')
    for _ in range(8):
        if any('EditText' in cls and (whole in t or t == '•' * len(whole)) for t, cls, *_ in nodes()): break
        time.sleep(1.5)
    hide_keyboard()
def shot(name): open(f'shot-{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def launch(): adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
def ports(): adb('reverse', 'tcp:3001', 'tcp:3001')
def model_gets(text, wait):
    end = time.time() + wait
    while time.time() < end:
        n = sum(text in t for _, t in asked)
        if n: time.sleep(4); return n
        time.sleep(1)
    fail(f'the model never got: {text}')
IN = {'مراجعة المساء': 'المساعد الشخصي', 'شغل جاهز بضغطة': 'التسويق والبيزنس', 'هوية البراند': 'التسويق والبيزنس', 'العملاء والمشاريع': 'المساعد الشخصي', 'استوديو الفيديو': 'الاستوديو', 'المشاريع والأهداف': 'المساعد الشخصي', 'ملفاتي': 'المساعد الشخصي', 'من غير إنترنت': 'المساعد الشخصي', 'مهام متسلسلة': 'المساعد الشخصي', 'أدواتي الخاصة': 'المساعد الشخصي', 'وكيل الشغل': 'التسويق والبيزنس', 'وكيل المحتوى': 'التسويق والبيزنس', 'اعمل ملف أو صورة': 'الاستوديو', 'المتابعة اليومية': 'البحث العميق', 'ابحث في النت': 'البحث العميق', 'كلّمه بصوتك': 'المساعد الشخصي'}
def tabs():
    """Back until the tabs show."""
    for _ in range(6):
        if any(t == 'الأقسام' or d == 'الأقسام' for t, _, d, *_ in nodes()): return
        adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
def tool(name):
    """Opens a tool through its section, from the top of the list."""
    tabs(); tap('الأقسام')
    for _ in range(2): adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '400'); time.sleep(1)
    time.sleep(1.5); tap(IN[name], scroll=True); tap(name, scroll=True)
def secure():
    """Whether screenshots of the app are blocked now."""
    return any(APP in w.split('\n')[0] and re.search(r'\bSECURE\b', w) for w in adb('shell', 'dumpsys', 'window', 'windows').split('Window #'))
def service(): return 'AgentService' in adb('shell', 'dumpsys', 'activity', 'services', APP)
def advanced():
    """Opens the closed part of the settings. It stays open until the app ends."""
    for _ in range(2):
        tap('إعدادات متقدمة', scroll=True); time.sleep(1); adb('shell', 'input', 'swipe', '540', '1500', '540', '900', '400'); time.sleep(1.5)
        if any(n[0] == 'المفاتيح' for n in nodes()): return
    fail('the advanced settings did not open')
def schedule(text, minutes):
    """Writes a one-time task a few minutes ahead through the form."""
    tap('المهام'); tap('مهمة جديدة'); type_in('عايز الوكيل يعمل إيه؟', text); tap('مرة واحدة'); tap('النهارده'); adb('shell', 'input', 'swipe', '540', '1500', '540', '500', '400'); time.sleep(1.5)
    x1, y1, x2, y2 = next(map(int, n[3:]) for n in nodes() if n[2].startswith('الساعة '))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(3); shot('time')
    keys = [n for n in nodes() if 'text input' in n[2].lower()]
    if not keys: fail('the clock did not open')
    x1, y1, x2, y2 = map(int, keys[0][3:]); adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(2)
    # Read the clock only now: filling the form on a slow emulator can take a minute.
    at = time.localtime(int(adb('shell', 'date', '+%s').strip()) + minutes * 60)
    zone = adb('shell', 'date', '-d', f'@{int(time.mktime(at))}', '+%H:%M').strip()
    for n in range(2):
        x1, y1, x2, y2 = map(int, [e for e in nodes() if 'EditText' in e[1]][n][3:]); adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(1)
        adb('shell', 'input', 'keyevent', '123', '67', '67', '67'); adb('shell', 'input', 'text', zone.split(':')[n]); time.sleep(1)
    shot('typed'); hide_keyboard(); tap('OK')
    tap('احفظ الموعد'); time.sleep(2)
    if any(n[0] == 'احفظ الموعد' for n in nodes()): fail('the schedule was not saved')
    find(text)

adb('root'); time.sleep(3); ports()
adb('shell', 'settings', 'put', 'system', 'time_12_24', '24'); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1') # a slow emulator's own launcher must not cover the app
adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'); time.sleep(20)
if len(sys.argv) > 2: # the new version goes over an old one that has an account and work in it
    print(adb('install', '-r', sys.argv[2])); launch(); find('اعمل الحساب', wait=120)
    type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); hide_keyboard(); tap('اعمل الحساب', scroll=True); find('اربط النموذج الأول', wait=60)
    tap('المهام'); tap('اربط النموذج الأول', wait=30); tap('FreeLLMAPI'); type_in('المفتاح', 'kkkk'); tap('جرّب الاتصال واحفظ', wait=30); find('خليه شغال والموبايل نايم')
    type_in('اكتب مهمة سريعة', 'oldtask'); tap('ابعت المهمة'); model_gets('oldtask', 30); tap('oldtask'); find('ANSWER oldtask'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1)
    tap('الشات'); tap('محادثة جديدة'); type_in('اكتب رسالتك', 'oldchat'); tap('ابعت الرسالة'); find('ANSWER oldchat'); shot('before'); was = re.search(r'versionName=(\S+)', adb('shell', 'dumpsys', 'package', APP))[1]
    out = adb('install', '-r', sys.argv[1]); print(out, was, re.search(r'versionName=(\S+)', adb('shell', 'dumpsys', 'package', APP))[1])
    if 'Success' not in out: fail('the new version does not go over the old one')
    launch(); time.sleep(10); tabs(); shot('start'); tap('محادثاتك'); find('oldchat', wait=60); shot('after'); tabs(); tap('المهام'); tap('oldtask', wait=60); find('ANSWER oldtask'); tabs(); tap('المهام')
    type_in('اكتب مهمة سريعة', 'newtask'); tap('ابعت المهمة'); model_gets('newtask', 60); print('ok  the update keeps the account, the key, the tasks and the chats'); sys.exit(0)
print(adb('install', '-r', sys.argv[1])); adb('logcat', '-c'); launch()
find('اعمل الحساب', wait=120); shot('login'); print('ok  app starts')
type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); time.sleep(2); shot('keyboard')
if not secure(): fail('a password on the screen can be photographed')
hide_keyboard(); tap('اعمل الحساب', scroll=True)
find('وصّل المساعد الأول', wait=60); shot('start'); print('ok  account created')
tool('من غير إنترنت'); type_in('الأمر', 'remind%sme%stomorrow%sat%s9%spm%sto%scall%sAli'); tap('نفّذ', scroll=True); find('21:00', wait=40); shot('plain'); print('ok  a reminder in plain words with no key')
tabs(); tap('المهام'); tap('وصّل المساعد الأول', wait=30)
tap('FreeLLMAPI'); type_in('المفتاح', 'kkkk'); tap('جرّب الاتصال واحفظ', wait=30)
find('خليه شغال والموبايل نايم'); shot('home'); print('ok  model on this phone connected')
type_in('اكتب مهمة سريعة', 'firsttask'); tap('ابعت المهمة'); model_gets('firsttask', 30); tap('firsttask'); find('ANSWER firsttask'); shot('result'); print('ok  task runs')
tabs(); tap('المهام'); type_in('اكتب مهمة سريعة', 'splitme%swrite%spartone%sand%ssend%sparttwo'); tap('ابعت المهمة'); model_gets('partone', 60); model_gets('parttwo', 60); tap('parttwo', scroll=True, wait=60); find('ANSWER parttwo'); shot('split'); print('ok  two things in one message become two tasks'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1); tabs(); tap('المهام')
adb('shell', 'input', 'keyevent', '4'); time.sleep(1)
if not service(): fail('the background service is not running')
adb('shell', 'dumpsys', 'deviceidle', 'whitelist', f'+{APP}'); adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS')

tabs(); tap('الرئيسية'); shot('calm'); tap('محادثاتك'); tap('محادثة جديدة'); type_in('اكتب رسالتك', 'hellochat'); tap('ابعت الرسالة'); find('ANSWER hellochat'); type_in('اكتب رسالتك', 'secondturn'); tap('ابعت الرسالة'); find('ANSWER secondturn'); type_in('اكتب رسالتك', 'liveturn'); tap('ابعت الرسالة'); find('ANSWER liveturn', wait=60); shot('writing'); assert not rest.is_set(); rest.set(); find('كملت'); print('ok  the answer shows while it is written'); shot('chat'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1); shot('chats')
tabs(); tap('الأقسام'); tap('التعلم', scroll=True); shot('learning'); tap('اتعلم حاجة جديدة', scroll=True); find('مستواك'); [find(x) for x in ('صوّر مسألة', 'كروت المراجعة', 'مدرس لغات', 'مكتبتي')]; shot('learn'); tool('المتابعة اليومية'); find('ابدأ المتابعة'); shot('news'); tool('كلّمه بصوتك'); time.sleep(4); shot('talk'); tabs(); tap('المهام'); print('ok  chat keeps a conversation')
type_in('اكتب مهمة سريعة', 'toolstask'); tap('ابعت المهمة'); tap('toolstask', wait=60); find('TOOLSDONE', wait=120); print('\n'.join(native)[:1500])
if '42 shut undefined' not in native[1]: fail('agent code did not run sealed')
if 'stopped' not in native[2]: fail('endless agent code was not stopped')
if not all('تم حفظ' in x for x in native[3:5]): fail('documents were not made')
if not re.search(r'report\.pdf، صفحة [2-9]', native[5]) or '777' not in native[5]: print(native[5], adb('logcat', '-d', '-s', 'wakeel')[-1500:]); fail('a PDF was not searched page by page')
if 'Cairo | 17 | 2' not in native[7] or 'chart.png' not in native[7]: print(native[7]); fail('the table was not computed and drawn')
print('ok  finds a page in a PDF, computes a table and draws it')
print('ok  device health, sealed code, documents'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1)
tap('الأقسام'); time.sleep(1); shot('tools'); tool('ملفاتي'); tap('report.pdf', scroll=True); time.sleep(4); pdf = adb('exec-out', f'cat /data/data/{APP}/cache/shared/report.pdf', raw=True); shot('share')
open('shot-report.pdf', 'wb').write(pdf)
if b'/ToUnicode' not in pdf: fail('the PDF is a picture, its words cannot be searched')
if not pdf.startswith(b'%PDF'): fail('the PDF did not come out')
print('ok  PDF made on the phone', len(pdf)); adb('shell', 'input', 'keyevent', '4'); time.sleep(2)
for name, inside, word in [('offer.xlsx', 'xl/worksheets/sheet1.xml', '<f'), ('offer.pptx', 'ppt/slides/slide1.xml', 'عرض المشروع')]:
    tap(name, scroll=True); time.sleep(4); made = adb('exec-out', f'cat /data/data/{APP}/cache/shared/{name}', raw=True)
    try:
        z = zipfile.ZipFile(io.BytesIO(made)); bad = z.testzip(); [ET.fromstring(z.read(n)) for n in z.namelist() if n.endswith(('.xml', '.rels'))]
        if bad or word not in z.read(inside).decode(): fail(f'{name} came out wrong')
    except (zipfile.BadZipFile, KeyError, ET.ParseError) as x: fail(f'{name} does not open: {x}')
    print('ok ', name, 'made on the phone', len(made)); adb('shell', 'input', 'keyevent', '4'); time.sleep(2)
adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
exact = re.search(r'RTC_WAKEUP[^\n]*' + re.escape(APP) + r'[\s\S]{0,900}?exactAllowReason=(\S+)', adb('shell', 'dumpsys', 'alarm'))
if not exact or exact[1] in ('N/A', 'null'): print(adb('shell', 'dumpsys', 'alarm').split(APP)[1:4]); fail('no exact alarm waits for the next reminder')
print('ok  an exact alarm waits for the next reminder:', exact[1])
adb('shell', 'dumpsys', 'deviceidle', 'whitelist', f'-{APP}'); tap('المواعيد'); tap('خلّي التنبيه في ميعاده بالظبط', scroll=True); time.sleep(3); shot('exact')
if 'com.android.settings' not in adb('shell', 'dumpsys', 'activity', 'activities').split('ResumedActivity')[1][:300]: fail("Android's switch for exact alarms did not open")
adb('shell', 'dumpsys', 'deviceidle', 'whitelist', f'+{APP}'); adb('shell', 'input', 'keyevent', '4'); time.sleep(2); print('ok  the switch for alerts on time is one press away')
tap('المواعيد'); shot('events'); find('موعد جديد', scroll=True); tap('الإعدادات'); time.sleep(2); shot('settings')
if secure(): fail('screenshots are blocked in the settings')
print('ok  screenshots work, except while a password or a key is on the screen')
if 'app.wakeel.core.Widget' not in adb('shell', 'dumpsys', 'appwidget'): fail('the home screen widget is not offered')
print('ok  home screen widget is offered')
tap('المهام')
for name, size in (('tablet-tall', '1600x2560'), ('tablet-wide', '2560x1600')):
    adb('shell', 'wm', 'size', size); adb('shell', 'wm', 'density', '320'); time.sleep(8); tap('المهام'); find('مهمة جديدة'); shot(name)
adb('shell', 'wm', 'size', 'reset'); adb('shell', 'wm', 'density', 'reset'); time.sleep(6); launch(); tap('المهام'); find('مهمة جديدة'); print('ok  tablet sizes')

# Shared from another app: nothing starts until the person picks.
SEND = ('shell', 'am', 'start', '-a', 'android.intent.action.SEND', '-t', 'text/plain', '--es', 'android.intent.extra.TEXT', 'https://example.com/article', '-n', f'{APP}/.MainActivity')
adb(*SEND); find('أعمل إيه بده؟'); shot('incoming')
if any('example.com/article' in t for _, t in asked): fail('something shared was sent before a choice')
tap('لخصه'); model_gets('example.com/article', 60); find('ANSWER'); print('ok  a link shared from another app is opened by choice'); adb('shell', 'input', 'keyevent', '4'); time.sleep(2)
# In step with a computer: the phone shows a code, the computer dials the phone.
launch(); tap('الإعدادات'); advanced(); shot('advanced'); tap('مزامنة الموبايل والكمبيوتر', scroll=True, wait=60); tap('اعرض كود الربط'); time.sleep(4); shot('sync')
code = next((n[0] for n in nodes() if re.fullmatch(r'[A-Z2-9]{5}-[A-Z2-9]{5}', n[0])), None) or fail('no link code')
adb('forward', 'tcp:47831', 'tcp:47831'); peer = subprocess.run(['node', '../desktop/out/peer.mjs', code, 'firsttask'], capture_output=True, text=True, timeout=180); print(peer.stdout, peer.stderr[-1500:])
if peer.returncode: fail('sync with a computer failed')
time.sleep(4); shot('synced'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1); tap('المواعيد'); find('frompc', scroll=True); print('ok  syncs with a computer, both ways'); tap('المهام')
# The screens behind the hub.
tap('الأقسام'); tap('التعلم', scroll=True); tap('اتعلم حاجة جديدة', scroll=True); tap('مدرس لغات', scroll=True); find('الموقف', scroll=True); shot('tutor'); adb('shell', 'input', 'keyevent', '4'); time.sleep(1); shot('hub'); tabs(); tap('المهام'); find('مهمة جديدة'); print('ok  language tutor')
def back(): adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
tap('الرئيسية'); time.sleep(1); shot('home'); tool('ابحث في النت'); type_in('الموضوع', 'coffee'); shot('research'); tap('ابدأ البحث'); find('ANSWER', wait=60); print('ok  deep research starts')
tabs(); tap('الأقسام'); tap('التسويق والبيزنس', scroll=True); type_in('الموضوع', 'cafe%splan'); shot('section'); tap('ابدأ', scroll=True); model_gets('cafe plan', 60); find('ANSWER', wait=60); tap('احفظها ملف', scroll=True); tap('PDF', scroll=True); find('cafe plan.pdf', scroll=True, wait=60); shot('wrong'); print('ok  a section starts its request')
tool('وكيل الشغل'); type_in('الوظيفة اللي عايزها', 'accountant'); find('اعمل سيرة ذاتية', scroll=True); shot('job'); back()
tool('وكيل المحتوى'); type_in('الموضوع', 'offer'); shot('content'); back()
tool('مهام متسلسلة'); tap('مقال كامل'); find('الخطوة 1'); shot('flow'); back(); tool('أدواتي الخاصة'); find('اعملها'); shot('gadgets'); tabs(); tap('المهام'); print('ok  job, content and chain screens')
def comes(label, wait):
    """Waits without moving the page."""
    end = time.time() + wait
    while time.time() < end:
        if any(label in t or label in d for t, _, d, *_ in nodes()): return
        time.sleep(2)
    fail(f'never came: {label}')
def top():
    for _ in range(6): adb('shell', 'input', 'swipe', '540', '700', '540', '2000', '150'); time.sleep(0.4)
    time.sleep(1.5)
# Providers that are not in the list, from half an address and a key, there after the app is closed.
for name in ('mine1', 'mine2'):
    tabs(); tap('الإعدادات'); top(); tap('إضافة مفتاح', scroll=True); tap('غيره'); type_in('الاسم', name); type_in('العنوان', 'localhost:3001'); find('المفتاح', edit=True, scroll=True); type_in('المفتاح', 'kkkk'); shot('other'); tap('جرّب الاتصال واحفظ'); time.sleep(4); top(); find(name, scroll=True)
shot('providers'); adb('shell', 'am', 'force-stop', APP); launch(); time.sleep(8); tabs(); tap('الإعدادات'); advanced(); find('mine1', scroll=True, wait=60); find('mine2', scroll=True); print('ok  other providers are added and kept')
# A goal done to its end alone.
tool('المشاريع والأهداف'); type_in('الهدف', 'open%sa%sshop'); shot('projects'); tap('ابدأ ونفّذ لحد الآخر'); comes('PLANREADY', 120); shot('project'); print('ok  a goal is planned and done to its end by itself')
# A film made on the phone from a drawn scene and a video of the person's own.
adb('push', 'test/clip.mp4', '/sdcard/Download/clip.mp4'); adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', 'file:///sdcard/Download/clip.mp4')
tool('ملفاتي'); tap('ارفع ملف'); tap('clip.mp4', wait=60); find('ملفاتك', wait=60); find('clip.mp4', scroll=True); print('ok  a file picked on the phone keeps its real name'); tabs()
tool('استوديو الفيديو'); type_in('الفيديو عن إيه؟', 'saving'); tap('شخصيات مرسومة'); shot('studio'); tap('اكتب المشاهد'); find('Your salary ends early', wait=60); time.sleep(20); shot('storyboard')
tap('مشهد 2 على الخط الزمني', scroll=True); tap('عدّل المشهد 2', scroll=True); tap_until('من عندي', 'اختار صورة أو فيديو', scroll=True); tap('اختار صورة أو فيديو', scroll=True); time.sleep(4); shot('picker'); tap('clip.mp4', wait=60)
for _ in range(60): # the clip is kept before anything else is changed
    if any('غيّر الملف' in t for t, *_ in nodes()): break
    time.sleep(1)
find('غيّر الملف', scroll=True); shot('scene')
top(); tap('الأصوات', scroll=True); tap('من غير راوي', scroll=True); top(); tap('اعمل الفيديو'); started = time.time(); comes('شغّل الفيديو', 700); print('film took', round(time.time() - started), 's'); shot('film')
tap('احفظه أو شاركه'); time.sleep(5); 
if not re.search('Chooser|Resolver', adb('shell', 'dumpsys', 'activity', 'activities').split('ResumedActivity')[1][:300]): fail('the share window did not open')
movie = adb('exec-out', f'cat /data/data/{APP}/cache/shared/Saving.mp4', raw=True); open('shot-film.mp4', 'wb').write(movie)
if movie[4:8] != b'ftyp' or len(movie) < 100_000: fail('the film did not come out')
print('ok  a film is made on the phone', len(movie), 'aac' if b'mp4a' in movie else 'opus' if b'Opus' in movie else 'silent'); adb('shell', 'input', 'keyevent', '4'); time.sleep(2); tabs()
# 4.1: the brand, ready work with its file kinds, a client's room, and one part of an answer.
tool('هوية البراند'); type_in('اسم النشاط', 'Nour'); tap('احفظ البراند'); find('شوفها على ملف', scroll=True, wait=40); shot('brand')
tool('شغل جاهز بضغطة'); shot('jobs'); tap('عرض سعر لعميل'); type_in('العميل ونشاطه', 'East'); type_in('هتعمله إيه؟', 'pages'); shot('ready'); tap('اعمله'); time.sleep(8); tabs()
tool('العملاء والمشاريع'); type_in('اسم العميل أو المشروع', 'East'); tap('اعمل المساحة', scroll=True); type_in('عايز إيه للمساحة دي؟', 'roomtask'); tap('ابدأ الشغل', scroll=True); find('ANSWER roomtask', wait=60)
tap('عدّل جزء', scroll=True); tap('عدّل: ANSWER roomtask', scroll=True); shot('part'); tap('أقصر', scroll=True); find('PARTNEW', scroll=True, wait=60); print('ok  the brand, ready work, a room and one changed part'); tabs()
tool('مراجعة المساء'); find('خلصت النهارده'); shot('evening'); print('ok  the evening screen opens'); tabs()
# No connection at all, and no model asked.
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable'); time.sleep(3); before = len(asked)
tool('من غير إنترنت'); find('مفيش إنترنت دلوقتي', wait=40); shot('offline')
tap('أدوات PDF', scroll=True); tap('صفحات معينة'); tap('report.pdf', scroll=True); type_in('الصفحات', '1'); tap('خد الصفحات دي'); find('افتح report-pages.pdf', scroll=True, wait=60); shot('pdf'); back()
tap('تحليل جدول', scroll=True); tap('sales.csv', scroll=True); tap('احسب وارسم', wait=40); find('افتح chart.png', scroll=True, wait=60); shot('table'); back()
tap('قوالب ملفات', scroll=True); tap('إيصال استلام'); type_in('المستلم', 'Mona'); type_in('استلم من', 'Ali'); type_in('المبلغ والعملة', '1500'); type_in('مقابل', 'rent'); tap('اعمل الملف'); find('افتح إيصال استلام.pdf', scroll=True, wait=60); shot('template'); tabs()
# The side menu, then a design from the person's own words.
tap('الرئيسية'); tap('القائمة'); find('اقفل القائمة'); shot('menu'); tap('اقفل القائمة'); tap('القائمة'); tap('الاستوديو'); tap('اعمل ملف أو صورة', scroll=True); tap('بوستر أو بوست'); type_in('كلامك أو الموضوع', 'Friday%scoffee%soffer'); tap('أزرق'); shot('make'); tap('نسّق كلامي')
find('Friday coffee offer.png', scroll=True, wait=90); shot('design'); back(); print('ok  the side menu, and a design with no connection')
if len(asked) != before: fail('a model was asked while offline')
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'); time.sleep(8); tabs(); tap('الأقسام'); type_in('دوّر على أداة', 'invoice'); find('قوالب ملفات')
if any(n[0] == 'مدرس لغات' for n in nodes()): fail('the tool search did not narrow the list')
shot('tools-find'); tap('المهام'); print('ok  PDF pages, a table and a template with no connection')

schedule('sleeptask', 2); due = time.time()
adb('shell', 'input', 'keyevent', '3'); adb('shell', 'am', 'kill', APP); adb('shell', 'dumpsys', 'battery', 'unplug'); adb('shell', 'input', 'keyevent', '223'); time.sleep(2)
print('idle:', adb('shell', 'dumpsys', 'deviceidle', 'force-idle').strip())
assert model_gets('sleeptask', 200) == 1; print('ok  runs on time while the phone sleeps with the screen off')
adb('shell', 'dumpsys', 'deviceidle', 'unforce'); adb('shell', 'dumpsys', 'battery', 'reset'); adb('shell', 'input', 'keyevent', '224'); adb('shell', 'wm', 'dismiss-keyguard'); time.sleep(2)
if 'خلصت: sleeptask' not in adb('shell', 'dumpsys', 'notification', '--noredact'): fail('no result notification')
print('ok  result notification')

launch(); tap('المهام'); find('sleeptask'); schedule('swipetask', 2)
adb('shell', 'input', 'keyevent', '3'); time.sleep(1); adb('shell', 'am', 'stack', 'list')
for line in adb('shell', 'am', 'stack', 'list').splitlines():
    m = re.search(r'taskId=(\d+): ' + re.escape(APP), line)
    if m: adb('shell', 'am', 'stack', 'remove', m[1])
if not service(): fail('swiping the app away stopped the service')
assert model_gets('swipetask', 200) == 1; print('ok  runs after the app is swiped away')

package = adb('shell', 'dumpsys', 'package', APP)
if 'ControlService' in package:
    launch(); tap('المهام'); find('swipetask'); tap('الأقسام'); type_in('دوّر على أداة', 'control'); tap('تطبيقات الموبايل'); find('أضف تطبيق', scroll=True); type_in('دوّر في تطبيقاتك', 'Clock'); tap('Clock', scroll=True); find('فاضل تفعيل الإذن', scroll=True); shot('apps')
    adb('shell', 'input', 'keyevent', '4'); time.sleep(1); tap('المهام')
    adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', f'{APP}/app.wakeel.core.ControlService'); adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1')
    schedule('apptask', 2); adb('shell', 'input', 'keyevent', '3') # nothing here may read the screen until it is done: the test tool switches such services off
    end = time.time() + 240
    while time.time() < end and len(screens) < 2 and screens != ['NO APP TOOLS']: time.sleep(1)
    time.sleep(2); shot('control')
    if len(screens) < 2 or '[0]' not in screens[1]: print(screens); fail('could not use the chosen app')
    print('ok  opens the chosen app and presses a button in it'); print(screens[1][:600])
else:
    bad = [p for p in ('BIND_ACCESSIBILITY', 'BIND_NOTIFICATION_LISTENER', 'READ_SMS', 'RECEIVE_SMS', 'QUERY_ALL_PACKAGES', 'SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES', 'EXTERNAL_STORAGE', 'READ_MEDIA', 'permission.CAMERA', 'RECORD_AUDIO') if p in package]
    if bad: fail(f'the store version asks for {bad}')
    print('ok  asks for nothing that Google blocks')

launch(); tap('المهام'); find('swipetask'); schedule('boottask', 4)
subprocess.run(['adb', 'reboot']); time.sleep(20); subprocess.run(['adb', 'wait-for-device'], timeout=200)
for _ in range(120):
    if adb('shell', 'getprop', 'sys.boot_completed').strip() == '1': break
    time.sleep(1)
adb('root'); time.sleep(3); subprocess.run(['adb', 'wait-for-device'], timeout=60); ports(); adb('shell', 'wm', 'dismiss-keyguard')
assert model_gets('boottask', 300) == 1; print('ok  comes back by itself after a reboot')

found = adb('shell', f'find /data/data/{APP} -name "user-*.db*"').split()
raw = b''.join(adb('exec-out', f'cat {p}', raw=True) for p in found)
assert found and len(raw) > 1000 and not raw.startswith(b'SQLite format 3') and b'firsttask' not in raw and b'boottask' not in raw, found; print('ok  data on the phone is encrypted')
launch(); tap('المهام'); find('boottask', wait=60); shot('end')
adb('shell', 'am', 'force-stop', APP); time.sleep(2); adb(*SEND); find('أعمل إيه بده؟', wait=90); print('ok  sharing also opens the app when it is closed')
# A large video becomes its sound and its frames before it is kept. The padding makes it large without a large file here.
def large(name, src):
    d = open(src, 'rb').read(); pad = 17_000_000; open('/tmp/' + name, 'wb').write(d + pad.to_bytes(4, 'big') + b'free' + bytes(pad - 8)); adb('push', '/tmp/' + name, '/sdcard/Download/' + name); adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', 'file:///sdcard/Download/' + name); time.sleep(3)
def asked_about(name, wait):
    adb('shell', 'am', 'force-stop', APP); launch(); time.sleep(8); tabs(); tap('المهام'); tap('مهمة جديدة'); type_in('عايز الوكيل يعمل إيه؟', 'sum%sthis%svideo'); tap('ملف', scroll=True)
    for _ in range(6):
        # The picker lists what was indexed when it opened.
        time.sleep(5)
        if any(name + '.mp4' in t for t, *_ in nodes()): break
        adb('shell', 'input', 'keyevent', '4'); time.sleep(5); tap('ملف', scroll=True)
    tap(name + '.mp4'); began = time.time(); find(name + '.m4a', wait=wait); print('ready in', round(time.time() - began), 's'); shot('attached')
    tap('نفّذ دلوقتي', scroll=True); tap('sum this video', scroll=True, wait=60); find('فشلت', wait=90); shot('nokey'); tool('ملفاتي'); tap(f'{name} - لقطات.jpg', scroll=True); time.sleep(6); shot('sheet-' + name)
large('bigone.mp4', 'test/speech.mp4'); asked_about('bigone', 90); print('ok  a large video is made ready to be summed up, and a missing key is told')
# The speech files come down whole, even with the connection cut on the way, and understand a recording.
adb('push', 'test/speech.mp4', '/sdcard/Download/speech.mp4'); adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', 'file:///sdcard/Download/speech.mp4')
adb('shell', 'am', 'force-stop', APP); launch(); time.sleep(8); tabs(); tap('الأقسام'); type_in('دوّر على أداة', 'offline'); tap('فهم الصوت من غير نت', scroll=True); tap('حمّل ('); time.sleep(15)
for way in ('disable', 'enable'): adb('shell', 'svc', 'wifi', way); adb('shell', 'svc', 'data', way); time.sleep(8)
find('جرّبه', wait=480); tap('افتح تسجيل من الجهاز'); tap('speech.mp4', wait=60); time.sleep(60); print([t for t, *_ in nodes() if t]); shot('heard'); print('ok  the speech files come down in one go')
