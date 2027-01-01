"""Opens every newer screen on a phone that was updated from an older version, and uses it. features.py new.apk old.apk"""
import os, sys, time
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'emulator.py')).read().split("\nadb('root')")[0])
class Miss(Exception): pass
def fail(why): raise Miss(why)
globals()['fail'] = fail
bad = []
back = lambda: (adb('shell', 'input', 'keyevent', '4'), time.sleep(2))
def nodes():
    # Android writes an attribute that holds a double quote between single ones, so this reads it as XML.
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    try: tree = ET.fromstring(adb('shell', 'cat', '/sdcard/ui.xml').strip())
    except ET.ParseError: return []
    return [(n.get('text', ''), n.get('class', ''), n.get('content-desc', ''), *re.findall(r'\d+', n.get('bounds'))) for n in tree.iter('node')]
globals()['nodes'] = nodes
def allow():
    for t, _, _, a, b, c, d in nodes():
        if t in ('سماح', 'السماح', 'Allow'): adb('shell', 'input', 'tap', str((int(a) + int(c)) // 2), str((int(b) + int(d)) // 2)); time.sleep(2); return True
    print('   no question'); return False
def texts(): return [t or d for t, _, d, *_ in nodes() if t or d]
def step(name, fn):
    t0 = time.time()
    try: r = fn(); print('ok ', name, r or '', f'{time.time() - t0:.0f}s')
    except Exception as e:
        bad.append(name); shot('bad-' + str(len(bad))); print('BAD', name, repr(e)[:300], '\n   ', ' | '.join(texts())[:900]); print('   ', adb('logcat', '-d', '-t', '300', 'ReactNativeJS:V', 'wakeel:V', 'AndroidRuntime:E', '*:S')[-1500:])
def go(name):
    tabs(); tap('الأقسام'); time.sleep(1)
    for _ in range(3): adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '300'); time.sleep(.6)
    tap('المساعد الشخصي', scroll=True); tap(name, scroll=True); time.sleep(2)
def says(want, wait=25):
    end = time.time() + wait
    while time.time() < end:
        l = texts(); hit = next((x for x in l if want in x), None)
        if hit: return hit[:120]
        time.sleep(1)
    raise Miss(f'never showed {want}')
def top():
    for _ in range(9): adb('shell', 'input', 'swipe', '540', '700', '540', '2000', '200'); time.sleep(.5)
adb('root'); time.sleep(3); ports(); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); time.sleep(15)
adb('shell', 'setprop', 'persist.sys.locale', 'ar-EG'); adb('shell', 'setprop', 'ctl.restart', 'zygote'); time.sleep(60); adb('wait-for-device'); time.sleep(20); ports(); print('locale', adb('shell', 'getprop', 'persist.sys.locale').strip())
print(adb('install', '-r', sys.argv[2])); launch(); find('اعمل الحساب', wait=120)
type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); hide_keyboard(); tap('اعمل الحساب', scroll=True); find('وصّل المساعد الأول', wait=60)
tabs(); tap('المهام'); tap('وصّل المساعد الأول', wait=30); tap('FreeLLMAPI'); type_in('المفتاح', 'kkkk'); tap('جرّب الاتصال واحفظ', wait=30); find('خليه شغال والموبايل نايم')
print(adb('install', '-r', sys.argv[1])); adb('logcat', '-c'); launch(); time.sleep(10); tabs(); shot('home')
BIG = 'https://raw.githubusercontent.com/muhammedashraf277999-pixel/wakeel-agent/b006ae9a189108b6f6ca4820b99c90ee746ffd1b/mobile/test/big.mp4'
RAW = 'https://raw.githubusercontent.com/muhammedashraf277999-pixel/wakeel-agent/c43da4a2c4a1864f737bbdad8b3db513dc4662a9/mobile/test/'
def into(section, name):
    tabs(); tap('الأقسام'); time.sleep(1)
    for _ in range(3): adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '300'); time.sleep(.6)
    tap(section, scroll=True); tap(name, scroll=True); time.sleep(2)
def down(): adb('shell', 'input', 'swipe', '540', '1700', '540', '700', '400'); time.sleep(1)
def plan():
    into('المساعد الشخصي', 'خطة صحتك'); type_in('السن', '35'); type_in('الطول (سم)', '172'); type_in('الوزن (كجم)', '95'); hide_keyboard(); shot('fit-form'); tap('اعمل خطتي', scroll=True); time.sleep(3); top(); shot('fit'); r = says('سعر في اليوم'); down(); shot('fit-meal'); down(); shot('fit-meal2'); return r
