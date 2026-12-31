import { ApiError, text, type Platform } from './platform'
import { calmly } from './web'

// Courses whose owners let anyone save their videos. The licence of each was read on its own page in December 2026.
const A = (id: string) => `https://archive.org/details/${id}`, weeks = (year: number, last: number) => Array.from({ length: last + 1 }, (_, n) => `https://cs50.harvard.edu/x/${year}/weeks/${n}/`).join('\n'), see = (id: string) => `https://see.stanford.edu/Course/${id}`
export type Course = { name: string; by: string; url: string }
export const COURSES: { field: string; list: Course[] }[] = [
  { field: 'برمجة', list: [{ name: 'أساسيات علوم الكمبيوتر، نسخة 2023', by: 'Harvard CS50', url: weeks(2023, 10) }, { name: 'بايثون للمبتدئين', by: 'MIT 6.0001', url: A('MIT6.0001F16') }, { name: 'الخوارزميات', by: 'MIT 6.006', url: A('MIT6.006S20') }, { name: 'منهجية البرمجة', by: 'Stanford CS106A', url: see('CS106A') }, { name: 'برمجة متقدمة', by: 'Stanford CS106B', url: see('CS106B') }, { name: 'تسريع أداء البرامج', by: 'MIT 6.172', url: A('MIT6.172F10') }] },
  { field: 'ذكاء اصطناعي', list: [{ name: 'تعلم الآلة', by: 'Stanford CS229', url: see('CS229') }, { name: 'الذكاء الاصطناعي', by: 'MIT 6.034', url: A('MIT6.034F10') }, { name: 'تعلم الآلة في الطب', by: 'MIT 6.S897', url: A('MIT6.S897S19') }, { name: 'تحليل البيانات والتفكير الحسابي', by: 'MIT 6.0002', url: A('MIT6.0002F16') }, { name: 'رياضيات تعلم الآلة', by: 'MIT 18.065', url: A('MIT18.065S18') }, { name: 'مقدمة في الروبوتات', by: 'Stanford CS223A', url: see('CS223A') }] },
  { field: 'أمن معلومات', list: [{ name: 'أمن أنظمة الكمبيوتر', by: 'MIT 6.858', url: A('MIT6.858F14') }, { name: 'محاضرة الأمن السيبراني من CS50', by: 'Harvard', url: 'https://cs50.harvard.edu/x/2023/weeks/cybersecurity/' }] },
  { field: 'إدارة ومال', list: [{ name: 'نظرية التمويل', by: 'MIT 15.401', url: A('MIT15.401F08') }, { name: 'البلوك تشين والفلوس', by: 'MIT 15.S12', url: A('MIT15.S12F18') }, { name: 'رياضيات المال، نسخة 2024', by: 'MIT 18.642', url: A('mit18_642f24') }, { name: 'مبادئ الاقتصاد الجزئي', by: 'MIT 14.01SC', url: A('MIT14.01SCF10') }, { name: 'لين ستة سيجما', by: 'MIT 16.660', url: A('MIT16.660IAP08') }, { name: 'إزاي تتكلم قدام الناس', by: 'MIT', url: A('mithowtospeak') }] },
  { field: 'طب وأحياء', list: [{ name: 'مقدمة في الأحياء', by: 'MIT 7.016', url: A('MIT7.016F18') }, { name: 'أساسيات الأحياء', by: 'MIT 7.01SC', url: A('MIT7.01SCF11') }, { name: 'مخ الإنسان', by: 'MIT 9.13', url: A('MIT9.13S19') }, { name: 'مقدمة في علم النفس', by: 'MIT 9.00SC', url: A('MIT9.00SCF11') }, { name: 'الجينوم والأحياء الحاسوبية', by: 'MIT HST.508', url: A('MITHST.508F02') }] },
  { field: 'كيمياء', list: [{ name: 'مبادئ الكيمياء', by: 'MIT 5.111', url: A('MIT5.111F14') }, { name: 'الديناميكا الحرارية وسرعة التفاعل', by: 'MIT 5.60', url: A('MIT5.60S08') }, { name: 'كيمياء المواد الصلبة', by: 'MIT 3.091SC', url: A('MIT3_091SCF10') }] },
  { field: 'رياضة وإحصاء', list: [{ name: 'الإحصاء وتطبيقاته', by: 'MIT 18.650', url: A('MIT18.650F16') }, { name: 'مقدمة في الاحتمالات', by: 'MIT RES.6-012', url: A('MITRES.6-012S18') }, { name: 'الجبر الخطي', by: 'MIT 18.06', url: A('MIT18.06S05_MP4') }, { name: 'التفاضل والتكامل', by: 'MIT 18.01SC', url: A('MIT18_01SCF10') }] },
  { field: 'هندسة', list: [{ name: 'الدوائر والإلكترونيات', by: 'MIT 6.002', url: A('MIT6.002S07') }, { name: 'الإشارات والأنظمة', by: 'MIT 6.003', url: A('MIT6.003F11') }, { name: 'الميكانيكا', by: 'MIT 8.01', url: A('MIT8.01F16') }, { name: 'تحويل فورييه', by: 'Stanford EE261', url: see('EE261') }, { name: 'الأنظمة الديناميكية الخطية', by: 'Stanford EE263', url: see('EE263') }] },
]
/** Sites to look around in. `auto`: a course link from it is saved as a whole list. Otherwise the site has its own download button, or gives the videos one at a time. */
export const SITES: { name: string; what: string; url: string; auto: boolean }[] = [
  { name: 'MIT OpenCourseWare', what: 'كورسات جامعة MIT في كل التخصصات، بالإنجليزي. الصق لينك الكورس.', url: 'https://ocw.mit.edu', auto: true },
  { name: 'Stanford Engineering Everywhere', what: 'كورسات كاملة في البرمجة والذكاء الاصطناعي والهندسة.', url: 'https://see.stanford.edu/Course', auto: true },
  { name: 'Harvard CS50', what: 'برمجة من الصفر، بكل الجودات لحد 4K.', url: 'https://cs50.harvard.edu/x', auto: true },
  { name: 'Internet Archive', what: 'مكتبة ضخمة فيها مواد عربي كمان. اتأكد إن صاحب المادة سامح بيها، لأن أي حد بيرفع عليها.', url: 'https://archive.org/details/movies', auto: true },
  { name: 'media.ccc.de', what: 'محاضرات تقنية وأمن معلومات. الصق لينك الـ podcast feed بتاع المؤتمر.', url: 'https://media.ccc.de', auto: true },
  { name: 'QTube، جامعة القدس المفتوحة', what: 'محاضرات جامعية بالعربي، وكل فيديو تحته تحميل SD و HD. الصق لينك الفيديو.', url: 'https://qtube.qou.edu', auto: true },
  { name: 'Open Yale Courses', what: 'كورسات جامعة Yale في التاريخ والاقتصاد وعلم النفس. التحميل محاضرة محاضرة.', url: 'https://oyc.yale.edu', auto: false },
  { name: 'Oxford Podcasts', what: 'محاضرات Oxford للاستعمال الشخصي.', url: 'https://podcasts.ox.ac.uk', auto: false },
  { name: 'OpenLearn', what: 'الجامعة المفتوحة البريطانية: الكورسات بتتحمل Word و PDF، وبعض الفيديوهات عليها تحميل.', url: 'https://www.open.edu/openlearn', auto: false },
  { name: 'NPTEL', what: 'معاهد الهند التقنية IIT: هندسة وعلوم وإدارة. من تبويب Download في صفحة الكورس.', url: 'https://nptel.ac.in', auto: false },
  { name: 'TIB AV-Portal', what: 'فيديوهات علمية ألمانية وإنجليزي. تحميل من القايمة اللي تحت الفيديو.', url: 'https://av.tib.eu', auto: false },
  { name: 'Global Health Media', what: 'تدريب للتمريض ورعاية الأم والمولود، وفيه عربي. التحميل بتسجيل مجاني على موقعهم.', url: 'https://globalhealthmedia.org', auto: false },
]
/** MIT's own shelf at the Internet Archive, about five hundred courses, by words of the title in English. */
export async function findCourses(p: Platform, words: string): Promise<Course[]> {
  const w = words.normalize('NFKC').match(/[\p{L}\p{N}.-]{2,}/gu)?.slice(0, 6).filter(x => !/^(and|or|not|to)$/i.test(x)) ?? []; if (!w.length || !/[a-z]/i.test(w.join(''))) throw new ApiError(400, 'اكتب اسم التخصص بالإنجليزي، زي marketing أو statistics')
  const q = `collection:mit_ocw AND mediatype:movies AND (${w.map(x => `"${x}"`).join(' AND ')})`, r = await calmly(p, `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl%5B%5D=identifier,title&rows=30&page=1&output=json`, { timeout: 25_000, max: 1_000_000 })
  let docs: { identifier?: unknown; title?: unknown }[] = []; try { docs = JSON.parse(text(r.body)).response.docs } catch { throw new ApiError(502, 'مكتبة الكورسات مش بترد دلوقتي. جرّب كمان شوية') }
  return docs.flatMap(d => (typeof d.identifier === 'string' && /^[\w.-]+$/.test(d.identifier) ? [{ name: String([d.title].flat()[0] ?? d.identifier).slice(0, 160), by: 'MIT', url: A(d.identifier) }] : []))
}
