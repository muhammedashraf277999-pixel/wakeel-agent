import { zipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { csv, latest } from './desk'
import { saveFile } from './files'
import { docx, officeText, pdfPage, sheetsOf } from './office'
import { text } from './platform'
import type { RunCtx, Tool } from './tools'

const MAX_PAGES = 2000
async function open(name: string, data: Uint8Array) {
  try { return await PDFDocument.load(data, { updateMetadata: false }) } catch (e) { throw new Error(/encrypt/i.test(String(e)) ? `الملف ${name} مقفول بكلمة سر. افتحه في برنامج PDF واحفظه من غيرها الأول` : `الملف ${name} تالف أو مش PDF سليم`) }
}
/** "1-3, 7, 5" as page places from zero, in the order written. */
export function pageList(s: string, count: number) {
  const out: number[] = []
  for (const part of s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).split(/[,،\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d{1,5})(?:-(\d{1,5}))?$/), a = m ? +m[1] : 0, b = m?.[2] ? +m[2] : a
    if (!a || !b || Math.max(a, b) > count) throw new Error(`اكتب الصفحات كده: 1-3,5. الملف فيه ${count} صفحة`)
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) out.push(i - 1)
    if (out.length > MAX_PAGES) throw new Error(`الحد ${MAX_PAGES} صفحة`)
  }
  if (!out.length) throw new Error('اكتب أرقام الصفحات، مثلاً 1-3,5')
  return out
}
/** PDFs and pictures, one after another, in one file. A picture gets an A4 page of its own. */
export async function mergePdf(files: { name: string; mime: string; data: Uint8Array }[]) {
  const out = await PDFDocument.create()
  for (const f of files) {
    if (f.mime === 'application/pdf') { const d = await open(f.name, f.data); for (const p of await out.copyPages(d, d.getPageIndices())) out.addPage(p) }
    else if (f.mime === 'image/png' || f.mime === 'image/jpeg') {
      const i = f.mime === 'image/png' ? await out.embedPng(f.data) : await out.embedJpg(f.data), wide = i.width > i.height, [w, h] = wide ? [841.89, 595.28] : [595.28, 841.89], k = Math.min((w - 48) / i.width, (h - 48) / i.height)
      out.addPage([w, h]).drawImage(i, { x: (w - i.width * k) / 2, y: (h - i.height * k) / 2, width: i.width * k, height: i.height * k })
    } else throw new Error(`${f.name}: الدمج لملفات PDF وصور jpg وpng بس. حوّله PDF الأول`)
    if (out.getPageCount() > MAX_PAGES) throw new Error(`الحد ${MAX_PAGES} صفحة`)
  }
  return out.save()
}
async function pick(d: PDFDocument, pages: number[]) { const out = await PDFDocument.create(); for (const p of await out.copyPages(d, pages)) out.addPage(p); return out.save() }
const table = (rows: unknown[][]) => rows.map((r, i) => `| ${r.map(c => String(c ?? '').replace(/\|/g, '/').replace(/\n/g, ' ')).join(' | ')} |${i ? '' : `\n|${r.map(() => '---').join('|')}|`}`).join('\n')
/** The words of any readable file, as Markdown. */
async function wordsOf(x: RunCtx, f: { name: string; mime: string; data: Uint8Array }) {
  if (f.mime === 'application/pdf') { const pages = (await x.p.pdfText(f.data)).split('\f').map(s => s.trim()); if (!pages.some(Boolean)) throw new Error('الملف ده صور ممسوحة ومفيهوش نص. علشان يتقرا ضيف مفتاح Gemini المجاني من الإعدادات'); return pages.filter(Boolean).join('\n\n---\n\n') }
  if (f.mime.includes('spreadsheet')) return sheetsOf(f.data, 5000).filter(s => s.rows.length).map(s => `## ${s.name}\n\n${table(s.rows)}`).join('\n\n')
  if (f.mime === 'text/csv') return table(csv(text(f.data)).slice(0, 5000))
  const s = f.mime.startsWith('text/') && f.mime !== 'text/html' ? text(f.data) : officeText(f.data)
  if (!s?.trim()) throw new Error('الملف فاضي أو نوعه مش بيتحول. المتاح: Word وExcel وPowerPoint وPDF وtxt وmd وcsv')
  return s
}