def exercise():
    top(); tap('التمرين'); time.sleep(1); shot('fit-move'); tap('شوف الحركة', scroll=True); time.sleep(1); shot('moves1'); time.sleep(1.3); shot('moves2'); tap('شوف الصور', scroll=True); down(); shot('fit-move2'); return ' | '.join(texts())[:300]
def train():
    top(); tap('ابدأ التمرين', scroll=True); time.sleep(1)
    for _ in range(14):
        if any('الوزن (كيلو)' in x for x in texts()): break
        for t in ('كفاية راحة', 'اللي بعده'):
            if t in texts(): tap(t); break
        time.sleep(1)
    shot('train0'); time.sleep(1.3); shot('train'); x = [n for n in nodes() if 'EditText' in n[1]]; adb('shell', 'input', 'tap', str((int(x[0][3]) + int(x[0][5])) // 2), str((int(x[0][4]) + int(x[0][6])) // 2)); adb('shell', 'input', 'text', '20'); hide_keyboard(); shot('train2'); tap('خلصته', scroll=True); time.sleep(1); shot('train3'); tap('وقف'); time.sleep(1); tap('إنهاء التمرين', scroll=True); r = says('اتسجل'); top(); shot('trained'); down(); down(); down(); down(); shot('trained2'); return r
def books():
    top(); tap('الكتب'); time.sleep(1); shot('books'); says('في خطتك'); tap('اقرا الملخص المفصل', scroll=True); time.sleep(2); shot('book'); r = says('من وكيلي'); down(); shot('book2'); down(); down(); shot('book3'); return r
def alarms():
    top(); tap('التنبيهات وبياناتي'); time.sleep(1); shot('fit-set'); return ' | '.join(texts())[:300]
def howto(): into('التعلم', 'اتعلم أسرع وأذكى'); shot('howto'); return ' | '.join(texts())[:200]
def ways(): into('التعلم', 'مكتبة طرق التعلم'); shot('ways'); return says('طريقة')
def folder():
    into('التعلم', 'تحميل قوايم فيديوهات'); shot('lists'); tap('اختار فولدر'); time.sleep(4); shot('pick1'); print('   ', ' | '.join(texts())[:600])
    if not any('استخدام' in x or 'USE THIS' in x.upper() for x in texts()): raise Miss('no use button')
    made = next((x for x in texts() if 'إنشاء مجلد' in x or 'مجلد جديد' in x), None); print('   new folder', made)
    tap(made); time.sleep(2); box = next(n for n in nodes() if 'EditText' in n[1]); adb('shell', 'input', 'tap', str((int(box[3]) + int(box[5])) // 2), str((int(box[4]) + int(box[6])) // 2)); adb('shell', 'input', 'text', 'courses'); shot('pick2'); tap(next(x for x in texts() if x in ('حسنًا', 'حسناً', 'OK', 'موافق'))); time.sleep(3); shot('pick3')
    tap(next(x for x in texts() if 'استخدام' in x or 'USE THIS' in x.upper())); time.sleep(2); allow(); time.sleep(2); shot('picked'); return says('بيتحفظ في')
def slow(x):
    for i in range(0, len(x), 12): adb('shell', 'input', 'text', x[i:i + 12]); time.sleep(.7)
def saved():
    x = next(n for n in nodes() if 'EditText' in n[1]); adb('shell', 'input', 'tap', str((int(x[3]) + int(x[5])) // 2), str((int(x[4]) + int(x[6])) // 2)); time.sleep(1)
    slow(RAW + 'clip.mp4'); adb('shell', 'input', 'keyevent', '66'); slow(RAW + 'speech.mp4'); adb('shell', 'input', 'keyevent', '66'); slow(BIG); hide_keyboard(); tap('هات القايمة', scroll=True); time.sleep(5); shot('list'); tap('حمّل 3 فيديو', wait=40, scroll=True); r = says('نزل 3 من 3', 180); shot('list-done')
    for at in ('/data/media/0/courses', '/sdcard/courses'): print(at, adb('shell', f'find {at} -name "*.mp4" -exec ls -l {{}} +'), adb('shell', f'find {at} -name "*.mp4" -exec sha256sum {{}} +'))
    return r
for n, f in [('plan', plan), ('exercise', exercise), ('train', train), ('books', books)]: step(n, f)
print('sizes should be 81345 and 106575'); print('js log', adb('logcat', '-d', 'ReactNativeJS:V', 'AndroidRuntime:E', '*:S')[-3000:]); print('BAD LIST', bad)
