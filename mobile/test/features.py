"""Opens every newer screen on a phone that was updated from an older version, and uses it. features.py new.apk old.apk"""
import os, sys, time
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'emulator.py')).read().split("\nadb('root')")[0])
class Miss(Exception): pass
def fail(why): raise Miss(why)
globals()['fail'] = fail
bad = []
back = lambda: (adb('shell', 'input', 'keyevent', '4'), time.sleep(2))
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
    tap('السماح'); time.sleep(3); top(); shot('dose-saved'); print('   ', says('التنبيه الجاي')); says('Concor'); return says('التنبيه في ميعاده')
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
LIST = ['يومك', 'إنتاجيتك', 'مواعيد الدوا', 'الصحة والرياضة', 'الأكل والمشتريات', 'متابعة سعر منتج', 'الاشتراكات والضمانات', 'الأقساط والجمعيات', 'هدف التحويش', 'فواتير البيت', 'صيانة العربية والأجهزة', 'مناسبات العيلة', 'حاسبة الزكاة', 'الورد اليومي', 'قارئ الباركود', 'كاشف النصب', 'مجلس الآراء', 'يكتب بأسلوبك', 'يومياتك', 'شجرة العيلة']
for i, n in enumerate(LIST):
    def one():
        go(n); time.sleep(2); shot(f'open-{i:02}'); l = texts()
        if 'المساعد الشخصي' in l or n not in l: raise Miss('did not open')
        return f'{len(l)} texts'
    step(f'open {n}', one)
def goal(): go('هدف التحويش'); type_in('بتحوش لإيه؟', 'laptop'); type_in('المبلغ', '20000'); tap('احسب وابدأ', scroll=True); top(); return says('laptop')
def water(): go('الصحة والرياضة'); tap('كوباية'); return says('1 من')
def pressure(): go('الصحة والرياضة'); type_in('الكبير', '120'); type_in('الصغير', '80'); tap('احفظ', scroll=True); return says('120/80')
def med(): go('مواعيد الدوا'); tap('دوا جديد'); type_in('اسم الدوا', 'Panadol'); tap('احفظ وفكرني', scroll=True); top(); return says('Panadol')
def habit(): go('إنتاجيتك'); type_in('عادة جديدة', 'walking'); tap('ضيف', scroll=True); return says('walking')
def focus(): go('إنتاجيتك'); tap('ابدأ التركيز', scroll=True); return says('وقّف')
def due(): go('الأقساط والجمعيات'); l = [n for n in nodes() if 'EditText' in n[1]]; print('   fields', [(x[0], x[2]) for x in l]); type_in(l[0][2] or l[0][0], 'phone'); type_in((l[1][2] or l[1][0]), '500'); tap('احفظ', scroll=True); top(); return says('phone')
def occ(): go('مناسبات العيلة'); type_in('مين؟', 'Mona'); type_in('التاريخ', '1970-03-14'); tap('احفظ', scroll=True); top(); return says('Mona')
def bill(): go('فواتير البيت'); type_in('المبلغ', '420'); tap('احفظ وقارن', scroll=True); top(); return says('420')
def city(): go('يومك'); tap('القاهرة'); return says('مواقيت')
def food(): go('الأكل والمشتريات'); l = [n for n in nodes() if 'EditText' in n[1]]; type_in(l[0][2] or l[0][0], 'milk'); tap('ضيف'); return says('milk')
def zakat(): go('حاسبة الزكاة'); l = [n for n in nodes() if 'EditText' in n[1]]; type_in(l[0][2] or l[0][0], '900000'); return says('22,500')
for n, f in [('goal', goal), ('water', water), ('pressure', pressure), ('med', med), ('habit', habit), ('focus', focus), ('due', due), ('occasion', occ), ('bill', bill), ('city', city), ('food', food), ('zakat', zakat)]: step('use ' + n, f)
# The words chips at the top of a section, and the chat asked for the same things.
def chip(): tabs(); tap('الأقسام'); tap('المساعد الشخصي', scroll=True); tap('اكتب رسالة'); time.sleep(1); shot('chip'); return ' | '.join(texts())[:300]
step('chip', chip)
def chat(): tabs(); tap('الرئيسية'); tap('محادثاتك'); tap('محادثة جديدة'); type_in('اكتب رسالتك', 'hello'); tap('ابعت الرسالة'); return says('ANSWER hello', 60)
step('chat', chat)
def quick(): go('الصحة والرياضة'); type_in('قولها وأنا أسجلها', '130/85'); tap('سجلها'); return ' | '.join(texts())[:300]
def scam(): go('كاشف النصب'); type_in('الرسالة أو العرض', 'http://faceb00k-win.xyz/a'); tap('افحصها', scroll=True); return says('faceb00k-win', 40)
def kin(): go('شجرة العيلة'); type_in('الاسم', 'Kamel'); tap('ضيفه للشجرة', scroll=True); return says('Kamel')
def marked():
    print(adb('shell', 'am', 'start', '-a', 'android.intent.action.PROCESS_TEXT', '-t', 'text/plain', '--es', 'android.intent.extra.PROCESS_TEXT', 'hello%sfrom%sa%spage', '-p', APP)); time.sleep(5); shot('marked'); return says('أعمل إيه بده؟')
def assist(): print(adb('shell', 'am', 'start', '-a', 'android.intent.action.ASSIST', '-p', APP)); time.sleep(5); shot('assist'); return ' | '.join(texts())[:300]
def tile():
    adb('shell', 'cmd', 'statusbar', 'add-tile', APP + '/app.wakeel.core.TalkTile'); time.sleep(3); launch(); time.sleep(4); print(adb('shell', 'cmd', 'statusbar', 'click-tile', APP + '/app.wakeel.core.TalkTile')); time.sleep(6); shot('tile'); return ' | '.join(texts())[:300]
def ways(): tabs(); tap('الأقسام'); tap('ظبط الوكيل', scroll=True); tap('اختصارات الموبايل', scroll=True); time.sleep(2); shot('ways'); return says('المساعد الأساسي')
for n, f in [('quick', quick), ('scam', scam), ('kin', kin), ('ways', ways), ('marked', marked), ('assist', assist), ('tile', tile)]: step('new ' + n, f)
print('js log', adb('logcat', '-d', 'ReactNativeJS:V', 'AndroidRuntime:E', '*:S')[-3000:]); print('BAD LIST', bad)
