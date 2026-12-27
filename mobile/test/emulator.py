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
    whole = str(req['messages'][0]['content'])
    if 'Copy all the text in this picture' in whole: return {'role': 'assistant', 'content': 'TOTAL 450'}
    if 'Below are messages of a group chat' in whole: return {'role': 'assistant', 'content': json.dumps({'payments': [{'m': 0, 'who': 'Ahmed', 'amount': 300, 'currency': 'EGP', 'what': 'lunch'}, {'m': 1, 'who': 'Sara', 'amount': 450, 'currency': 'EGP', 'what': 'market'}]})}
    if 'Trip.zip' in str(req['messages']) and not any(m['role'] == 'tool' for m in req['messages']) and any(t['function']['name'] == 'shared_expenses' for t in req.get('tools', [])): return {'role': 'assistant', 'content': None, 'tool_calls': [{'id': 's1', 'type': 'function', 'function': {'name': 'shared_expenses', 'arguments': json.dumps({'file': 'Trip.zip'})}}]}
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
            out = {'model': 'auto', 'choices': [{'message': check and {'role': 'assistant', 'content': '{"ok":true}'} or written(req) or control(req) or {'role': 'assistant', 'content': 'تم فتح تطبيق Notion وإضافة صفحة جديدة.' if 'notion' in json.dumps(req.get('messages', [])[1:]) else 'ANSWER ' + text}}]}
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
def back(): adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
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
print(subprocess.run(['bash', 'test/sharer/build.sh'], capture_output=True, text=True).stderr[-600:]); print(adb('install', '/tmp/sharer/sharer.apk'))
adb('shell', 'am', 'start', '-n', 'test.sharer/.Share'); find('أعمل إيه بده؟'); shot('incoming'); find('Trip.zip'); print('Z ok  a chat with its picture arrives as one zip')
tap('مين دفع كام؟'); model_gets('Below are messages', 90); sent = next(t for _, t in asked if 'Below are messages' in t); print(sent[-400:]); find('ملاحظات' if 'TOTAL 450' not in sent else '750', wait=60, scroll=True); shot('shared')
if 'Ahmed' not in sent or 'TOTAL 450' not in sent: fail('the chat or the receipt was not read')
print('Z ok  shared costs from a shared chat')
