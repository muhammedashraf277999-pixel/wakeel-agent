"""The app lock on an emulator with a PIN: the phone's question must come back however the app was left. lock.py new.apk [old.apk]"""
import os, re, sys, time
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'emulator.py')).read().split("\nadb('root')")[0])
PIN = '2580'
def windows(): return adb('shell', 'dumpsys', 'window', 'windows')
def asks(wait=12):
    """Whether the phone's own fingerprint or PIN question is on the screen."""
    end = time.time() + wait
    while time.time() < end:
        if re.search(r'Window\{[^}]*(BiometricPrompt|AuthContainer)', windows()) or 'ConfirmDeviceCredential' in windows(): return True
        time.sleep(1)
    return False
def pin(): time.sleep(2); adb('shell', 'input', 'text', PIN); adb('shell', 'input', 'keyevent', '66'); time.sleep(4)
def texts(): return [t for t, *_ in nodes()]
def shut(): return 'وكيلي مقفول' in texts()
def home(): adb('shell', 'input', 'keyevent', '3')
def stop(): adb('shell', 'am', 'force-stop', APP); time.sleep(2)
def leave_early(gap):
    """Opens the app and leaves while it is still asking the phone, then comes back."""
    stop(); launch(); time.sleep(gap); home(); time.sleep(5); launch(); time.sleep(4)
def stuck():
    """The gaps after which the button does nothing."""
    bad = []
    for gap in (0.4, 0.8, 1.2, 1.6, 2, 2.5, 3, 3.5, 4, 5):
        leave_early(gap)
        if not asks(4) and shut():
            tap('افتح', wait=20)
            if not asks(8): bad.append(gap); shot(f'stuck-{gap}')
        print('left after', gap, 'stuck' if gap in bad else 'asks')
    return bad

adb('root'); time.sleep(3); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'); time.sleep(15)
first = sys.argv[2] if len(sys.argv) > 2 else sys.argv[1]
print(adb('install', '-r', first)); adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS'); adb('shell', 'locksettings', 'set-pin', PIN)
launch(); find('اعمل الحساب', wait=120); type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); hide_keyboard(); tap('اعمل الحساب', scroll=True); find('أعمل لك إيه النهارده؟', wait=60)
tap('الإعدادات'); tap('القفل وكلمة المرور وسجل النشاط', scroll=True); find('قفل التطبيق'); tap('شغال')
if not asks(): print(re.findall(r'Window\{[^}]*}', windows())); fail('switching the lock on asked for nothing')
shot('switch'); pin(); print('lock on')
stop(); launch()
if not asks(40): fail('no question at the start')
pin(); shot('opened')
if shut(): fail('the PIN did not open the app')
print('ok  opens with the PIN')
if first != sys.argv[1]:
    print('old version stuck after:', stuck()); print(adb('install', '-r', sys.argv[1])); print('ok  the new version goes over it')
bad = stuck()
if bad: fail(f'the button does nothing after leaving at {bad}')
print('ok  asks again however early the app was left')
# Pressed again while a question is up, then answered.
adb('shell', 'input', 'keyevent', '4'); time.sleep(3)
for _ in range(3): tap('افتح', wait=20); time.sleep(1); adb('shell', 'input', 'keyevent', '4'); time.sleep(2)
tap('افتح'); asks() or fail('no question after closing it three times'); pin()
if shut(): fail('stays shut after the PIN')
print('ok  opens after the question was closed again and again')
# Away for longer than the lock allows, then without any PIN on the phone.
home(); time.sleep(35); launch(); asks() or fail('no question after a long time away'); pin(); print('ok  asks after a long time away') if not shut() else fail('shut after coming back')
adb('shell', 'locksettings', 'clear', '--old', PIN); stop(); launch(); find('وكيلي مقفول', wait=60); tap('افتح بكلمة مرور حسابك'); type_in('كلمة مرور حسابك في وكيلي', 'wrongpass1'); tap('ادخل'); find('كلمة المرور غير صحيحة'); shot('wrong')
tap('كلمة مرور حسابك في وكيلي', edit=True); adb('shell', 'input', 'keyevent', '123', *['67'] * 12); type_in('كلمة مرور حسابك في وكيلي', 'testpass2026'); tap('ادخل'); time.sleep(4)
if shut(): fail('the password did not open the app')
shot('end'); print('ok  opens with the account password when the phone has no lock')

# A screen that breaks (a route of this branch only).
def boom(): adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'wakeel://boom', APP); find('حصلت مشكلة في الشاشة دي', wait=30)
boom(); shot('boom'); tap('ارجع للرئيسية'); find('وكيلي مقفول', wait=30); print('ok  a broken screen has a way back, and the lock still asks')
boom(); was = adb('shell', 'pidof', APP).strip(); tap('اقفل وافتح من جديد'); find('وكيلي مقفول', wait=60); now = adb('shell', 'pidof', APP).strip(); print(was, now)
if not now or was == now: fail('the app did not start again')
print('ok  closes and opens again by itself')
