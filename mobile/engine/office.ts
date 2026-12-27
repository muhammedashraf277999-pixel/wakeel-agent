import { strToU8, unzipSync, zipSync } from 'fflate'
import { b64 } from './mail'
import { bytes, text } from './platform'
import type { Brand } from './brand'
import { setOf, THEMES, type Look } from './themes'

// Word, Excel, PowerPoint and the page a PDF is printed from. The model writes Markdown or rows; the file format is built here.
export type Block = { t: 'h'; n: number; text: string } | { t: 'p' | 'code'; text: string } | { t: 'li'; mark: string; text: string } | { t: 'q'; text: string } | { t: 'img'; name: string; text: string } | { t: 'table'; rows: string[][] } | { t: 'break' }
export function blocks(md: string): Block[] {
  const out: Block[] = [], lines = md.replace(/\r/g, '').split('\n')
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], h = l.match(/^\s{0,3}(#{1,6})\s+(.*)/), li = l.match(/^\s*(?:([-*•])|(\d+[.)]))\s+(.*)/), img = l.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/), quote = l.match(/^\s*>\s?(.*)/)
    if (/^\s*```/.test(l)) { const code: string[] = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]); out.push({ t: 'code', text: code.join('\n') }) }
    else if (img) out.push({ t: 'img', name: img[2].trim(), text: img[1].trim() })
    else if (quote) { const last = out.at(-1); if (last?.t === 'q' && /^\s*>/.test(lines[i - 1] ?? '')) last.text += ` ${quote[1].trim()}`; else if (quote[1].trim()) out.push({ t: 'q', text: quote[1].trim() }) }
    else if (h) out.push({ t: 'h', n: Math.min(h[1].length, 3), text: h[2].trim() })
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(l)) out.push({ t: 'break' })
    else if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) { const rows = [cells(l)]; i++; while (i + 1 < lines.length && lines[i + 1].includes('|')) rows.push(cells(lines[++i])); out.push({ t: 'table', rows }) }
    else if (li) out.push({ t: 'li', mark: li[2] ? li[2].replace(')', '.') : '•', text: li[3] })
    else if (l.trim()) { const last = out.at(-1); if (last?.t === 'p' && lines[i - 1]?.trim()) last.text += ` ${l.trim()}`; else out.push({ t: 'p', text: l.trim() }) }
  }
  return out
}
/** A written answer as sheets: each table becomes one, named by the heading over it. Without any table, its lines are listed under their headings. */
export function sheetsFrom(md: string): Sheet[] {
  const all = blocks(md), out: Sheet[] = [], bare = (s: string) => s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').replace(/\*\*|`|__/g, ''), num = (s: string) => { const v = bare(s).trim(), n = v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d)[,٬](?=\d{3}\b)/g, '$1'); return /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(n) ? Number(n) : v }
  let over = ''; const ar = isRtl(md)
  for (const b of all) if (b.t === 'h') over = bare(b.text); else if (b.t === 'table') { const base = over || `${ar ? 'جدول' : 'Table'} ${out.length + 1}`; let name = base; for (let i = 2; out.some(s => s.name === name); i++) name = `${base.slice(0, 25)} ${i}`; out.push({ name, rows: b.rows.map((r, i) => r.map(c => (i ? num(c) : bare(c)))) }) }
  if (out.length) return out
  over = ''; const rows: unknown[][] = [ar ? ['القسم', 'المحتوى'] : ['Section', 'Content']]
  for (const b of all) if (b.t === 'h') over = bare(b.text); else if ('text' in b && b.t !== 'img') rows.push([over, bare(b.text)])
  return [{ name: ar ? 'النتيجة' : 'Result', rows }]
}
export const esc = (s: unknown) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const isRtl = (s: string) => /[\u0590-\u08ff]/.test(s)
/** Text split at **bold**; other marks are dropped. */
const runs = (s: string) => s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').split(/\*\*/).map((x, i) => ({ text: x.replace(/`|__/g, ''), b: i % 2 === 1 })).filter(r => r.text)
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', OFF = 'http://schemas.openxmlformats.org', REL = `${OFF}/officeDocument/2006/relationships`
const rels = (list: [string, string][]) => `${XML}<Relationships xmlns="${OFF}/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`
const types = (list: [string, string][]) => `${XML}<Types xmlns="${OFF}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([p, t]) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`
const pack = (f: Record<string, string | Uint8Array>, look?: Look) => zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? strToU8(paint(v, look)) : v])))

