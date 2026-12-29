"""Pictures of the phone on an emulator: the gallery and the file window, a huge photo, a picture of another kind, closing without choosing, and a clearer picture made on the phone. photo.py new.apk [old.apk]"""
import os, subprocess, sys, time
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'emulator.py')).read().split("\nadb('root')")[0])
from PIL import Image, ImageDraw
def paper(w, h, name, **k):
    noise = Image.effect_noise((w // 4, h // 4), 60).resize((w, h)); im = Image.merge('RGB', (noise, noise, noise)).point(lambda v: 40 + v // 3); d = ImageDraw.Draw(im)
    for i in range(12): d.rectangle((w // 10, h // 14 * (i + 1), w * 9 // 10 - i * w // 30, h // 14 * (i + 1) + h // 60), fill=(235, 230, 210))
    im.save(name, **k); return name
def written(req):
    sent = [m['content'] for m in req['messages'] if isinstance(m['content'], list)]
    if sent: return {'role': 'assistant', 'content': f'SAW {sum(p["type"] == "image_url" for p in sent[-1])}'}
    if 'One person wrote' in str(req['messages'][0]['content']): return {'role': 'assistant', 'content': '{"tasks":[]}'}
def shows(label, wait=40):
    end = time.time() + wait
    while time.time() < end:
        if any(label in t or label in d for t, _, d, *_ in nodes()): return True
        time.sleep(1)
    return False
def hit(test, wait=30):
    end = time.time() + wait
    while time.time() < end:
        for t, _, d, *b in nodes():
            if test(t, d): x1, y1, x2, y2 = map(int, b); adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(2); return True
        time.sleep(1)
    return False
back = lambda: (adb('shell', 'input', 'keyevent', '4'), time.sleep(3))

adb('root'); time.sleep(3); ports(); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); time.sleep(15)
paper(6000, 8000, 'big.jpg', quality=97); paper(900, 1200, 'small.jpg', quality=85); paper(900, 1200, 'scan.bmp'); print('big photo', os.path.getsize('big.jpg'))
for f, to in (('big.jpg', 'DCIM'), ('small.jpg', 'Pictures'), ('scan.bmp', 'Download')): print(adb('push', f, f'/sdcard/{to}/{f}').strip()[-80:])
adb('shell', 'content', 'call', '--method', 'scan_volume', '--uri', 'content://media', '--arg', 'external_primary'); time.sleep(5)
old = len(sys.argv) > 2
print(adb('install', '-r', sys.argv[2 if old else 1])); adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS'); launch(); find('اعمل الحساب', wait=120)
type_in('اسمك', 'Test'); type_in('كلمة المرور', 'testpass2026'); tap('اكتبها تاني', edit=True); adb('shell', 'input', 'text', 'testpass2026'); hide_keyboard(); tap('اعمل الحساب', scroll=True); find('أعمل لك إيه النهارده؟', wait=60)
tap('المهام'); tap('وصّل المساعد الأول', wait=30); tap('FreeLLMAPI'); type_in('المفتاح', 'kkkk'); tap('جرّب الاتصال واحفظ', wait=30); find('خليه شغال والموبايل نايم'); tabs(); tap('الرئيسية')
if old:
    for name in ('small.jpg', 'big.jpg'):
        tap('أرفق صورة'); time.sleep(4); shot(f'old-{name[:3]}'); print('old window:', [t for t, *_ in nodes() if t][:14]); got = hit(lambda t, d: t == name or name in d, 15); print('old', name, 'chosen' if got else 'NOT SEEN IN THE WINDOW')
        if got: print('old', name, 'attached' if shows('صورة 1', 60) else 'NOTHING HAPPENED'); shot(f'old-{name[:3]}-after')
        else: back(); back(); launch(); time.sleep(3); tabs(); tap('الرئيسية')
        if shows('صورة 1', 3): tap('صورة 1')
    print(adb('install', '-r', sys.argv[1])); launch(); time.sleep(8); tabs(); tap('الرئيسية')
tap('أرفق صورة'); time.sleep(4); shot('gallery'); print('new window:', [(t, d) for t, _, d, *_ in nodes() if t or d][:20]); back(); find('أعمل لك إيه النهارده؟')
if shows('صورة 1', 2): fail('closing the gallery attached something')
print('ok  the gallery opens and closes without a choice')
tap('أرفق صورة'); time.sleep(4); photos = [(int(b[0]) + int(b[2])) // 2 for t, _, d, *b in nodes() if d.startswith('Photo taken')], [(int(b[1]) + int(b[3])) // 2 for t, _, d, *b in nodes() if d.startswith('Photo taken')]
if len(photos[0]) < 2: fail('the gallery shows no pictures')
for x, y in list(zip(*photos))[:2]: adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(1.5)
shot('chosen')
if not hit(lambda t, d: t.startswith('Add') or t.startswith('Done')): fail('no button to add the pictures')
if not shows('صورة 2', 90): fail('the pictures were not attached')
shot('attached'); print('ok  two pictures from the gallery, one of them huge, are attached together')
tap('حسّن الصورة'); tap('ابعت الرسالة')
if not shows('محسّنة', 150): fail('no clearer picture came')
time.sleep(5); shot('clear'); print('ok  the pictures are made clearer on the phone')
tap('أرفق', wait=20); time.sleep(1); shot('adds'); tap('أرفق ملف'); time.sleep(4); shot('files')
if not hit(lambda t, d: t == 'scan.bmp' or 'scan.bmp' in d, 20): hit(lambda t, d: d == 'Show roots', 5); shot('roots'); hit(lambda t, d: t == 'Downloads', 10); hit(lambda t, d: t == 'scan.bmp', 20) or fail('the file window does not show the picture')
if not shows('صورة 1', 60): fail('the picture chosen as a file was not attached')
shot('file'); print('ok  a picture of another kind chosen as a file is attached as a picture')
