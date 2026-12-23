import { z } from 'zod'
import { sealedRun, SEALED } from './page'
import { ApiError, type Platform } from './platform'
import type { Db } from './db'
import { hashOf } from './store'

/** A small tool made from a person's own words: either code that runs sealed on the device, or a ready request with blanks. */
const input = z.object({ k: z.string().regex(/^[a-z][a-z0-9_]{0,29}$/i), label: z.string().trim().min(1).max(80), type: z.enum(['text', 'long', 'number', 'choice']), options: z.array(z.string().trim().min(1).max(80)).max(20).optional(), sample: z.union([z.string().max(2000), z.number()]).optional() }).strict()
export const gadget = z.object({ title: z.string().trim().min(1).max(60), description: z.string().trim().min(1).max(300), kind: z.enum(['code', 'ask']), inputs: z.array(input).min(1).max(8), body: z.string().trim().min(1).max(30_000) }).strict()
  .refine(g => new Set(g.inputs.map(i => i.k)).size === g.inputs.length && g.inputs.every(i => i.type !== 'choice' || i.options?.length), 'الخانات مش مكتوبة صح')
export type Gadget = z.infer<typeof gadget>
export const values = z.record(z.string().max(30), z.union([z.string().max(20_000), z.number().finite()]))
const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/[,،٬\s]/g, '')
/** Only the blanks the tool has, each as its kind says. */
export const clean = (g: Gadget, v: z.infer<typeof values>) => Object.fromEntries(g.inputs.map(i => {
  const raw = v[i.k] ?? ''
  if (i.type === 'number') { const n = Number(digits(String(raw))); if (String(raw).trim() === '' || !Number.isFinite(n)) throw new ApiError(400, `اكتب رقم في "${i.label}"`); return [i.k, n] }
  if (i.type === 'choice' && !i.options!.includes(String(raw))) throw new ApiError(400, `اختار "${i.label}"`)
  if (!String(raw).trim()) throw new ApiError(400, `اكتب "${i.label}"`)
  return [i.k, String(raw)]
}))
export const filled = (g: Gadget, v: z.infer<typeof values>) => { const c = clean(g, v); return g.body.replace(/\{\{?\s*(\w+)\s*\}?\}/g, (all, k: string) => (Object.hasOwn(c, k) ? String(c[k]) : all)) }
const DONE = '\u0001ok:'
/** Runs in a worker of a page that can open nothing: no network, no files, none of the person's data except what they typed. */
export async function runGadget(p: Platform, g: Gadget, v: z.infer<typeof values>) {
  if (!p.runPage) throw new ApiError(400, 'تشغيل الأدوات مش متاح على الجهاز ده')
  const out = await p.runPage(SEALED, sealedRun(`const input=${JSON.stringify(clean(g, v))};const r=await(async(input)=>{${g.body}\n})(input);if(r===undefined||r===null||r==='')throw new Error('no result');return ${JSON.stringify(DONE)}+(typeof r==='string'?r:JSON.stringify(r,null,1))`)), at = out.lastIndexOf(DONE)
  if (at < 0) throw new ApiError(400, `الأداة وقفت: ${out.slice(0, 300)}`)
  return out.slice(at + DONE.length).trim()
}
const RULES = `Answer only with one JSON object: {"title": short name, "description": one sentence, "kind": "code" or "ask", "inputs": [{"k": english_key, "label": label, "type": "text"|"long"|"number"|"choice", "options": [..] only for choice, "sample": a realistic value}], "body": "..."}.
Title, description, labels and results are in the person's language (Egyptian Arabic if they write Arabic).
Choose "code" for anything that rules or arithmetic can do: calculators, converters, generators, counters, text cleaning, schedules, scoring. Then body is the inside of a JavaScript function that gets the object \`input\` with your keys (numbers arrive as numbers) and must \`return\` the result as a short Markdown string with **bold** results or a table. Plain JavaScript, no network, no DOM, no imports, no Date guessing beyond new Date(). Handle zero, empty and wrong values with a clear message instead of failing.
Choose "ask" only when writing, judging or searching is needed. Then body is a complete, precise request to an AI agent with blanks like {key}, saying what to do, the form of the result, and what to avoid.
1 to 6 inputs, only what is truly needed. If the person asks for something that must reach the internet, their accounts or other apps by itself, make the nearest useful "ask" tool.`
const read = (s: string) => { try { return gadget.parse(JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))) } catch { return null } }
/** Writes the tool, tries it with its own samples, and gives it one chance to repair what failed. Nothing is saved here. */
export async function draftGadget(p: Platform, need: string, old: Gadget | undefined, ask: (prompt: string) => Promise<string>) {
  const base = `${RULES}\n\n${old ? `This tool exists:\n${JSON.stringify(old)}\nThe person wants this change:` : 'The person describes the tool they want:'}\n<need>\n${need}\n</need>`
  let trouble = ''
  for (let i = 0; i < 2; i++) {
    const g = read(await ask(trouble ? `${base}\n\nYour first try failed with: ${trouble}\nSend the whole corrected JSON.` : base))
    if (!g) { trouble = 'the reply was not the JSON described above'; continue }
    if (g.kind === 'ask' || !p.runPage) return { gadget: g, sample: null }
    try { const v = Object.fromEntries(g.inputs.map(z => [z.k, z.sample ?? (z.type === 'number' ? 10 : z.type === 'choice' ? z.options![0] : 'test')])); return { gadget: g, sample: await runGadget(p, g, v) } } catch (e) { trouble = (e as Error).message }
  }
  throw new ApiError(502, `النموذج ما عرفش يعمل الأداة دي صح (${trouble.slice(0, 160)}). وضّح المطلوب أكتر وجرّب تاني.`)
}
export const saveGadget = (db: Pick<Db, 'run'>, id: string, g: Gadget) => db.run("insert into tool (id, source, ref, title, version, hash, manifest, mode) values (?, 'skill', ?, ?, '1', ?, ?, 'auto') on conflict (id) do update set title = excluded.title, hash = excluded.hash, manifest = excluded.manifest", id, `gadget:${id}`, g.title, hashOf(g), JSON.stringify({ title: g.title, description: g.description, gadget: g }))
