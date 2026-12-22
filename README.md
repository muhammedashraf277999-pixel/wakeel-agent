# وكيلي

وكيل ذكاء اصطناعي شخصي: تكتب المهمة من تطبيق أندرويد أو تيليجرام، فينفذها السيرفر ويرسل النتيجة.

- `server/` واجهة API (Next.js) وعامل التنفيذ وقاعدة البيانات
- `mobile/` تطبيق أندرويد (Expo)
- `deploy/` التشغيل بـ Docker Compose

## التشغيل على سيرفر (Ubuntu، ذاكرة 4 جيجا مفضلة)

1. ثبّت [Docker](https://docs.docker.com/engine/install/) وافتح المنفذين 80 و443.
2. نفّذ `./deploy/wakeel.sh install` واتبع الأسئلة. لو مفيش دومين، السكربت يستخدم عنواناً مجانياً من sslip.io.
3. امسح كود QR بتطبيق Google Authenticator.
4. نفّذ `./deploy/wakeel.sh models-open`، وأضف مفاتيح المزودين المجانية في FreeLLMAPI، وانسخ مفتاحه الموحد. بعدها `models-close`.
5. في التطبيق: سجّل الدخول، ثم الإعدادات ← إضافة مزود، والصق المفتاح.

احتفظ بنسخة خاصة من `deploy/.env`. بدون `MASTER_KEY` لا يمكن قراءة البيانات.

## التطوير

- `cd server && npm ci && npm run build && npm test` (يحتاج PostgreSQL 16 وRedis على الجهاز)
- `cd mobile && npm ci && npx expo run:android`

FreeLLMAPI مخصص للاستخدام الشخصي والتجربة. قبل بيع الخدمة استخدم مزوداً مدفوعاً.
