import { LIVE, LIVE_TOOLS } from './live'

/** Notion by its name, and by the ways it is mistyped. */
export const NOTION = /نو[شسص]ن|[لتي]وشن|نوتش[يو]?ن|نوش[يو]ن|notion/i
/** Tools that go with a request only when its words call for them, so each step sends less. `more_tools` opens the rest. */
const GROUPS: [RegExp, string[]][] = [
  [LIVE, LIVE_TOOLS],
  [/[أا]سلوب|طريق(?:تي|ة كلامي|ة كتابتي)|زي ما بكتب|اكتب زيي|my (?:writing )?style|write like me/i, ['my_style', 'list_files']],
  [/مجلس|محتار|متردد|قرار|[أا]سيب|[أا]ستقيل|should i|decision/i, ['council']],
  [/نصب|نصاب|احتيال|مضمون|أمان|امان|حقيقي|وهمي|رابط|لينك|جايز|كسبت|https?:|scam|phish|fraud|legit|safe/i, ['scam_check']],
  [/خريط[ةه] ?(?:ال)?(?:ذهني|مفاهيم|[أا]فكار)|رسم[ةه] مترابط|مايند|mind ?map|concept map/i, ['mind_map', 'list_files']],
  [/كت[اا]?لوج|بضاع[ةت]|منتجاتي|catalog/i, ['catalogue', 'list_files']],
  [/شجر[ةه]|عيل[ةت]|عائل[ةت]|قرايب|جدي|جدتي|family tree|ancest/i, ['family_tree', 'list_files']],
  [/يوميات|يومي(?!ا)|مذكرات|النهارد[ةه] (?:كان|كنت|حصل)|مزاج|diary|journal|mood/i, ['diary']],
  [/عليا|مستحق|التزام|اللي جاي|الشهر ده|الشهر الجاي|مطلوب مني|ميزاني|coming up|this month|upcoming|due/i, ['coming_up']],
  [/موقع|مواقع|منتد|جروب|قناة|قناه|قنوات|صفحات|كل الصفح|t\.me\/|forum|thread|website|\bsite\b|channel|group|https?:/i, ['read_site']],
  [/عاد[ةه]|عادات|يوميا|كل يوم|habit/i, ['habits']],
  [/سعر|رخص|ينزل|خصم|تابع|راقب|price|cheaper|discount/i, ['price_watch']],
  [/اشتراك|ضمان|جدد|هيخلص|بيخلص|انتهاء|صلاحي[ةه]|جواز|رخص[ةه]|فاتور|subscri|warrant|expir|renew|passport|licen[cs]e|receipt/i, ['renewals']],
  [/دوا|علاج|أ?دوي[ةه]|حباي|جرع|روشت|برشام|medicine|pill|dose|prescription/i, ['medicines']],
  [/قسط|[أا]قساط|جمعي[ةه]|سلف|مديون|عليا|ليا|استلف|دين|ديون|install?ment|loan|debt|owe/i, ['dues']],
  [/تحويش|حوّ?ش|حوشت|[أا]وفر|توفير|هدف|sav(?:e|ing)|goal/i, ['saving_goal']],
  [/كهرب|عداد|فاتور|فواتير|استهلاك|غاز|مي[ةه]|electric|meter|utility|water bill|gas bill/i, ['home_bills']],
  [/صيان|زيت|فلتر|عربي[ةه]|سيار|كاوتش|تكييف|غسال|عداد|maintenance|upkeep|oil|filter|tyre|tire|car\b/i, ['upkeep']],
  [/ميلاد|عيد|مناسب|تهنئ|هدي[ةه]|birthday|anniversar|occasion|gift/i, ['occasions']],
  [/زكا[ةه]|نصاب|zakat/i, ['zakat']],
  [/[أا]ذكار|ورد|قر[أآا]ن|ختم[ةه]|مصحف|adhkar|azkar|quran/i, ['wird']],
  [/رجيم|دايت|جيم|عضلات|بنش|سكوات|ديدلفت|تخسيس|[اأ]خس|تغذي|تمارين|كرش|وزن|ضغط|سكر|نبض|سعر(?:ات|ه)|كالوري|تمرين|اتمرن|مشيت|جريت|شربت|كوباي|صح[ةه]|صحت|قياس|دكتور|weight|pressure|sugar|glucose|calor|kcal|workout|exercise|water|health|diet/i, ['health_log', 'fit_plan']],
  [/(?:حم[ّ]?ل|نز[ّ]?ل|تحميل|تنزيل|download|save).{0,60}(?:فيديو|كورس|قا[يئ]م|سلسل[ةه]|playlist|course|video|list)|(?:فيديو|كورس|قا[يئ]م[ةه]|playlist|course).{0,60}(?:حم[ّ]?ل|نز[ّ]?ل|download)/i, ['video_list']],
  [/بار ?كود|barcode|\b\d{8}\b|\b\d{12,13}\b/i, ['product_code']],
  [/[أا]كل|طبخ|غدا|عشا|فطار|تلاج|مطبخ|مقادير|وصف[ةه]|بقال|سوبر|recipe|cook|meal|fridge|dinner|lunch|groc/i, ['notes']],
  [/ملاحظ|نوت|دوّ?ن|فكرة|افكار|أفكار|قايم|قائم|مشتريات|لست[ةه]|note|list|idea/i, ['notes']],
  [/ركز|تركيز|بومودورو|مؤقت|تايمر|focus|pomodoro|timer/i, ['focus_timer']],
  [/نبه|تنبيه|بلغني|عرفني|alert|notify/i, ['smart_alert']],
  [/موعد|مواعيد|يومي كان|عملت [إا]يه|متأخر|متاخر|مراجعة اليوم|wrap.?up|overdue|ميعاد|فكرني|ذكرني|تذكير|تنبيه|تقويم|جدول|كل يوم|يومي|[اأ]سبوع|شهري|بكرة|بكره|النهارده|الساعة|رتب|خطة|تابع|متابعة|remind|calendar|schedule|appointment|every|daily|weekly|tomorrow|today|plan|follow/i, ['add_event', 'list_events', 'finish_event', 'change_event', 'plan_day', 'review_day', 'schedule_task', 'read_calendar', 'add_to_calendar', 'daily_follow', 'make_flow']],
  [/[اأ]خبار|موضوع|مواضيع|[اأ]سعار|سعر|ملخص|راقب|مراقب|شيل|news|topic|price|watch|summary/i, ['daily_follow']],
  [/صرف|مصروف|مصاريف|دفعت|اشتريت|ميزانية|فلوس|spen[dt]|expense|budget|paid/i, ['add_expense', 'expense_report']],
  [/مصاريف|مصروف|دفع|مشترك|قسم|حساب|عليه كام|وا?تس|فاتور|فواتير|shared|split|owes?\b|paid|expense|whats ?app|receipt/i, ['shared_expenses', 'read_chat', 'list_files']],
  [/لخص|رساي?ل|دردش|محادث|جروب|chat|group|messages/i, ['read_chat']],
  [/ملف|فايل|مستند|عقد|ترجم|pdf|word|excel|وورد|[اإ]كسيل|[اإ]كسل|csv|شيت|بيانات|رسم بياني|حلل|دمج|قسم|صفح|قايمة|قائمة|file|document|translate|sheet|table|chart|merge|split|data|convert/i, ['list_files', 'search_files', 'translate_file', 'analyze_table', 'pdf_tools', 'write_file']],
  [/كود|برمج|برنامج|تطبيق|موقع|سكريبت|دالة|خطأ|لعبة|html|css|code|program|app\b|script|function|bug|error|game|website|python|java|sql/i, ['write_project', 'run_code', 'write_file']],
  [/فولدر|مجلد|لوج|folder|\blogs?\b/i, ['folder_list', 'folder_read', 'folder_search', 'folder_write', 'folder_save', 'folder_delete', 'analyze_log', 'write_file']],
  [/[اإ]يميل|بريد|رسال|رساي|جيميل|رد على|ابعت|mail|inbox|reply|send/i, ['search_email', 'read_email', 'draft_email', 'send_email', 'mail_overview', 'sort_email', 'delete_email', 'undo_email']],
  [/اتعلم|علمني|كورس|درس|دروس|[اإ]شرح|ذاكر|مذاكرة|امتحان|اختبار|كروت|مادة|learn|course|lesson|study|exam|quiz|cards|teach/i, ['make_cards', 'set_lessons', 'make_quiz', 'note_learner']],
  [/قلت|قولت|قلنا|اتكلمنا|كلمتك|قبل كده|فاكر|محادث|ملاحظ|سبق|المرة اللي فاتت|last time|earlier|before|remember|we (said|talked)|notes?\b/i, ['search_chats']],
  [/صور|ارسم|رسم|رسمة|لوجو|شعار|بوستر|تصميم|صمم|غلاف|[اإ]علان|بوست|بانر|كارت|عرض|شرائح|picture|image|photo|draw|logo|poster|design|banner|cover|slide|presentation|powerpoint/i, ['make_image', 'make_design', 'make_chart', 'draw_shape']],
  [/صور[ةهت]|الصور|فاتور|فواتير|روشت|وصل|سكان|بخط|خلفي[ةه]|برواز|حس+ّ?ن|وضّ?ح|استخرج|picture|image|photo|invoice|receipt|scan|enhance|extract/i, ['picture_data', 'enhance_picture', 'edit_picture', 'change_picture', 'list_files']],
  [/مثلث|مربع|مستطيل|مخمس|سداسي|مسدس|مثمن|دايرة|دائرة|هندسي|هندسة|polygon|hexagon|triangle|circle|geometr/i, ['draw_shape', 'make_image']],
  [/فيديو|مونتاج|ريلز|ريل\b|انيميشن|[أا]نيميشن|كرتون|video|reel|animation|cartoon/i, ['make_video']],
  [/رسم بياني|بيان|شارت|تقرير|[اإ]حصا|نسب|مبيعات|أرقام|ارقام|عرض|شرائح|chart|graph|report|statistic|sales|figures|slide|presentation/i, ['make_chart', 'analyze_table']],
  [/بحث|تقرير|دراسة|عميق|شامل|مصادر|قارن|research|report|study|sources|compare/i, ['deep_research']],
  [/مشروع|مشاريع|هدف|خطوات|لوحدك|من [اأ]ول|تابع معايا|عليّ?ا|اجتماع|project|goal|meeting|by yourself|task/i, ['projects']],
  [/عميل|عملاء|زبون|زباين|فاتور|فواتير|عرض سعر|عروض أسعار|مستحق|متأخر|تحصيل|دفع|client|customer|invoice|quote|owe|paid/i, ['clients']],
  [/بوست|منشور|محتوى|سوشيال|نشر|انشر|تقويم|post|content|social|publish/i, ['post_calendar']],
  [/تي?ل[يي]?ج?ي?رام|telegram/i, ['send_to_telegram', 'list_files']],
  [NOTION, ['notion_task', 'notion_edit', 'notion_search', 'notion_read', 'notion_add', 'notion_delete', 'notion_move', 'notion_table', 'notion_comment']],
  [/درايف|drive|جوجل دوك|google doc/i, ['drive_search', 'drive_read', 'drive_save']],
  [/فولدر|مجلد|folder/i, ['notion_search', 'notion_read', 'notion_add', 'notion_delete', 'notion_move', 'notion_edit']],
  [/شيت|سيتس|سبريد|جداول جوجل|جدول جوجل|\b(?:google )?sheets?\b|spreadsheet/i, ['sheet_read', 'sheet_pdf', 'sheet_add', 'sheet_edit', 'sheet_new', 'sheet_direction', 'drive_search']],
  [/وكيل|وكلاء|فريق|agent|team/i, ['ask_team']],
  [/احفظ|[اإ]نسى|انسي|امسح|قائمتي|مهمة ثابتة|save|forget/i, ['save_task', 'forget']],
  [/[اأ]داة|[اأ]دوات|مهارة|tool|skill/i, ['find_tool', 'make_tool']],
  [/الجهاز|البطارية|مساحة|الموبايل|device|battery|storage/i, ['device_health']],
]
const LATER = new Set(GROUPS.flatMap(g => g[1]))
/** Whether a tool is offered now: always, unless it belongs to a group that nothing in the request points to. */
export function offered(text: string, /** Ways of working, which name their tools. */ how = '') {
  const on = new Set([...LATER].filter(n => how.includes(n)))
  for (const n of GROUPS.filter(g => g[0].test(text)).flatMap(g => g[1])) on.add(n)
  return (name: string) => !LATER.has(name) || on.has(name)
}
