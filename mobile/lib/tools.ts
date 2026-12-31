import type { Href } from 'expo-router'
import type { IconName } from '../components/ui'
import { hasBackground, hasControl } from './background'
import { experts } from './experts'
import { t } from './i18n'

/** Icon, name, screen, and other words a person may search by. */
export type Tool = [IconName, string, Href & string, string]
/** A request the section writes well for the person: they give the subject only. */
export type Start = { label: string; hint: string; want: string }
export type Section = { id: string; icon: IconName; title: string; about: string; starts: Start[]; lists: { title: string; list: Tool[] }[] }
const cite = 'كل رقم ومعلومة برابط مصدرها، واللي مش متأكد منه قول إنه تقدير وإزاي حسبته.'
/** The parts of the app. Every tool lives in one of them. */
export const sections = (): Section[] => [
  { id: 'learn', icon: 'school', title: t('التعلم', 'Learning'), about: t('كورسات وشرح ومراجعة ولغات', 'Courses, lessons, review and languages'), starts: [
    { label: t('اشرحلي', 'Explain'), hint: t('الفرق بين التضخم والركود', 'The difference between inflation and recession'), want: 'اشرح لي الموضوع ده من الصفر كأنك أستاذ شاطر: الفكرة بكلام بسيط، ومثال من الحياة، ومثال عملي، والأخطاء المشهورة، وفي الآخر 3 أسئلة تتأكد بيهم إني فهمت.' },
    { label: t('خطة مذاكرة', 'Study plan'), hint: t('ثانوية عامة فيزياء، فاضل 60 يوم، 3 ساعات في اليوم', 'Physics, 60 days left, 3 hours a day'), want: 'اعمل لي خطة مذاكرة في جدول أسبوع بأسبوع: هذاكر إيه، وأراجع إمتى، وأختبر نفسي إزاي. لو ناقص معلومة تفرق اسألني قبل ما تبدأ.' },
    { label: t('لخص فيديو', 'Summarize a video'), hint: t('الصق رابط الفيديو', 'Paste the video link'), want: 'اتفرج على الفيديو ده بـ watch_video، ولخصه شرح وافي: الفكرة، وأهم النقاط بتوقيتها، والخطوات العملية، واللي أعمله بعده.' },
  ], lists: [{ title: t('الأدوات', 'Tools'), list: [
      ['school', t('اتعلم حاجة جديدة', 'Learn something new'), '/learn', 'كورس كورسات دروس مذاكرة شرح مادة امتحان مسألة course lesson study exam'],
      ['bulb', t('اتعلم أسرع وأذكى', 'Learn faster and smarter'), '/howto', 'طرق التعلم مذاكرة تركيز حفظ مراجعة بحث معلومة مصادر how to learn study methods memory search'],
      ['download', t('تحميل قوايم فيديوهات', 'Save video lists'), '/lists', 'حمل نزل فيديوهات كورسات قائمة تشغيل كورس مجاني جامعة download playlist course videos offline free mit stanford harvard'],
      ['book', t('مكتبة طرق التعلم', 'Ways of learning'), '/ways', 'كورس تعلم كيف تتعلم فاينمان بومودورو قصر الذاكرة كورنيل لايتنر feynman pomodoro cornell leitner learning how to learn'],
      ['albums', t('كروت المراجعة', 'Study cards'), '/cards', 'حفظ فلاش flashcards review'],
      ['language', t('مدرس لغات', 'Language tutor'), '/tutor', 'إنجليزي محادثة نطق english speaking'],
      ['library', t('مكتبتي', 'My library'), '/library', 'محفوظ إجابات بحث saved answers'],
      ['trophy', t('تقدمي', 'My progress'), '/progress', 'هدف نقط أيام goal streak'],
  ] }] },
  { id: 'research', icon: 'telescope', title: t('البحث العميق', 'Deep research'), about: t('النت كله، ومتابعة يومية، وتأكيد المعلومات', 'The whole web, a daily follow-up and fact checking'), starts: [
    { label: t('قارن', 'Compare'), hint: t('أحسن 3 موبايلات تحت 15 ألف', 'The best three phones under $300'), want: `ابحث بـ read_web وقارن لي في جدول، وبعده ترشيحك وليه، ولمين الاختيار التاني أنسب. ${cite}` },
    { label: t('اتأكد من معلومة', 'Check a fact'), hint: t('هل القهوة بترفع الضغط؟', 'Does coffee raise blood pressure?'), want: 'اتأكد من الكلام ده بـ check_facts من أكتر من مصدر: مؤكد ولا غلط ولا مختلف عليه، ومين قال إيه بالروابط.' },
    { label: t('آخر المستجدات', 'What is new'), hint: t('الطاقة الشمسية في مصر', 'Solar power in Egypt'), want: `ابحث بـ read_web عن آخر المستجدات في الموضوع ده، ورتبها من الأحدث بالتواريخ، وقول إيه اللي اتغير ومعناه إيه بالنسبة لي. ${cite}` },
  ], lists: [{ title: t('الأدوات', 'Tools'), list: [
      ['telescope', t('ابحث في النت', 'Search the web'), '/research', 'بحث عميق تقرير مصادر مواقع مقارنة deep research report sources'],
      ['newspaper', t('المتابعة اليومية', 'Daily follow-up'), '/news', 'أخبار كل يوم نشرة جرايد مواقع صفحات أسعار متابعة مراقب ملخص brief papers news watch prices'],
      ['git-network', t('خريطة ذهنية', 'Mind map'), '/expert/map', 'خريطة ذهنية رسمة أفكار مذاكرة mind map ideas diagram'],
      ['bar-chart', t('تحليل جدول', 'Analyze a table'), '/table', 'إكسل اكسيل رسم بياني أرقام excel csv chart'],
  ] }] },
  { id: 'business', icon: 'trending-up', title: t('التسويق والبيزنس', 'Marketing and business'), about: t('دراسة سوق ومنافسين وخطط ومحتوى وشغل', 'Markets, competitors, plans, content and jobs'), starts: [
    { label: t('دراسة جدوى', 'Feasibility'), hint: t('مغسلة عربيات في طنطا بـ 300 ألف', 'A car wash with a $10,000 budget'), want: `اعمل دراسة جدوى مبدئية: ابحث بـ read_web عن الأسعار والمنافسين والتراخيص، واحسب بـ calculate تكاليف البداية والشهر ونقطة التعادل في جدول، وبعدها 3 سيناريوهات والمخاطر، وقرارك: يستاهل ولا لأ وليه. ${cite}` },
    { label: t('المنافسين', 'Competitors'), hint: t('محلات القهوة المختصة في المنصورة', 'Specialty coffee shops in my city'), want: `ابحث بـ read_web عن المنافسين في المجال ده، وحطهم في جدول: بيقدموا إيه، وبكام، وقوتهم، وضعفهم، وبعده الفرصة اللي محدش واخدها. ${cite}` },
    { label: t('خطة تسويق', 'Marketing plan'), hint: t('متجر هدوم أطفال أونلاين، ميزانية 5 آلاف في الشهر', 'An online kids clothes shop, $200 a month'), want: 'اعمل خطة تسويق 30 يوم: الجمهور، والرسالة، والقنوات وليه، وجدول أسبوع بأسبوع، وتوزيع الميزانية، و3 أرقام أقيس بيهم. لو ناقص معلومة تفرق اسألني قبل ما تبدأ، وما تخترعش أرقام سوق.' },
    { label: t('طوّر شغلي', 'Improve my business'), hint: t('كافيه صغير، الزباين بتقل بعد الساعة 6', 'A small café that empties after 6 pm'), want: 'شخّص الحالة دي زي مستشار: الأسباب المحتملة وإزاي أتأكد من كل واحد، وبعدها 5 حلول مرتبة بالأثر والتكلفة، وأول خطوة أعملها الأسبوع ده.' },
  ], lists: [{ title: t('الأدوات', 'Tools'), list: [
      ['flash', t('شغل جاهز بضغطة', 'Ready-made work'), '/ready', 'عرض سعر خطة محتوى دراسة جدوى حملة تقرير شرائح بوربوينت وصف منتجات 90 يوم quote plan campaign slides'],
      ['color-palette', t('هوية البراند', 'Brand identity'), '/brand', 'لوجو شعار ألوان شركة نشاط logo colors company'],
      ['pricetags', t('كتالوج المنتجات', 'Product catalogue'), '/goods', 'كتالوج بضاعة منتجات أسعار محل صور catalog products shop prices'],
      ['megaphone', t('وكيل المحتوى', 'Content agent'), '/content', 'بوست منشور سكريبت فيديو إعلان post script ad'],
      ['calendar-number', t('تقويم المنشورات', 'Posts calendar'), '/posts', 'بوست منشور نشر ميعاد جدول محتوى schedule post publish'],
      ['analytics', t('محلل البيزنس', 'Business analyst'), '/analyst', 'مبيعات أرباح تسعير توقع أرقام sales profit forecast analysis'],
      ['document-attach', t('مراجعة عقد', 'Contract review'), '/review', 'عقد مستند بنود مخاطر محامي قانون contract clause risk legal'],
      ['briefcase', t('وكيل الشغل', 'Job agent'), '/job', 'وظيفة وظائف سيرة ذاتية مقابلة cv interview'],
      ['documents', t('قوالب ملفات', 'File templates'), '/templates', 'فاتورة سيرة ذاتية خطاب إجازة إيصال ميزانية invoice cv letter receipt budget'],
  ] }] },
  { id: 'assistant', icon: 'person-circle', title: t('المساعد الشخصي', 'Personal assistant'), about: t('مواعيد ومهام ومصاريف وملفات وأوامر بالصوت', 'Calendar, tasks, spending, files and voice'), starts: [
    { label: t('رتب يومي', 'Plan my day'), hint: t('عندي اجتماع 11 وعايز أخلص التقرير وأروح الجيم', 'A meeting at 11, a report to finish and the gym'), want: 'شوف مواعيدي بـ list_events، ورتب لي اليوم ده بالساعات مع وقت راحة، وقول إيه يتأجل لو الوقت ضيق. ما تضيفش مواعيد غير لما أوافق.' },
    { label: t('اكتب رسالة', 'Write a message'), hint: t('اعتذار للمدير عن تأخير التقرير يومين', 'An apology to my manager for a late report'), want: 'اكتب لي الرسالة دي جاهزة للنسخ، بنسختين: واحدة رسمية وواحدة ودودة. قصيرة ومن غير كلام محفوظ. ما تبعتهاش.' },
    { label: t('خطة', 'A plan'), hint: t('أنقل شقة خلال شهر', 'Move to a new flat within a month'), want: 'اعمل لي خطة تنفيذ خطوة بخطوة بمواعيد في جدول، واللي محتاجه لكل خطوة، وإيه ممكن يعطلها. لو ناقص معلومة تفرق اسألني قبل ما تبدأ.' },
  ], lists: [{ title: t('مستشارينك', 'Your advisers'), list: [
      ['shield-half', t('كاشف النصب', 'Scam check'), '/scam', 'نصب احتيال رسالة رابط لينك عرض مضمون هاكر scam fraud phishing link'],
      ...experts().filter(e => e.id !== 'map').map((e): Tool => [e.icon, e.title, `/expert/${e.id}`, e.words]),
      ['create', t('يكتب بأسلوبك', 'Writes like you'), '/style', 'أسلوب كتابة رسايل ردود طريقتي style voice writing messages'],
  ] }, { title: t('يومك ومهامك', 'Your day and tasks'), list: [
      ['journal', t('يومياتك', 'Your diary'), '/diary', 'يوميات مذكرات مزاج صوت شهر diary journal mood'],
      ['git-branch', t('شجرة العيلة', 'Family tree'), '/family', 'عيلة قرايب أجداد صور حكايات كتاب family ancestors'],
      ['partly-sunny', t('يومك', 'Your day'), '/day', 'طقس جو حرارة مطر صلاة أذان مواقيت دولار عملات دهب ذهب أسعار تنبيه weather prayer currency gold alert today'],
      ['timer', t('إنتاجيتك', 'Your focus'), '/focus', 'تركيز بومودورو مؤقت عادات عادة ملاحظات نوت قايمة مشتريات إنتاجية focus pomodoro habits notes lists productivity'],
      ['medkit', t('مواعيد الدوا', 'Medicine times'), '/meds', 'دواء أدوية علاج جرعة حباية روشتة تذكير medicine pills dose'],
      ['nutrition', t('خطة صحتك', 'Your health plan'), '/fit', 'رجيم دايت تخسيس وزن أكل مصري سعرات تمارين بيت هادية من غير تنطيط diet plan lose weight home exercise'],
      ['fitness', t('الصحة والرياضة', 'Health and exercise'), '/health', 'وزن ضغط سكر مية تمرين سعرات رياضة دكتور قياس weight pressure sugar water workout calories'],
      ['restaurant', t('الأكل والمشتريات', 'Food and shopping'), '/food', 'طبخ غدا عشا فطار تلاجة وصفة سوبر ماركت cook recipe fridge groceries'],
      ['pricetag', t('متابعة سعر منتج', 'Price watch'), '/prices', 'رخص خصم نزل متجر شراء تخفيض discount shop price drop'],
      ['shield-half', t('الاشتراكات والضمانات', 'Subscriptions and warranties'), '/renewals', 'تجديد ضمان جواز رخصة صلاحية انتهاء فاتورة renew warranty passport expiry'],
      ['card', t('الأقساط والجمعيات', 'Installments and debts'), '/dues', 'قسط جمعية سلفة دين ديون مديون ليا عليا loan debt circle'],
      ['flag', t('هدف التحويش', 'Saving goal'), '/goals', 'أحوش تحويش توفير ادخار فلوس save money goal'],
      ['flash', t('فواتير البيت', 'Home bills'), '/homebills', 'كهربا مية غاز عداد استهلاك قراية نت تليفون electricity water gas meter'],
      ['construct', t('صيانة العربية والأجهزة', 'Upkeep'), '/upkeep', 'زيت فلتر كاوتش سيارة تكييف غسالة عداد كيلومتر car oil filter service'],
      ['gift', t('مناسبات العيلة', 'Family occasions'), '/occasions', 'عيد ميلاد جواز هدية تهنئة birthday anniversary gift'],
      ['calculator', t('حاسبة الزكاة', 'Zakat'), '/zakat', 'زكاة مال دهب ذهب نصاب gold'],
      ['book', t('الورد اليومي', 'Daily wird'), '/wird', 'أذكار الصباح المساء قرآن ختمة ورد مصحف adhkar quran'],
      ['barcode', t('قارئ الباركود', 'Barcode reader'), '/barcode', 'منتج كود سكان سعر scan product code'],
      ['briefcase', t('العملاء والمشاريع', 'Clients and projects'), '/spaces', 'عميل عملاء مشروع مساحة مساحات فولدر قفل بصمة متابعة client customer room lock'],
      ['receipt', t('الفواتير وعروض السعر', 'Invoices and quotes'), '/bills', 'فاتورة فواتير دفع متأخر عرض سعر تحصيل فلوس invoice quote paid late'],
      ['stats-chart', t('تقرير الأسبوع', 'Weekly report'), '/weekly', 'أسبوعي شغل مصاريف ملخص week report'],
      ['rocket', t('المشاريع والأهداف', 'Projects and goals'), '/projects', 'هدف مشروع خطوات ينفذ لوحده مستقل goal project autonomous tasks'],
      ['people-circle', t('مساعد الاجتماعات', 'Meeting assistant'), '/meeting', 'اجتماع محضر تسجيل قرارات meeting minutes recording'],
      ['swap-horizontal', t('ترجمة فورية بين اتنين', 'Live translation for two'), '/translate', 'مترجم صوت لغة محادثة سياحة interpreter translate voice'],
      ['mic', t('كلّمه بصوتك', 'Talk to it'), '/talk', 'صوت مكالمة محادثة صوتية أوامر اتكلم voice call speak command'],
      ['calendar', t('المواعيد والتذكير', 'Calendar and reminders'), '/events', 'تذكير تنبيه جدول ترتيب اليوم reminder plan'],
      ['chatbubbles', t('محادثاتك', 'Your chats'), '/chats', 'شات محادثة قديمة سجل كلام chat history'],
      ['moon', t('مراجعة المساء', 'Evening wrap-up'), '/evening', 'خلص متأخر آخر اليوم ملخص نقل تأجيل evening late done postpone day'],
      ['wallet', t('المصاريف', 'Spending'), '/expenses', 'فلوس حساب صرفت ميزانية money budget'],
      ['bookmark', t('قائمتي الثابتة', 'My list'), '/saved', 'مهام متكررة محفوظة repeat saved'],
      ['git-network', t('مهام متسلسلة', 'Task chain'), '/flow', 'خطوات سلسلة steps'],
      ['cloud-offline', t('من غير إنترنت', 'Without internet'), '/offline', 'اوفلاين نت مقطوع offline'],
  ] }, { title: t('ملفاتك', 'Your files'), list: [
      ['folder', t('ملفاتي', 'My files'), '/files', 'رفع تلخيص ترجمة وورد صور upload summarize'],
      ['document-attach', t('أدوات PDF', 'PDF tools'), '/pdf', 'دمج تقسيم تحويل وورد صفحات بي دي اف merge split convert word'],
      ['aperture', t('اسأل بالكاميرا', 'Ask with the camera'), '/look', 'صورة كاميرا اسأل ايه ده منتج مسألة camera photo ask what is this'],
      ['camera', t('ماسح الورق', 'Document scanner'), '/scanner', 'سكانر تصوير ورق مستند كاميرا إكسل جدول scan paper pdf excel'],
      ['scan', t('نص من صورة', 'Text from a picture'), '/scan', 'قراءة فاتورة ورقة تصوير ocr صورة نص عربي receipt read'],
      ['folder-open', t('فولدر الشغل', 'Work folder'), '/folder', 'ملفات الجهاز device'],
  ] }, { title: t('فريقك وأدواتك', 'Your team and tools'), list: [
      ['people', t('فريق الوكلاء', 'Agent team'), '/agents', 'وكيل مبرمج مترجم coder translator'],
      ['construct', t('أدواتي الخاصة', 'My own tools'), '/gadgets', 'اعمل أداة حاسبة محول مولد create calculator converter'],
  ] }] },
  { id: 'studio', icon: 'videocam', title: t('الاستوديو', 'Studio'), about: t('سكريبتات فيديو وصور وتصميمات', 'Video scripts, pictures and designs'), starts: [
    { label: t('سكريبت بالمشاهد', 'A script in scenes'), hint: t('فيديو دقيقة عن فوايد المشي', 'A one-minute video on the benefits of walking'), want: 'اكتب سكريبت فيديو بالعامية المصرية، أول 3 ثواني جملة تشد، وبعدها جدول بأعمدة: المشهد، الثواني، اللي بيتقال، اللي بيظهر، زاوية الكاميرا وحركتها، المكتوب على الشاشة. الكلام زي ما الناس بتتكلم، ولو فيه معلومة علمية أو رقم اتأكد منها بـ check_facts واذكر المصدر بعد الجدول.' },
    { label: t('أفكار فيديوهات', 'Video ideas'), hint: t('قناة طبخ لطلبة الجامعة', 'A cooking channel for students'), want: 'هات 10 أفكار فيديو مختلفة فعلاً عن بعض في جدول: العنوان، وأول جملة، وليه هيتشاف، وأسهل طريقة أصوره بيها. وفي الآخر أنهي 3 أبدأ بيهم.' },
    { label: t('حلل فيديو', 'Study a video'), hint: t('الصق رابط الفيديو', 'Paste the video link'), want: 'اتفرج على الفيديو ده بـ watch_video، وحلله كصانع محتوى: البداية بتشد إزاي، وترتيب المشاهد بالتوقيت، وإيه اللي ناجح فيه، وإزاي أعمل واحد بفكرتي من غير ما أنقله.' },
  ], lists: [{ title: t('الأدوات', 'Tools'), list: [
      ['videocam', t('استوديو الفيديو', 'Video studio'), '/studio', 'فيديو ريلز مونتاج أنيميشن صوت مصري نطق video reel animation voice'],
      ['color-wand', t('اعمل ملف أو صورة', 'Make a file or picture'), '/make', 'إنشاء مستند عرض بوستر شهادة رسم بياني تصميم وورد بوربوينت word powerpoint poster design chart certificate'],
  ] }] },
]
export const setup = (): Tool[] => [
  ...(hasBackground ? [['apps', t('اختصارات الموبايل', 'Phone shortcuts'), '/shortcuts', 'زرار شريط إشعارات مساعد باور تحديد نص أي تطبيق shortcut tile assistant select text'] as Tool] : []),
  ['extension-puzzle', t('الإضافات والمهارات', 'Add-ons and skills'), '/store', 'أدوات متجر تنزيل تثبيت mcp github store install'],
  ['key', t('توصيل المساعد', 'Connect the assistant'), '/provider', 'إضافة ربط مفاتيح نموذج موديل جوجل راوتر api gemini groq openrouter model'],
  ['analytics', t('طريقة الشغل', 'Way of working'), '/manner', 'خطة أسئلة يتأكد مرتين plan questions check'],
  ['speedometer', t('الاستهلاك والحد اليومي', 'Use and daily limits'), '/manner?usage=1', 'موديلات توكنز استهلاك عداد حصة حد tokens usage limit counter'],
  ['ribbon', t('اختبار الجودة', 'Quality test'), '/quality', 'قارن موديل موديلات أحسن أدق سرعة تقييم compare models accuracy benchmark'],
  ['image', t('إنشاء الصور', 'Making pictures'), '/images', 'صورة رسم cloudflare draw'],
  ['mail', t('Gmail وتقويم جوجل', 'Gmail and Calendar'), '/google', 'إيميل بريد جيميل email'],
  ['link', t('Notion وGoogle Drive', 'Notion and Google Drive'), '/services', 'نوشن درايف شيت سيتس جداول ربط ملفات notion drive sheets connect'],
  ['trash-outline', t('امسح مهام من نوشن', 'Delete Notion tasks'), '/notion', 'نوشن مسح حذف مهام notion delete tasks trash'],
  ['ear', t('فهم الصوت من غير نت', 'Speech without internet'), '/ear', 'اوفلاين كلام صوت ميداد تسجيل offline speech recognition voice'],
  ['bulb', t('ذاكرتك', 'What it remembers'), '/memory', 'فاكر معلومات تفضيلات memory'],
  ['sync', t('مزامنة الأجهزة', 'Device sync'), '/sync', 'موبايل كمبيوتر ربط phone computer'],
  ['archive', t('نقل ونسخ احتياطي', 'Transfer and backup'), '/backup', 'نسخة احتياطية نقل موبايل جديد كمبيوتر استرجاع backup restore move'],
  ['shield-checkmark', t('الأمان', 'Security'), '/security', 'قفل بصمة كلمة المرور حذف الحساب lock password delete'],
  ...(hasControl ? [['phone-portrait', t('تطبيقات الموبايل', 'Phone apps'), '/apps', 'تحكم control'] as Tool] : []),
]
/** Every screen of the app that does something, in one place. */
export const tools = (): { title: string; list: Tool[] }[] => [...sections().map(s => ({ title: s.title, list: s.lists.flatMap(l => l.list) })), { title: t('ظبط الوكيل', 'Set up the agent'), list: setup() }]