// ---- looks and pictures
export const paint = (s: string, look: Look = 'green') => (look === 'green' ? s : s.replace(new RegExp(THEMES.green.join('|'), 'gi'), c => setOf(look)[THEMES.green.indexOf(c.toUpperCase())]))
export type Pics = Map<string, { data: Uint8Array; ext: 'png' | 'jpeg'; w: number; h: number }>
/** A picture that Office can show, with its size read from its own header. */
export function picture(d: Uint8Array) {
  const n = (i: number, size: number) => { let v = 0; for (let k = 0; k < size; k++) v = v * 256 + d[i + k]; return v }
  if (n(0, 4) === 0x89504e47) return { data: d, ext: 'png' as const, w: n(16, 4) || 1, h: n(20, 4) || 1 }
  if (n(0, 2) === 0xffd8) for (let i = 2; i + 9 < d.length;) { if (d[i] !== 0xff) { i++; continue } const m = d[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { data: d, ext: 'jpeg' as const, w: n(i + 7, 2) || 1, h: n(i + 5, 2) || 1 }; i += m === 0xff || (m >= 0xd0 && m <= 0xd9) ? (m === 0xff ? 1 : 2) : 2 + n(i + 2, 2) }
  return null
}
/** Names of the pictures that a text places with ![caption](file name). */
export const picturesIn = (md: string) => [...new Set(blocks(md).flatMap(b => (b.t === 'img' ? [b.name] : [])))]
const fit = (z: { w: number; h: number }, W: number, H: number) => { const k = Math.min(W / z.w, H / z.h); return [Math.round(z.w * k), Math.round(z.h * k)] }
const pictureTypes = '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
const media = (pics: Pics, dir: string) => Object.fromEntries([...pics.values()].map((z, i) => [`${dir}/media/image${i + 1}.${z.ext}`, z.data]))
/** The logo ready to place, and the line of ways to reach the person. */
export const letter = (b: Brand | null) => { const raw = b?.logo ? Uint8Array.from(atob(b.logo), c => c.charCodeAt(0)) : null; return { logo: raw && picture(raw), line: b ? [b.phone, b.email, b.site, b.address, b.tax && `${isRtl(b.name) ? 'الرقم الضريبي' : 'Tax no.'} ${b.tax}`].filter(Boolean).join('  ·  ') : '' } }
/** Words as a person types them become headings, points and tables, with no model: it only reads their shape. */
export function structure(s: string, title = '') {
  const lines = s.replace(/\r/g, '').split('\n').map(l => l.trimEnd()), out: string[] = []
  if (/^\s{0,3}#{1,6}\s/m.test(s)) return title && !/^\s*#\s/.test(s) ? `# ${title}\n\n${s}` : s // already marked
  if (title) out.push(`# ${title}`)
  const cells = (l: string) => l.split(/\t|\s*\|\s*/).map(c => c.trim()).filter((c, i, a) => c || (i && i < a.length - 1))
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim(), alone = !lines[i - 1]?.trim(), more = !!lines[i + 1]?.trim(), li = l.match(/^(?:[-*•▪●–]|(\d{1,2}|[٠-٩]{1,2})[.)\-])\s+(.+)/)
    if (!l) continue
    if (/\t|\|/.test(l) && cells(l).length > 1 && /\t|\|/.test(lines[i + 1] ?? '')) { const rows = [cells(l)]; while (/\t|\|/.test(lines[i + 1] ?? '')) rows.push(cells(lines[++i])); const w = Math.max(...rows.map(r => r.length)), row = (r: string[]) => `| ${Array.from({ length: w }, (_, k) => r[k] ?? '').join(' | ')} |`; out.push([row(rows[0]), `|${'---|'.repeat(w)}`, ...rows.slice(1).filter(r => !r.every(c => /^:?-*:?$/.test(c))).map(row)].join('\n')) }
    else if (li) { const last = out.at(-1), mark = `${li[1] ? `${li[1]}. ` : '- '}${li[2]}`; if (last && /^(- |[\d٠-٩]+\. )/.test(last.split('\n').at(-1)!)) out[out.length - 1] += `\n${mark}`; else out.push(mark) }
    else if (!out.length && l.length <= 90) out.push(`# ${l.replace(/[:：]$/, '')}`)
    else if (/[:：]$/.test(l) && l.length <= 80) out.push(`## ${l.slice(0, -1)}`)
    else if (alone && l.length <= 60 && !/[.!؟?،,؛;]$/.test(l) && (more || !!lines.slice(i + 1).find(z => z.trim())) && !/[:：]\s/.test(l)) out.push(`## ${l}`)
    else { const pair = l.match(/^([^:：.]{2,40})[:：]\s+(.+)/); out.push(pair && !/https?$/i.test(pair[1]) ? `**${pair[1]}:** ${pair[2]}` : l) }
  }
  return out.join('\n\n')
}
/** The same for a table: tabs, bars, semicolons or commas between the cells, numbers as numbers, and a total under the ones that add up. */
export function tableOf(s: string): unknown[][] {
  const lines = s.split('\n').map(l => l.trim()).filter(l => l && !/^[|:\s-]+$/.test(l)), by = ['\t', '|', ';', '؛', '،', ','].find(m => lines.filter(l => l.includes(m)).length >= Math.max(1, lines.length * 0.6))
  const rows: unknown[][] = lines.map((l, i) => (by ? (by === '|' ? l.replace(/^\||\|$/g, '') : l).split(by) : [l]).map(c => { const v = c.trim(), n = v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d),(?=\d{3}\b)/g, '$1'); return i && /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(n) ? Number(n) : v }))
  if (rows.length < 3 || TOTAL.test(String(rows.at(-1)![0]))) return rows
  const sums = rows[0].map((h, c) => c > 0 && !ID.test(String(h)) && rows.slice(1).every(r => typeof r[c] === 'number' || r[c] === undefined || r[c] === '') && rows.slice(1).some(r => typeof r[c] === 'number') ? `=SUM(${col(c)}2:${col(c)}${rows.length})` : '')
  return sums.some(Boolean) ? [...rows, [isRtl(JSON.stringify(rows)) ? 'الإجمالي' : 'Total', ...sums.slice(1)]] : rows
}
const TOTAL = /^\s*(ال)?([إا]جمالي|مجموع|باقي|صافي)|^\s*(sub)?total|^\s*(sum|net)\b/i, ID = /رقم|كود|سنة|عام|سعر الوحدة|نسبة|تليفون|موبايل|ترتيب|(^|\s)م$|\b(id|no|code|year|phone|mobile|rate|percent|price|unit)\b|%|#/i

