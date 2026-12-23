import type { Href } from 'expo-router'
import type { IconName } from '../components/ui'
import { hasControl } from './background'
import { t } from './i18n'

/** Icon, name, screen, and other words a person may search by. */
export type Tool = [IconName, string, Href & string, string]
/** Every screen of the app that does something, in one place. */
export const tools = (): { title: string; list: Tool[]; /** Also in the settings, so shown on request. */ setup?: boolean }[] => [
  { title: t('تعليم', 'Learning'), list: [
    ['school', t('اتعلم حاجة جديدة', 'Learn something new'), '/learn', 'كورس كورسات دروس مذاكرة شرح مادة امتحان مسألة course lesson study exam'],
    ['albums', t('كروت المراجعة', 'Study cards'), '/cards', 'حفظ فلاش flashcards review'],
    ['language', t('مدرس لغات', 'Language tutor'), '/tutor', 'إنجليزي محادثة نطق english speaking'],
    ['library', t('مكتبتي', 'My library'), '/library', 'محفوظ إجابات بحث saved answers'],
    ['trophy', t('تقدمي', 'My progress'), '/progress', 'هدف نقط أيام goal streak'],
  ] },
  { title: t('أخبار وبحث', 'News and research'), list: [
    ['newspaper', t('المتابعة اليومية', 'Daily follow-up'), '/news', 'أخبار كل يوم نشرة جرايد مواقع صفحات أسعار متابعة مراقب ملخص brief papers news watch prices'],
    ['telescope', t('ابحث في النت', 'Search the web'), '/research', 'بحث عميق تقرير مصادر مواقع مقارنة deep research report sources'],
  ] },
  { title: t('ملفات', 'Files'), list: [
    ['color-wand', t('اعمل ملف أو صورة', 'Make a file or picture'), '/make', 'إنشاء مستند عرض بوستر شهادة رسم بياني تصميم وورد بوربوينت word powerpoint poster design chart certificate'],
    ['folder', t('ملفاتي', 'My files'), '/files', 'رفع تلخيص ترجمة وورد صور upload summarize'],
    ['document-attach', t('أدوات PDF', 'PDF tools'), '/pdf', 'دمج تقسيم تحويل وورد صفحات بي دي اف merge split convert word'],
    ['bar-chart', t('تحليل جدول', 'Analyze a table'), '/table', 'إكسل اكسيل رسم بياني أرقام excel csv chart'],
    ['documents', t('قوالب ملفات', 'File templates'), '/templates', 'فاتورة سيرة ذاتية خطاب إجازة إيصال ميزانية invoice cv letter receipt budget'],
    ['folder-open', t('فولدر الشغل', 'Work folder'), '/folder', 'ملفات الجهاز device'],
  ] },
  { title: t('شغل ومهام', 'Work and tasks'), list: [
    ['briefcase', t('وكيل الشغل', 'Job agent'), '/job', 'وظيفة وظائف سيرة ذاتية مقابلة cv interview'],
    ['megaphone', t('وكيل المحتوى', 'Content agent'), '/content', 'بوست منشور سكريبت فيديو إعلان post script ad'],
    ['git-network', t('مهام متسلسلة', 'Task chain'), '/flow', 'خطوات سلسلة steps'],
    ['bookmark', t('قائمتي الثابتة', 'My list'), '/saved', 'مهام متكررة محفوظة repeat saved'],
    ['construct', t('أدواتي الخاصة', 'My own tools'), '/gadgets', 'اعمل أداة حاسبة محول مولد create calculator converter'],
    ['people', t('فريق الوكلاء', 'Agent team'), '/agents', 'وكيل مبرمج مترجم coder translator'],
  ] },
  { title: t('يومك', 'Your day'), list: [
    ['mic', t('كلّمه بصوتك', 'Talk to it'), '/talk', 'صوت مكالمة محادثة صوتية أوامر اتكلم voice call speak command'],
    ['calendar', t('المواعيد والتذكير', 'Calendar and reminders'), '/events', 'تذكير تنبيه جدول ترتيب اليوم reminder plan'],
    ['wallet', t('المصاريف', 'Spending'), '/expenses', 'فلوس حساب صرفت ميزانية money budget'],
    ['cloud-offline', t('من غير إنترنت', 'Without internet'), '/offline', 'اوفلاين نت مقطوع offline'],
  ] },
  { title: t('ظبط الوكيل', 'Set up the agent'), setup: true, list: [
    ['extension-puzzle', t('الإضافات والمهارات', 'Add-ons and skills'), '/store', 'أدوات متجر تنزيل تثبيت mcp github store install'],
    ['key', t('مفتاح جديد', 'New key'), '/provider', 'إضافة ربط مفاتيح نموذج موديل جوجل راوتر api gemini groq openrouter model'],
    ['speedometer', t('اختبار الجودة', 'Quality test'), '/quality', 'قارن موديل موديلات أحسن أدق سرعة تقييم compare models accuracy benchmark'],
    ['image', t('إنشاء الصور', 'Making pictures'), '/images', 'صورة رسم cloudflare draw'],
    ['mail', t('Gmail وتقويم جوجل', 'Gmail and Calendar'), '/google', 'إيميل بريد جيميل email'],
    ['bulb', t('ذاكرتك', 'What it remembers'), '/memory', 'فاكر معلومات تفضيلات memory'],
    ['sync', t('مزامنة الأجهزة', 'Device sync'), '/sync', 'موبايل كمبيوتر ربط phone computer'],
    ['shield-checkmark', t('الأمان والنسخ', 'Security and backup'), '/security', 'قفل بصمة كلمة المرور نسخة احتياطية حذف الحساب lock password delete'],
    ...(hasControl ? [['phone-portrait', t('تطبيقات الموبايل', 'Phone apps'), '/apps', 'تحكم control'] as Tool] : []),
  ] },
]
const MAIN = ['/talk', '/research', '/news', '/learn', '/tutor', '/library', '/make', '/files', '/pdf', '/table', '/templates', '/content', '/job', '/flow', '/saved', '/gadgets', '/agents', '/expenses', '/offline']
/** The ones for the side menu, in the same groups. */
export const mainTools = () => tools().map(g => ({ ...g, list: g.list.filter(x => MAIN.includes(x[2])) })).filter(g => g.list.length)
