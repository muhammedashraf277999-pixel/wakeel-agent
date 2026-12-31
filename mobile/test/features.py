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
    for _ in range(4): adb('shell', 'input', 'swipe', '540', '700', '540', '2000', '200'); time.sleep(.5)
adb('root'); time.sleep(3); ports(); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); time.sleep(15)
adb('shell', 'setprop', 'persist.sys.locale', 'ar-EG'); adb('shell', 'setprop', 'ctl.restart', 'zygote'); time.sleep(60); adb('wait-for-device'); time.sleep(20); ports(); print('locale', adb('shell', 'getprop', 'persist.sys.locale').strip())
print(adb('install', '-r', sys.argv[2])); launch(); find('اعمل الحساب', wait=120)
type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); hide_keyboard(); tap('اعمل الحساب', scroll=True); find('وصّل المساعد الأول', wait=60)
tabs(); tap('المهام'); tap('وصّل المساعد الأول', wait=30); tap('FreeLLMAPI'); type_in('المفتاح', 'kkkk'); tap('جرّب الاتصال واحفظ', wait=30); find('خليه شغال والموبايل نايم')
print(adb('install', '-r', sys.argv[1])); adb('logcat', '-c'); launch(); time.sleep(10); tabs(); shot('home')
# A medicine is saved on a phone that never allowed notifications. Its alert has to come with the app away, the phone asleep, and the app killed.
def alerts(): return len(re.findall(r'NotificationRecord\([^\n]*channel=alerts', adb('shell', 'dumpsys', 'notification', '--noredact')))
def saved():
    go('مواعيد الدوا'); shot('dose-blocked'); says('التنبيهات مقفولة'); type_in('اسم الدوا', 'Concor'); tap('احفظ وفكرني', scroll=True); time.sleep(4); shot('dose-ask')
    allow(); time.sleep(1); top(); shot('dose-saved'); print('   ', says('التنبيه الجاي')); says('Concor'); says('خلّي التنبيه في ميعاده بالظبط'); adb('shell', 'cmd', 'appops', 'set', APP, 'SCHEDULE_EXACT_ALARM', 'allow'); return 'exact ' + adb('shell', 'cmd', 'appops', 'get', APP, 'SCHEDULE_EXACT_ALARM').strip()
def rings(day, first):
    def run():
        first(); had = alerts(); adb('shell', 'settings', 'put', 'global', 'auto_time', '0'); print('   clock', adb('shell', 'date', f'01{day:02}08582027.40').strip()); end = time.time() + 240
        while time.time() < end:
            if alerts() > had: when = adb('shell', 'date').strip(); shot(f'dose-rang-{day}'); return when
            time.sleep(4)
        print(adb('shell', 'dumpsys', 'alarm')[:0], re.findall(r'[^\n]*wakeel[^\n]*', adb('shell', 'dumpsys', 'alarm'))[:12]); raise Miss('no alert came')
    return run
def away(): adb('shell', 'input', 'keyevent', '3')
def asleep(): adb('shell', 'dumpsys', 'battery', 'unplug'); adb('shell', 'input', 'keyevent', '26'); time.sleep(2); print('   ', adb('shell', 'dumpsys', 'deviceidle', 'force-idle').strip())
def dead(): adb('shell', 'kill', '-9', adb('shell', 'pidof', APP).strip())
step('dose saved', saved); step('dose rings, app away', rings(4, away)); step('dose rings, asleep', rings(5, asleep)); step('dose rings, killed asleep', rings(6, dead))
adb('shell', 'dumpsys', 'deviceidle', 'unforce'); adb('shell', 'dumpsys', 'battery', 'reset'); adb('shell', 'input', 'keyevent', '224'); adb('shell', 'wm', 'dismiss-keyguard'); adb('shell', 'cmd', 'statusbar', 'expand-notifications'); time.sleep(2); shot('dose-shade'); adb('shell', 'cmd', 'statusbar', 'collapse'); launch(); time.sleep(5)
def ok_date(): shot('picker'); l = texts(); print('   picker', ' | '.join(l)[-200:]); tap(next(x for x in l if x.strip() in ('حسنًا', 'حسناً', 'OK', 'موافق', 'تم')))
def due():
    go('الأقساط والجمعيات'); type_in('الاسم', 'phone'); type_in('الدفعة كام؟', '500'); type_in('كام قسط؟', '10'); tap('احفظ', scroll=True); print('   ', says('ناقص')); time.sleep(3)
    tap('دوس تختار اليوم'); time.sleep(2); ok_date(); time.sleep(1); shot('due-form'); tap('احفظ', scroll=True); top(); shot('due'); return says('فاضل')
def circle():
    go('الأقساط والجمعيات')
    if not any('ضيف واحد' in x for x in texts()): tap('ضيف قسط أو جمعية أو سلفة')
    top(); tap('جمعية'); type_in('الاسم', 'work'); type_in('الدفعة كام؟', '1000'); type_in('كام واحد؟', '10'); tap('دوس تختار اليوم'); time.sleep(2); ok_date(); type_in('دورك رقم كام؟', '3'); tap('احفظ', scroll=True); top(); return says('work')
def event():
    tabs(); tap('المواعيد'); tap('موعد جديد'); type_in('الموعد', 'dentist'); tap('بكرة'); tap('احفظ الموعد', scroll=True); time.sleep(2); shot('event'); return says('dentist')
def focus(): go('إنتاجيتك'); tap('ابدأ التركيز', scroll=True); time.sleep(2); shot('focus'); return says('وقّف')
def scan(): tabs(); tap('الأقسام'); time.sleep(1); shot('sections'); return ''
def goal(): go('هدف التحويش'); type_in('بتحوش لإيه؟', 'laptop'); type_in('المبلغ', '20000'); tap('احسب وابدأ', scroll=True); top(); return says('laptop')
def chat(): tabs(); tap('الرئيسية'); tap('محادثاتك'); tap('محادثة جديدة'); type_in('اكتب رسالتك', 'hello'); tap('ابعت الرسالة'); return says('ANSWER hello', 60)
for n, f in [('due', due), ('circle', circle), ('event', event), ('focus', focus), ('goal', goal), ('chat', chat)]: step('use ' + n, f)
print('js log', adb('logcat', '-d', 'ReactNativeJS:V', 'AndroidRuntime:E', '*:S')[-3000:]); print('BAD LIST', bad)
