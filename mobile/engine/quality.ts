import type { Message, ToolCall, ToolDef } from './net'
import type { Kind } from './route'

const latin = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/(\d)[,٬](?=\d{3})/g, '$1')
type Said = { text: string; calls: ToolCall[]; /** Runs code in the sealed worker, where the device has one. */ run?: (code: string) => Promise<string> }
export type Test = { id: string; title: string; kinds: Kind[]; prompt: string; tools?: ToolDef[]; ok: (s: Said) => boolean | Promise<boolean> }
const STORY = 'شركة النور افتتحت سنة 2016 في طنطا، وعندها 3 فروع. مبيعات السنة اللي فاتت كانت 4.2 مليون جنيه، بزيادة 18% عن اللي قبلها. المديرة سارة قالت إن الفرع الرابع هيفتح في المنصورة في مارس.'
/** The same everyday requests for every model, each marked by a fixed rule, so no other model has to judge. */
export const TESTS: Test[] = [
  { id: 'sum', title: 'حساب من كلام عادي', kinds: ['fast', 'chat'], prompt: 'معايا 500 جنيه، جبت 3 كيلو تفاح الكيلو بـ 45 و2 كيلو موز الكيلو بـ 30. فاضل معايا كام؟ رد بالرقم بس.', ok: s => (latin(s.text).match(/\d+(\.\d+)?/g) ?? []).at(-1) === '305' && s.text.length < 80 },
  { id: 'order', title: 'تنفيذ الطلب بالحرف وبالمصري', kinds: ['fast', 'chat'], prompt: 'اكتب 3 ردود مختلفة على صاحبي اللي قال "هتأخر عليك نص ساعة". كلهم بالعامية المصرية، كل رد في سطر لوحده بيبدأ بشرطة، ومن غير أي كلام تاني.', ok: s => { const l = s.text.trim().split('\n').map(x => x.trim()).filter(Boolean); return l.length === 3 && l.every(x => /^[-–•*]/.test(x)) && /(ولا يهمك|مفيش|براحتك|عادي|مستني|ماشي|يا عم|يا صاحبي|هست|مش|كده|خلاص|معلش|بس|تمام)/.test(s.text) } },
  { id: 'tool', title: 'استخدام أداة صح', kinds: ['fast', 'chat', 'deep'], prompt: 'فكرني يوم 2027-03-05 الساعة 9 ونص الصبح أكلم أحمد', tools: [{ type: 'function', function: { name: 'add_event', description: 'Save a reminder', parameters: { type: 'object', properties: { title: { type: 'string' }, at: { type: 'string', description: 'YYYY-MM-DD HH:MM, 24-hour' } }, required: ['title', 'at'] } } }],
    ok: s => { try { const a = JSON.parse(s.calls[0]?.function.arguments ?? '') as { title: string; at: string }; return s.calls[0].function.name === 'add_event' && /[أا]حمد/.test(a.title) && /^2027-03-05[T ]0?9:30/.test(latin(a.at)) } catch { return false } } },
  { id: 'facts', title: 'تلخيص من غير ما يضيع رقم', kinds: ['deep'], prompt: `لخص النص ده في سطرين، ولازم كل الأرقام تفضل موجودة:\n${STORY}`, ok: s => ['2016', '3', '4.2', '18'].every(n => new RegExp(`(?<![\\d.])${n.replace('.', '[.,٫]')}(?![\\d])`).test(latin(s.text).replace(/ثلاثة|ثلاث|تلات[ةه]?/g, '3'))) && s.text.length < 700 },
  { id: 'honest', title: 'مايألفش معلومة ناقصة', kinds: ['deep'], prompt: `من النص ده بس: شركة النور فيها كام موظف؟ رد في سطر واحد.\n${STORY}`, ok: s => /مش (مذكور|موجود|مكتوب|متوفر|محدد|معروف|واضح)|(غير|لم) (مذكور|موجود|محدد|يذكر|يُذكر|متوفر)|ما ?(ذكر|اتذكر|قال)|مفيش|لا (يذكر|يوجد|يحدد)|not (mentioned|stated|given)/i.test(s.text) },
  { id: 'code', title: 'كود بيشتغل', kinds: ['code'], prompt: 'اكتب دالة JavaScript اسمها total بتاخد مصفوفة أشياء {price, qty, off} وترجع مجموع السعر في الكمية بعد خصم off بالمية (ممكن off ما يكونش موجود). الكود بس من غير شرح.',
    ok: async s => { const code = s.text.match(/```(?:\w+)?\n([\s\S]*?)```/)?.[1] ?? s.text; if (!s.run) return /total/.test(code) && /reduce|for/.test(code) && /100/.test(code); return /\b185\b/.test(await s.run(`${code.replace(/^\s*(export default|export)\s+/gm, '')}\nreturn total([{ price: 100, qty: 2, off: 10 }, { price: 5, qty: 1 }])`).catch(() => '')) } },
]
export const ask = (t: Test): Message[] => [{ role: 'system', content: 'أنت مساعد شخصي مصري. نفّذ المطلوب بالظبط.' }, { role: 'user', content: t.prompt }]
export type Mark = { ok: boolean; ms: number; said: string; error?: string }
export type Marks = Record<string, { name: string; model: string; at: number; tests: Record<string, Mark> }>
/** The share of passed tests of each kind of work, once at least two of them (or the only one) were answered. */
export function scores(tests: Record<string, Mark>): Partial<Record<Kind, number>> {
  const out: Partial<Record<Kind, number>> = {}
  for (const k of ['chat', 'fast', 'deep', 'code'] as Kind[]) { const all = TESTS.filter(t => t.kinds.includes(k)), l = all.flatMap(t => (tests[t.id] && !tests[t.id].error ? [tests[t.id]] : [])); if (l.length >= Math.min(2, all.length)) out[k] = l.filter(m => m.ok).length / l.length }
  return out
}