// ---- Word
const wr = (s: string, all = false, extra = '') => runs(s).map(r => `<w:r><w:rPr>${all || r.b ? '<w:b/><w:bCs/>' : ''}${extra}${isRtl(r.text) ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`).join('')
const wp = (s: string, style = '', props = '', bold = false, rtl = isRtl(s), first = '', look = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${first}${rtl ? '<w:bidi/>' : ''}${props}</w:pPr>${wr(s, bold, look)}</w:p>`
export function docx(md: string, theme: Look = 'green', pics: Pics = new Map(), brand: Brand | null = null) {
  const all = blocks(md), names = [...pics.keys()], ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', WP = 'http://schemas.openxmlformats.org/drawingml/2006'
  const { logo, line } = letter(brand)
  const inline = (rel: string, id: number, w: number, h: number, about: string) => `<w:r><w:drawing><wp:inline xmlns:wp="${WP}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(about)}"/><a:graphic xmlns:a="${WP}/main"><a:graphicData uri="${WP}/picture"><pic:pic xmlns:pic="${WP}/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="${REL}" r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  const pic = (b: { name: string; text: string }) => { const z = pics.get(b.name), id = names.indexOf(b.name) + 1; if (!z) return b.text ? wp(b.text) : ''; const [w, h] = fit(z, 5_900_000, 6_800_000)
    return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="60"/><w:jc w:val="center"/></w:pPr>${inline(`rId${id + 2}`, id, w, h, b.text)}</w:p>${b.text ? wp(b.text, '', '<w:spacing w:after="200"/><w:jc w:val="center"/>', false, isRtl(b.text), '', '<w:color w:val="5B6B64"/><w:sz w:val="19"/><w:szCs w:val="21"/>') : ''}` }
  const body = all.map(b => b.t === 'h' ? wp(b.text, `Heading${b.n}`) : b.t === 'break' ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    : b.t === 'li' ? wp(`${b.mark} ${b.text}`, '', '<w:spacing w:after="60"/><w:ind w:left="500" w:hanging="300"/>')
    : b.t === 'img' ? pic(b)
    : b.t === 'q' ? wp(b.text, '', '<w:spacing w:before="80" w:after="200"/><w:ind w:left="200" w:right="200"/>', false, isRtl(b.text), `<w:pBdr><w:${isRtl(b.text) ? 'right' : 'left'} w:val="single" w:sz="24" w:space="8" w:color="0F7A5A"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="E3F1EB"/>`)
    : b.t === 'code' ? b.text.split('\n').map(l => `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F4F3"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('') + '<w:p/>'
    : b.t === 'table' ? `<w:tbl><w:tblPr>${b.rows.some(r => isRtl(r.join(''))) ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="C9D3CF"/>`).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${b.rows[0].map(() => '<w:gridCol/>').join('')}</w:tblGrid>${b.rows.map((r, i) => `<w:tr>${i ? '' : '<w:trPr><w:tblHeader/></w:trPr>'}${b.rows[0].map((_, c) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${i && i % 2 && !TOTAL.test(r[0]) ? '' : `<w:shd w:val="clear" w:color="auto" w:fill="${!i ? '0F7A5A' : TOTAL.test(r[0]) ? 'E3F1EB' : 'F3F8F6'}"/>`}</w:tcPr>${wp(r[c] ?? '', '', '<w:spacing w:after="0"/>', !i || TOTAL.test(r[0]), b.rows.some(x => isRtl(x.join(''))), '', i ? '' : '<w:color w:val="FFFFFF"/>')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`
    : wp(b.text)).join('')
  const head = (n: number, size: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/>${n === 1 ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="0F7A5A"/></w:pBdr>' : ''}<w:spacing w:before="${n === 1 ? 240 : 180}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="0F5A43"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`
  return pack({
    '[Content_Types].xml': types([['word/document.xml', 'wordprocessingml.document.main'], ['word/styles.xml', 'wordprocessingml.styles'], ['word/footer1.xml', 'wordprocessingml.footer'], ...(brand ? [['word/header1.xml', 'wordprocessingml.header'] as [string, string]] : [])]).replace('<Override', `${pictureTypes}<Override`), ...media(pics, 'word'),
    ...(brand ? { 'word/header1.xml': `${XML}<w:hdr ${ns}><w:p><w:pPr>${isRtl(brand.name) ? '<w:bidi/>' : ''}<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="C9D3CF"/></w:pBdr></w:pPr>${logo ? inline('rId1', 900, ...fit(logo, 1_300_000, 480_000) as [number, number], brand.name) : ''}${wr(`   ${brand.name}`, true, '<w:color w:val="0F5A43"/><w:sz w:val="26"/><w:szCs w:val="28"/>')}${brand.line ? wr(`   ${brand.line}`, false, '<w:color w:val="5B6B64"/><w:sz w:val="19"/><w:szCs w:val="21"/>') : ''}</w:p></w:hdr>`, ...(logo ? { 'word/_rels/header1.xml.rels': rels([['image', `media/logo.${logo.ext}`]]), [`word/media/logo.${logo.ext}`]: logo.data } : {}) } : {}),
    'word/footer1.xml': `${XML}<w:ftr ${ns}>${line ? wp(line, '', '<w:spacing w:after="40"/><w:jc w:val="center"/>', false, isRtl(line), '', '<w:color w:val="5B6B64"/><w:sz w:val="17"/><w:szCs w:val="19"/>') : ''}<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${['<w:fldChar w:fldCharType="begin"/>', '<w:instrText xml:space="preserve"> PAGE </w:instrText>', '<w:fldChar w:fldCharType="end"/>'].map(z => `<w:r><w:rPr><w:color w:val="5B6B64"/><w:sz w:val="18"/></w:rPr>${z}</w:r>`).join('')}</w:p></w:ftr>`,
    '_rels/.rels': rels([['officeDocument', 'word/document.xml']]), 'word/_rels/document.xml.rels': rels([['styles', 'styles.xml'], ['footer', 'footer1.xml'], ...[...pics.values()].map((z, i): [string, string] => ['image', `media/image${i + 1}.${z.ext}`]), ...(brand ? [['header', 'header1.xml'] as [string, string]] : [])]),
    'word/styles.xml': `${XML}<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/><w:sz w:val="23"/><w:szCs w:val="25"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${head(1, 42)}${head(2, 31)}${head(3, 26)}</w:styles>`,
    'word/document.xml': `${XML}<w:document ${ns}><w:body>${body}<w:sectPr>${brand ? `<w:headerReference xmlns:r="${REL}" w:type="default" r:id="rId${pics.size + 3}"/>` : ''}<w:footerReference xmlns:r="${REL}" w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  }, theme)
}

// ---- Excel
export type Sheet = { name: string; rows: unknown[][] }
const col = (n: number): string => (n < 26 ? '' : col(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26))
// Formulas may compute, but not fetch, launch or link: the text may have come from a web page.
const safeFormula = (s: string) => s.length < 1000 && !/WEBSERVICE|HYPERLINK|FILTERXML|IMPORT|DDE|CALL|REGISTER|IMAGE|RTD|[|[\]]|https?:/i.test(s)
export function xlsx(sheets: Sheet[], theme: Look = 'green') {
  const names = new Set<string>()
  const list = sheets.map((s, i) => { let name = String(s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:']/g, ' ').trim().slice(0, 28) || `Sheet${i + 1}`; while (names.has(name.toLowerCase())) name += i; names.add(name.toLowerCase()); return { name, rows: s.rows } })
  const sheet = (rows: unknown[][]) => {
    // Thousands get their commas, but a year, a code or a phone number stays as it was written. One look for the whole column.
    const looks = Array.from({ length: Math.max(1, ...rows.map(r => r.length)) }, (_, c) => { const l = rows.slice(1).map(r => r[c]).filter((v): v is number => typeof v === 'number'); return l.some(v => !Number.isInteger(v)) || rows.some((r, i) => i && typeof r[c] === 'string' && /^=.*(\/|AVERAGE|%)/i.test(r[c] as string)) ? 2 : !ID.test(String(rows[0]?.[c] ?? '')) && (l.some(v => Math.abs(v) >= 1000) || rows.some((r, i) => i && String(r[c]).startsWith('='))) ? 1 : 0 })
    const width = Array.from({ length: Math.max(1, ...rows.map(r => r.length)) }, (_, c) => Math.min(60, Math.max(9, ...rows.slice(0, 300).map(r => String(r[c] ?? '').length + 3))))
    const cell = (v: unknown, r: number, c: number) => {
      const sum = r > 0 && TOTAL.test(String(rows[r][0])), num = typeof v === 'number' || (typeof v === 'string' && v.startsWith('=')) ? looks[c] : 0
      const at = `r="${col(c)}${r + 1}" s="${!r ? 1 : 2 + num + (sum ? 6 : r % 2 ? 0 : 3)}"`
      if (v === null || v === undefined || v === '') return ''
      if (typeof v === 'number' && Number.isFinite(v)) return `<c ${at}><v>${v}</v></c>`
      if (typeof v === 'string' && v.startsWith('=') && v.length > 1 && safeFormula(v)) return `<c ${at}><f>${esc(v.slice(1))}</f></c>`
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(String(v).slice(0, 32_000))}</t></is></c>`
    }
    return `${XML}<worksheet xmlns="${OFF}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${isRtl(JSON.stringify(rows.slice(0, 20))) ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData>${rows.length > 3 && rows[0].length > 1 && !rows.some((r, i) => i && TOTAL.test(String(r[0]))) ? `<autoFilter ref="A1:${col(rows[0].length - 1)}${rows.length}"/>` : ''}</worksheet>`
  }
  return pack({
    '[Content_Types].xml': types([['xl/workbook.xml', 'spreadsheetml.sheet.main'], ['xl/styles.xml', 'spreadsheetml.styles'], ...list.map((_, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, 'spreadsheetml.worksheet'])]),
    '_rels/.rels': rels([['officeDocument', 'xl/workbook.xml']]), 'xl/_rels/workbook.xml.rels': rels([...list.map((_, i): [string, string] => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]),
    'xl/workbook.xml': `${XML}<workbook xmlns="${OFF}/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${list.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${OFF}/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF0F5A43"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F7A5A"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F8F6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3F1EB"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(e => `<${e} style="thin"><color rgb="FFC9D3CF"/></${e}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>${[[0, 0], [0, 3], [2, 4]].map(([font, fill]) => [0, 3, 4].map(n => `<xf numFmtId="${n}" fontId="${font}" fillId="${fill}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`).join('')).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s.rows)])),
  }, theme)
}