export const pdfTool: Tool = { title: 'أدوات PDF', def: { type: 'function', function: { name: 'pdf_tools', description: "Work on the user's files without a model: merge PDFs and pictures into one PDF in the order given; extract chosen pages in any order; split every page into its own PDF inside a zip; convert between PDF, Word and text (the words and tables, not the exact layout).", parameters: { type: 'object', required: ['action', 'files'], properties: { action: { type: 'string', enum: ['merge', 'extract', 'split', 'convert'] }, files: { type: 'array', maxItems: 30, items: { type: 'string', description: 'exact file name' } }, pages: { type: 'string', description: 'for extract, e.g. 1-3,7' }, to: { type: 'string', enum: ['pdf', 'docx', 'txt'], description: 'for convert' }, name: { type: 'string', description: 'name of the new file' } } } } },
  run: async (a, x) => {
    const names = (Array.isArray(a.files) ? a.files : []).filter((n): n is string => typeof n === 'string' && !!n.trim()).slice(0, 30); if (!names.length) throw new Error('اختار ملف')
    const stem = (typeof a.name === 'string' && a.name.trim() ? a.name.trim() : names[0]).replace(/\.[^.]+$/, '').slice(0, 80), keep = async (name: string, data: Uint8Array) => saveFile(x.db, x.uid(), name, data, x.runId)
    if (a.action === 'merge') {
      if (names.length < 2 && /\.pdf$/i.test(names[0])) throw new Error('اختار ملفين على الأقل')
      const files = []; let total = 0
      for (const n of names) { const f = await latest(x, n); if ((total += f.data.length) > 40_000_000) throw new Error('الملفات مع بعض أكبر من 40 ميجا'); files.push(f) }
      return `اتحفظ ${await keep(`${a.name ? stem : `${stem}-merged`}.pdf`, await mergePdf(files))} من ${names.length} ملف`
    }
    const f = await latest(x, names[0])
    if (a.action === 'convert') {
      const to = String(a.to), from = f.name.split('.').at(-1)!.toLowerCase(); if (!['pdf', 'docx', 'txt'].includes(to)) throw new Error('حوّل لـ pdf أو docx أو txt'); if (to === from) throw new Error('الملف أصلاً بالنوع ده')
      if (to === 'pdf' && f.mime.startsWith('image/')) return `اتحفظ ${await keep(`${stem}.pdf`, await mergePdf([f]))}`
      const words = await wordsOf(x, f); if (to === 'pdf' && !x.p.pdf) throw new Error('ملفات PDF مش متاحة هنا')
      return `اتحفظ ${await keep(`${stem}.${to}`, to === 'txt' ? new TextEncoder().encode(words) : to === 'docx' ? docx(words) : await x.p.pdf!(pdfPage(words)))}. اتنقل الكلام والجداول، من غير الصور والتنسيق الأصلي.`
    }
    if (f.mime !== 'application/pdf') throw new Error('الملف ده مش PDF')
    const d = await open(f.name, f.data), count = d.getPageCount()
    if (a.action === 'extract') { const pages = pageList(String(a.pages ?? ''), count); return `اتحفظ ${await keep(`${a.name ? stem : `${stem}-pages`}.pdf`, await pick(d, pages))} فيه ${pages.length} صفحة` }
    if (a.action !== 'split') throw new Error('action لازم يكون merge أو extract أو split أو convert')
    if (count < 2) throw new Error('الملف صفحة واحدة'); if (count > 200) throw new Error('التقسيم لحد 200 صفحة. خد الصفحات اللي عايزها بـ "صفحات معينة"')
    const out: Record<string, Uint8Array> = {}; for (let i = 0; i < count; i++) out[`${stem}-${String(i + 1).padStart(3, '0')}.pdf`] = await pick(d, [i])
    return `اتحفظ ${await keep(`${stem}-split.zip`, zipSync(out, { level: 0 }))} فيه ${count} صفحة، كل صفحة ملف`
  } }