// ---- PowerPoint
export function pptx(md: string, theme: Look = 'green', pics: Pics = new Map(), brand: Brand | null = null) {
  const slides: { title: string; body: Block[] }[] = []
  for (const b of blocks(md)) {
    if (b.t === 'h' && (b.n < 3 || !slides.length)) slides.push({ title: b.text, body: [] })
    else if (b.t !== 'break') { if (!slides.length) slides.push({ title: '', body: [] }); slides.at(-1)!.body.push(b) }
  }
  if (!slides.length) throw new Error('اكتب محتوى الشرائح')
  // A slide with too much on it goes on to another one instead of shrinking its words.
  for (let i = 0; i < slides.length; i++) { const s = slides[i], most = s.body.some(b => b.t === 'img' || b.t === 'table') ? 5 : 8, w = s.body.filter(b => b.t !== 'img' && b.t !== 'table') as (typeof s.body[number])[]; if (w.length > most) { const rest = w.slice(most); slides.splice(i + 1, 0, { title: s.title, body: rest }); s.body = s.body.filter(b => !rest.includes(b)) } }
  const { logo, line: contactLine } = letter(brand), names = [...pics.keys()], shown = (s: (typeof slides)[number]) => { const b = s.body.find(z => z.t === 'img') as { name: string; text: string } | undefined; return b && pics.has(b.name) ? b : undefined }
  const A = `xmlns:a="${OFF}/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="${OFF}/presentationml/2006/main"`, W = 12192000, H = 6858000
  const para = (s: string, size: number, color: string, bold = false, align = '', rtl = isRtl(s)) => `<a:p><a:pPr${rtl ? ` algn="${align || 'r'}" rtl="1"` : ` algn="${align || 'l'}"`}><a:lnSpc><a:spcPct val="110000"/></a:lnSpc><a:spcAft><a:spcPts val="700"/></a:spcAft><a:buNone/></a:pPr>${runs(s).map(r => `<a:r><a:rPr lang="${isRtl(r.text) ? 'ar-EG' : 'en-US'}" sz="${size}"${bold || r.b ? ' b="1"' : ''}><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/><a:cs typeface="Arial"/></a:rPr><a:t>${esc(r.text)}</a:t></a:r>`).join('')}</a:p>`
  const box = (id: number, type: string, x: number, y: number, w: number, h: number, anchor: string, inner: string) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${type} ${id}"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${type === 'body' ? ' idx="1"' : ''}/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm></p:spPr><p:txBody><a:bodyPr anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${inner || '<a:p/>'}</p:txBody></p:sp>`
  const bar = (x: number, y: number, w: number, h: number, c: string) => `<p:sp><p:nvSpPr><p:cNvPr id="90" name="Bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${c}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`
  const table = (rows: string[][], y: number) => {
    const n = rows[0].length, w = Math.floor(10800000 / n), rtl = isRtl(rows.flat().join(''))
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="80" name="Table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="696000" y="${y}"/><a:ext cx="${w * n}" cy="${rows.length * 420000}"/></p:xfrm><a:graphic><a:graphicData uri="${OFF}/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"${rtl ? ' rtl="1"' : ''}/><a:tblGrid>${rows[0].map(() => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${rows.map((r, i) => `<a:tr h="420000">${rows[0].map((_, c) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(r[c] ?? '', 1500, i ? '1D2B26' : 'FFFFFF', !i, '', rtl)}</a:txBody><a:tcPr anchor="ctr"><a:solidFill><a:srgbClr val="${i ? (i % 2 ? 'F3F8F6' : 'FFFFFF') : '0F7A5A'}"/></a:solidFill></a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
  }
  const tree = (inner: string) => `<p:cSld>${inner}</p:cSld>`, group = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>', bg = (c: string) => `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
  const slide = (s: (typeof slides)[number], i: number) => {
    const words = s.body.filter(b => b.t !== 'table' && b.t !== 'img') as Exclude<Block, { t: 'table' | 'break' | 'img' }>[], im = shown(s), tab = s.body.find(b => b.t === 'table') as { rows: string[][] } | undefined
    const cover = i === 0 && words.length <= 2 && !tab && !im, size = words.length > 9 ? 1500 : words.length > 6 ? 1800 : words.length > 4 ? 2100 : 2400, rtl = isRtl(s.title || JSON.stringify(s.body)), L = 696000, IN = W - 2 * L, half = 5150000
    const lines = words.map(b => para(b.t === 'li' ? `${b.mark}  ${b.text}` : b.text, cover ? 2200 : b.t === 'h' ? size + 200 : size, cover ? 'D5EDE4' : '1D2B26', b.t === 'h', cover ? 'ctr' : '')).join(''), textX = im && words.length && rtl ? W - L - (IN - half - 300000) : L, textW = im ? IN - half - 300000 : IN
    const [pw, ph] = im ? fit(pics.get(im.name)!, words.length ? half : IN, H - 2100000) : [0, 0], px = !im ? 0 : words.length ? (rtl ? L : W - L - half) + Math.round((half - pw) / 2) : Math.round((W - pw) / 2)
    const shot = im ? `<p:pic><p:nvPicPr><p:cNvPr id="70" name="Picture" descr="${esc(im.text)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${px}" y="${1450000 + Math.round((H - 2100000 - ph) / 2)}"/><a:ext cx="${pw}" cy="${ph}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 3000"/></a:avLst></a:prstGeom></p:spPr></p:pic>` : ''
    const [lw, lh] = logo ? fit(logo, cover ? 2_600_000 : 1_300_000, cover ? 1_000_000 : 420_000) : [0, 0]
    const mark = logo ? `<p:pic><p:nvPicPr><p:cNvPr id="71" name="Logo" descr="${esc(brand!.name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${im ? 3 : 2}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${cover ? Math.round((W - lw) / 2) : rtl ? L : W - L - lw}" y="${cover ? 700000 : 300000}"/><a:ext cx="${lw}" cy="${lh}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>` : ''
    const foot = contactLine ? `<p:sp><p:nvSpPr><p:cNvPr id="92" name="Contact"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="1300000" y="${H - 480000}"/><a:ext cx="${W - 2600000}" cy="320000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/>${para(contactLine, 1100, cover ? 'D5EDE4' : '5B6B64', false, 'ctr')}</p:txBody></p:sp>` : ''
    const page = `<p:sp><p:nvSpPr><p:cNvPr id="91" name="Number"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${rtl ? 300000 : W - 1100000}" y="${H - 480000}"/><a:ext cx="800000" cy="320000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/>${para(String(i + 1), 1200, '5B6B64', false, 'ctr')}</p:txBody></p:sp>`
    return `${XML}<p:sld ${A}>${tree(`${bg(cover ? '0B3B2D' : 'FFFFFF')}<p:spTree>${group}${cover ? box(2, 'title', 900000, 2000000, W - 1800000, 1500000, 'b', para(s.title, 4400, 'FFFFFF', true, 'ctr')) + bar(W / 2 - 600000, 3560000, 1200000, 50000, 'D5EDE4') + box(3, 'body', 900000, 3650000, W - 1800000, 1300000, 't', lines) + mark + foot
      : bar(rtl ? W - 180000 : 0, 0, 180000, H, '0F7A5A') + box(2, 'title', rtl && lw ? 696000 + lw + 150000 : 696000, 330000, W - 1392000 - (lw ? lw + 150000 : 0), 900000, 'ctr', para(s.title, 3000, '0F5A43', true)) + bar(rtl ? W - L - 1100000 : L, 1250000, 1100000, 45000, '0F7A5A') + shot + mark + foot + page + (words.length ? box(3, 'body', textX, 1450000, textW, tab ? 1900000 : H - 1950000, 't', lines) : '') + (tab ? table(tab.rows, words.length ? 3500000 : 1500000) : '')}</p:spTree>`)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  }
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', line = `<a:ln w="9525">${fill}</a:ln>`, effect = '<a:effectStyle><a:effectLst/></a:effectStyle>', rgb = (k: string, v: string) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`
  const holders = box(2, 'title', 696000, 380000, W - 1392000, 900000, 'ctr', '') + box(3, 'body', 696000, 1450000, W - 1392000, H - 1950000, 't', '')
  return pack({
    '[Content_Types].xml': types([['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'], ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'], ['ppt/theme/theme1.xml', 'theme'], ...slides.map((_, i): [string, string] => [`ppt/slides/slide${i + 1}.xml`, 'presentationml.slide'])]).replace('<Override', `${pictureTypes}<Override`), ...media(pics, 'ppt'), ...(logo ? { [`ppt/media/logo.${logo.ext}`]: logo.data } : {}),
    '_rels/.rels': rels([['officeDocument', 'ppt/presentation.xml']]),
    'ppt/_rels/presentation.xml.rels': rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`])]),
    'ppt/presentation.xml': `${XML}<p:presentation ${A}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="${W}"/></p:presentation>`,
    'ppt/slideMasters/slideMaster1.xml': `${XML}<p:sldMaster ${A}>${tree(`${bg('FFFFFF')}<p:spTree>${group}${holders}</p:spTree>`)}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': `${XML}<p:sldLayout ${A} type="obj">${tree(`<p:spTree>${group}${holders}</p:spTree>`)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/theme/theme1.xml': `${XML}<a:theme xmlns:a="${OFF}/drawingml/2006/main" name="Wakeel"><a:themeElements><a:clrScheme name="Wakeel">${rgb('dk1', '1D2B26')}${rgb('lt1', 'FFFFFF')}${rgb('dk2', '0B3B2D')}${rgb('lt2', 'F3F8F6')}${rgb('accent1', '0F7A5A')}${rgb('accent2', '2BA57C')}${rgb('accent3', 'D9A441')}${rgb('accent4', '3B7DB8')}${rgb('accent5', 'C75D4B')}${rgb('accent6', '6C7A75')}${rgb('hlink', '0F7A5A')}${rgb('folHlink', '6C7A75')}</a:clrScheme><a:fontScheme name="Wakeel"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Wakeel"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    ...Object.fromEntries(slides.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, slide(s, i)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ...(shown(s) ? [['image', `../media/image${names.indexOf(shown(s)!.name) + 1}.${pics.get(shown(s)!.name)!.ext}`] as [string, string]] : []), ...(logo ? [['image', `../media/logo.${logo.ext}`] as [string, string]] : [])])]])),
  }, theme)
}

// ---- the page a PDF is printed from
export function pdfPage(md: string, theme: Look = 'green', pics: Pics = new Map(), brand: Brand | null = null) {
  const x = (s: string) => runs(s).map(r => (r.b ? `<b>${esc(r.text)}</b>` : esc(r.text))).join('')
  const body = blocks(md).map(b => b.t === 'h' ? `<h${b.n} dir="auto">${x(b.text)}</h${b.n}>` : b.t === 'break' ? '<hr>' : b.t === 'img' ? (z => (z ? `<figure><img alt="${esc(b.text)}" src="data:image/${z.ext};base64,${b64(z.data)}">${b.text ? `<figcaption dir="auto">${x(b.text)}</figcaption>` : ''}</figure>` : b.text ? `<p dir="auto">${x(b.text)}</p>` : ''))(pics.get(b.name)) : b.t === 'q' ? `<blockquote dir="auto">${x(b.text)}</blockquote>` : b.t === 'code' ? `<pre dir="ltr">${esc(b.text)}</pre>` : b.t === 'li' ? `<div class="li" dir="auto"><span>${esc(b.mark)}</span><span>${x(b.text)}</span></div>`
    : b.t === 'table' ? `<table dir="${b.rows.some(r => isRtl(r.join(''))) ? 'rtl' : 'ltr'}">${b.rows.map((r, i) => `<tr${i && TOTAL.test(r[0]) ? ' class="sum"' : ''}>${b.rows[0].map((_, c) => (i ? `<td>${x(r[c] ?? '')}</td>` : `<th>${x(r[c] ?? '')}</th>`)).join('')}</tr>`).join('')}</table>` : `<p dir="auto">${x(b.text)}</p>`).join('\n')
  const { logo, line } = letter(brand), rtl = brand && isRtl(brand.name) ? 'rtl' : 'ltr'
  const top = brand ? `<header dir="${rtl}">${logo ? `<img alt="" src="data:image/${logo.ext};base64,${b64(logo.data)}">` : ''}<div><b>${esc(brand.name)}</b>${brand.line ? `<span>${esc(brand.line)}</span>` : ''}</div></header>` : ''
  return paint(`<!doctype html><html dir="${isRtl(md.slice(0, 2000)) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><meta name="viewport" content="width=700"><style>
@page{size:A4;margin:16mm;@bottom-center{content:counter(page);font:11px Arial;color:#5b6b64}}*{box-sizing:border-box}body{margin:0;width:100%;font:15px/1.75 'Segoe UI','Noto Naskh Arabic','Noto Sans Arabic',Tahoma,Arial,sans-serif;color:#1d2b26;background:#fff;overflow-wrap:anywhere}
h1,h2,h3{color:#0f5a43;line-height:1.4;margin:18px 0 8px;break-after:avoid}h1{font-size:28px;border-bottom:3px solid #0f7a5a;padding-bottom:10px;margin:0 0 16px}h2{font-size:20px}h3{font-size:17px}p{margin:0 0 10px}
.li{display:flex;gap:8px;margin:0 0 6px;padding-inline-start:10px}table{width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:14px}th,td{border:1px solid #c9d3cf;padding:6px 9px;text-align:start;vertical-align:top}th{background:#0f7a5a;color:#fff}tr:nth-child(odd) td{background:#f3f8f6}.sum td{background:#e3f1eb!important;font-weight:700;color:#0f5a43}blockquote{margin:12px 0;padding:10px 14px;background:#e3f1eb;border-inline-start:4px solid #0f7a5a;border-radius:6px;break-inside:avoid}figure{margin:14px 0;text-align:center;break-inside:avoid}img{max-width:100%;max-height:560px;border-radius:8px}figcaption{color:#5b6b64;font-size:13px;margin-top:6px}tr{break-inside:avoid}pre{background:#f2f4f3;padding:10px;white-space:pre-wrap;font:12.5px/1.6 Consolas,monospace}hr{border:0;border-top:1px solid #c9d3cf;margin:16px 0}header{display:flex;align-items:center;gap:14px;border-bottom:1px solid #c9d3cf;padding-bottom:12px;margin-bottom:18px}header img{max-width:150px;max-height:56px;border-radius:0}header b{display:block;font-size:18px;color:#0f5a43}header span{color:#5b6b64;font-size:13px}footer{margin-top:22px;padding-top:10px;border-top:1px solid #c9d3cf;text-align:center;color:#5b6b64;font-size:12.5px}</style></head><body>${top}${body}${line ? `<footer dir="auto">${esc(line)}</footer>` : ''}</body></html>`, theme)
}

/** Text of a Word, Excel or PowerPoint file, or null when the zip is none of these. */
export function officeText(data: Uint8Array): string | null {
  let total = 0
  const f = unzipSync(data, { filter: e => { if (!/^(word\/document\.xml|xl\/(sharedStrings|workbook|styles)\.xml|xl\/worksheets\/sheet\d+\.xml|ppt\/slides\/slide\d+\.xml)$/.test(e.name)) return false; total += e.originalSize; if (total > 40_000_000) throw new Error('الملف كبير جداً'); return true } })
  if (f['word/document.xml']) return plain(text(f['word/document.xml']).replace(/<\/w:p>\s*<\/w:tc>|<w:tab\/>/g, '\t').replace(/<\/w:(p|tr)>|<w:br[^>]*>/g, '\n')).trim()
  const slides = numbered(f, 'ppt/slides/')
  if (slides.length) return slides.map((k, i) => `--- ${i + 1}\n${plain(text(f[k]).replace(/<\/a:p>/g, '\n'))}`).join('\n')
  return Object.keys(f).some(k => k.startsWith('xl/worksheets/')) ? sheetsIn(f, 5000).map(z => `--- ${z.name}\n${z.rows.map(r => r.join('\t')).join('\n')}`).join('\n') : null
}
const plain = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&amp;/g, '&')
const numbered = (f: Record<string, Uint8Array>, p: string) => { const n = (s: string) => +s.match(/(\d+)\.xml$/)![1]; return Object.keys(f).filter(k => k.startsWith(p)).sort((a, b) => n(a) - n(b)) }
const open = (data: Uint8Array, want: RegExp, max: number) => { let total = 0; return unzipSync(data, { filter: e => { if (!want.test(e.name)) return false; total += e.originalSize; if (total > max) throw new Error('الملف كبير جداً'); return true } }) }
/** Excel keeps a date as a day count, and only its style says that it is one. */
function dateStyles(xml: string) {
  const own = new Map([...xml.matchAll(/<numFmt [^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"/g)].map(m => [+m[1], /[dmy]/i.test(m[2].replace(/\[[^\]]*\]|"[^"]*"|&quot;.*?&quot;|\\./g, ''))])), xfs = xml.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? ''
  return new Set([...xfs.matchAll(/<xf [^>]*?numFmtId="(\d+)"/g)].flatMap((m, i) => (own.get(+m[1]) ?? (+m[1] >= 14 && +m[1] <= 22) ? [i] : [])))
}
const dated = (n: number) => { const d = new Date(Math.round((n - 25569) * 86_400) * 1000).toISOString(); return n % 1 ? d.slice(0, 16).replace('T', ' ') : d.slice(0, 10) }
function sheetsIn(f: Record<string, Uint8Array>, most: number): { name: string; rows: string[][] }[] {
  const shared = f['xl/sharedStrings.xml'] ? [...text(f['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => plain(m[1])) : [], dates = dateStyles(text(f['xl/styles.xml'] ?? bytes('')))
  const names = [...text(f['xl/workbook.xml'] ?? bytes('')).matchAll(/<sheet [^>]*?name="([^"]*)"/g)].map(m => plain(m[1]))
  return numbered(f, 'xl/worksheets/').map((k, i) => ({ name: names[i] ?? String(i + 1), rows: [...text(f[k]).matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].slice(0, most).map(r => {
    const row: string[] = []
    for (const c of (r[1] ?? '').matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = c[1].match(/r="([A-Z]+)/)?.[1], n = at ? [...at].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length, v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]
      if (n >= 500) continue
      while (row.length < n) row.push('')
      row[n] = /t="s"/.test(c[1]) ? shared[+(v ?? -1)] ?? '' : v === undefined ? plain(c[2]?.match(/<is>([\s\S]*?)<\/is>/)?.[1] ?? '') : !/t="/.test(c[1]) && dates.has(+(c[1].match(/s="(\d+)"/)?.[1] ?? -1)) && +v > 0 && +v < 2_900_000 ? dated(+v) : plain(v)
    }
    return row
  }) }))
}
export const sheetsOf = (data: Uint8Array, most: number): Sheet[] => sheetsIn(open(data, /^xl\/((sharedStrings|workbook|styles)\.xml|worksheets\/sheet\d+\.xml)$/, 80_000_000), most)

/** The same file with its words changed. Each paragraph keeps its place and the look of its longest part. */
export async function translateOffice(data: Uint8Array, rtl: boolean, run: (list: string[]) => Promise<(s: string) => string>) {
  const f = open(data, /./, 200_000_000), WORD = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/, SLIDE = /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/, CELLS = /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/
  const parts = Object.keys(f).filter(k => WORD.test(k) || SLIDE.test(k) || CELLS.test(k)), xml = new Map(parts.map(k => [k, text(f[k])]))
  const block = (k: string) => (WORD.test(k) ? /<w:p[ >](?:(?!<w:p[ >])[\s\S])*?<\/w:p>/g : SLIDE.test(k) ? /<a:p[ >][\s\S]*?<\/a:p>/g : /<si>[\s\S]*?<\/si>|<is>[\s\S]*?<\/is>/g), bit = (k: string) => (WORD.test(k) ? /(<w:t(?: [^>]*)?>)([\s\S]*?)(<\/w:t>)/g : SLIDE.test(k) ? /(<a:t>)([\s\S]*?)(<\/a:t>)/g : /(<t(?: [^>]*)?>)([\s\S]*?)(<\/t>)/g)
  const said = (k: string, s: string) => plain([...s.matchAll(bit(k))].map(m => m[2]).join('')).replace(/\s+/g, ' ').trim()
  const get = await run([...xml].flatMap(([k, s]) => (s.match(block(k)) ?? []).map(b => said(k, b))))
  const mirror = (k: string, s: string) => WORD.test(k) ? s.replace(/<w:bidiVisual(?: [^>]*)?\/>/g, '').replace(/<w:tblPr>(<w:tblStyle [^>]*\/>)?(<w:tblpPr [^>]*\/>)?(<w:tblOverlap [^>]*\/>)?/g, m => (rtl ? `${m}<w:bidiVisual/>` : m))
    : CELLS.test(k) ? s.replace(/(<sheetView\b[^>]*?) rightToLeft="\w+"/g, '$1').replace(/<sheetView\b/g, m => (rtl ? `${m} rightToLeft="1"` : m)) : s
  for (const [k, s] of xml) f[k] = strToU8(mirror(k, s).replace(block(k), b => {
    const old = said(k, b), now = get(old); if (!old || now === old) return b
    const bits = [...b.matchAll(bit(k))], main = bits.reduce((m, z, i) => (z[2].length > bits[m][2].length ? i : m), 0); let i = 0
    b = b.replace(bit(k), (_, a: string, _t: string, z: string) => `${WORD.test(k) && !a.includes('space') ? '<w:t xml:space="preserve">' : a}${i++ === main ? esc(now) : ''}${z}`)
    if (WORD.test(k)) { b = b.replace(/<w:bidi(?: [^>]*)?\/>/g, ''); if (rtl) b = /<w:pPr>/.test(b) ? b.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/, (_, p: string) => { const at = p.search(/<w:(adjustRightInd|snapToGrid|spacing|ind|contextualSpacing|mirrorIndents|suppressOverlap|jc|textDirection|textAlignment|textboxTightWrap|outlineLvl|divId|cnfStyle|rPr|sectPr|pPrChange)\b/), n = at < 0 ? p.length : at; return `<w:pPr>${p.slice(0, n)}<w:bidi/>${p.slice(n)}</w:pPr>` }) : b.replace(/^<w:p(?: [^>]*)?>/, m => `${m}<w:pPr><w:bidi/></w:pPr>`) }
    if (SLIDE.test(k)) { b = b.replace(/(<a:pPr[^>]*?) rtl="\d"/, '$1'); if (rtl) b = /<a:pPr/.test(b) ? b.replace(/<a:pPr/, '<a:pPr rtl="1"') : b.replace(/^<a:p>/, '<a:p><a:pPr rtl="1"/>') }
    return b
  }))
  return zipSync(f)
}
