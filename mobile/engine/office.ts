import { strToU8, unzipSync, zipSync } from 'fflate'
import { bytes, text } from './platform'

// Word, Excel, PowerPoint and the page a PDF is printed from. The model writes Markdown or rows; the file format is built here.
export type Block = { t: 'h'; n: number; text: string } | { t: 'p' | 'code'; text: string } | { t: 'li'; mark: string; text: string } | { t: 'table'; rows: string[][] } | { t: 'break' }
export function blocks(md: string): Block[] {
  const out: Block[] = [], lines = md.replace(/\r/g, '').split('\n')
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], h = l.match(/^\s{0,3}(#{1,6})\s+(.*)/), li = l.match(/^\s*(?:([-*•])|(\d+[.)]))\s+(.*)/)
    if (/^\s*```/.test(l)) { const code: string[] = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]); out.push({ t: 'code', text: code.join('\n') }) }
    else if (h) out.push({ t: 'h', n: Math.min(h[1].length, 3), text: h[2].trim() })
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(l)) out.push({ t: 'break' })
    else if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) { const rows = [cells(l)]; i++; while (i + 1 < lines.length && lines[i + 1].includes('|')) rows.push(cells(lines[++i])); out.push({ t: 'table', rows }) }
    else if (li) out.push({ t: 'li', mark: li[2] ? li[2].replace(')', '.') : '•', text: li[3] })
    else if (l.trim()) { const last = out.at(-1); if (last?.t === 'p' && lines[i - 1]?.trim()) last.text += ` ${l.trim()}`; else out.push({ t: 'p', text: l.trim() }) }
  }
  return out
}
const esc = (s: unknown) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const isRtl = (s: string) => /[\u0590-\u08ff]/.test(s)
/** Text split at **bold**; other marks are dropped. */
const runs = (s: string) => s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').split(/\*\*/).map((x, i) => ({ text: x.replace(/`|__/g, ''), b: i % 2 === 1 })).filter(r => r.text)
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', OFF = 'http://schemas.openxmlformats.org', REL = `${OFF}/officeDocument/2006/relationships`
const rels = (list: [string, string][]) => `${XML}<Relationships xmlns="${OFF}/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`
const types = (list: [string, string][]) => `${XML}<Types xmlns="${OFF}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([p, t]) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`
const pack = (f: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)])))

// ---- Word
const wr = (s: string, all = false, extra = '') => runs(s).map(r => `<w:r><w:rPr>${all || r.b ? '<w:b/><w:bCs/>' : ''}${extra}${isRtl(r.text) ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`).join('')
const wp = (s: string, style = '', props = '', bold = false, rtl = isRtl(s)) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${rtl ? '<w:bidi/>' : ''}${props}</w:pPr>${wr(s, bold)}</w:p>`
export function docx(md: string) {
  const all = blocks(md)
  const body = all.map(b => b.t === 'h' ? wp(b.text, `Heading${b.n}`) : b.t === 'break' ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    : b.t === 'li' ? wp(`${b.mark} ${b.text}`, '', '<w:spacing w:after="60"/><w:ind w:left="500" w:hanging="300"/>')
    : b.t === 'code' ? b.text.split('\n').map(l => `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F4F3"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('') + '<w:p/>'
    : b.t === 'table' ? `<w:tbl><w:tblPr>${b.rows.some(r => isRtl(r.join(''))) ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="C9D3CF"/>`).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${b.rows[0].map(() => '<w:gridCol/>').join('')}</w:tblGrid>${b.rows.map((r, i) => `<w:tr>${i ? '' : '<w:trPr><w:tblHeader/></w:trPr>'}${b.rows[0].map((_, c) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${i ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="E3F1EB"/>'}</w:tcPr>${wp(r[c] ?? '', '', '<w:spacing w:after="0"/>', !i, b.rows.some(x => isRtl(x.join(''))))}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`
    : wp(b.text)).join('')
  const head = (n: number, size: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 240 : 180}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="0F5A43"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
  return pack({
    '[Content_Types].xml': types([['word/document.xml', 'wordprocessingml.document.main'], ['word/styles.xml', 'wordprocessingml.styles']]),
    '_rels/.rels': rels([['officeDocument', 'word/document.xml']]), 'word/_rels/document.xml.rels': rels([['styles', 'styles.xml']]),
    'word/styles.xml': `${XML}<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/><w:sz w:val="23"/><w:szCs w:val="25"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${head(1, 36)}${head(2, 30)}${head(3, 26)}</w:styles>`,
    'word/document.xml': `${XML}<w:document ${ns}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  })
}

// ---- Excel
export type Sheet = { name: string; rows: unknown[][] }
const col = (n: number): string => (n < 26 ? '' : col(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26))
// Formulas may compute, but not fetch, launch or link: the text may have come from a web page.
const safeFormula = (s: string) => s.length < 1000 && !/WEBSERVICE|HYPERLINK|FILTERXML|IMPORT|DDE|CALL|REGISTER|IMAGE|RTD|[|[\]]|https?:/i.test(s)
export function xlsx(sheets: Sheet[]) {
  const names = new Set<string>()
  const list = sheets.map((s, i) => { let name = String(s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:']/g, ' ').trim().slice(0, 28) || `Sheet${i + 1}`; while (names.has(name.toLowerCase())) name += i; names.add(name.toLowerCase()); return { name, rows: s.rows } })
  const sheet = (rows: unknown[][]) => {
    const width = Array.from({ length: Math.max(1, ...rows.map(r => r.length)) }, (_, c) => Math.min(60, Math.max(9, ...rows.slice(0, 300).map(r => String(r[c] ?? '').length + 3))))
    const cell = (v: unknown, r: number, c: number) => {
      const at = `r="${col(c)}${r + 1}" s="${r ? 0 : 1}"`
      if (v === null || v === undefined || v === '') return ''
      if (typeof v === 'number' && Number.isFinite(v)) return `<c ${at}><v>${v}</v></c>`
      if (typeof v === 'string' && v.startsWith('=') && v.length > 1 && safeFormula(v)) return `<c ${at}><f>${esc(v.slice(1))}</f></c>`
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(String(v).slice(0, 32_000))}</t></is></c>`
    }
    return `${XML}<worksheet xmlns="${OFF}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${isRtl(JSON.stringify(rows.slice(0, 20))) ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`
  }
  return pack({
    '[Content_Types].xml': types([['xl/workbook.xml', 'spreadsheetml.sheet.main'], ['xl/styles.xml', 'spreadsheetml.styles'], ...list.map((_, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, 'spreadsheetml.worksheet'])]),
    '_rels/.rels': rels([['officeDocument', 'xl/workbook.xml']]), 'xl/_rels/workbook.xml.rels': rels([...list.map((_, i): [string, string] => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]),
    'xl/workbook.xml': `${XML}<workbook xmlns="${OFF}/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${list.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${OFF}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF0F5A43"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3F1EB"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s.rows)])),
  })
}

// ---- PowerPoint
export function pptx(md: string) {
  const slides: { title: string; body: Block[] }[] = []
  for (const b of blocks(md)) {
    if (b.t === 'h' && (b.n < 3 || !slides.length)) slides.push({ title: b.text, body: [] })
    else if (b.t !== 'break') { if (!slides.length) slides.push({ title: '', body: [] }); slides.at(-1)!.body.push(b) }
  }
  if (!slides.length) throw new Error('اكتب محتوى الشرائح')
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
    const words = s.body.filter(b => b.t !== 'table') as Exclude<Block, { t: 'table' | 'break' }>[], tab = s.body.find(b => b.t === 'table') as { rows: string[][] } | undefined
    const cover = i === 0 && words.length <= 2 && !tab, size = words.length > 9 ? 1500 : words.length > 6 ? 1800 : 2200
    const lines = words.map(b => para(b.t === 'li' ? `${b.mark}  ${b.text}` : b.text, cover ? 2200 : b.t === 'h' ? size + 200 : size, cover ? 'D5EDE4' : '1D2B26', b.t === 'h', cover ? 'ctr' : '')).join('')
    return `${XML}<p:sld ${A}>${tree(`${bg(cover ? '0B3B2D' : 'FFFFFF')}<p:spTree>${group}${cover ? box(2, 'title', 900000, 2000000, W - 1800000, 1500000, 'b', para(s.title, 4400, 'FFFFFF', true, 'ctr')) + box(3, 'body', 900000, 3650000, W - 1800000, 1300000, 't', lines)
      : bar(0, 0, W, 90000, '0F7A5A') + box(2, 'title', 696000, 380000, W - 1392000, 900000, 'ctr', para(s.title, 3000, '0F5A43', true)) + (words.length ? box(3, 'body', 696000, 1450000, W - 1392000, tab ? 1900000 : H - 1950000, 't', lines) : '') + (tab ? table(tab.rows, words.length ? 3500000 : 1500000) : '')}</p:spTree>`)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  }
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', line = `<a:ln w="9525">${fill}</a:ln>`, effect = '<a:effectStyle><a:effectLst/></a:effectStyle>', rgb = (k: string, v: string) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`
  const holders = box(2, 'title', 696000, 380000, W - 1392000, 900000, 'ctr', '') + box(3, 'body', 696000, 1450000, W - 1392000, H - 1950000, 't', '')
  return pack({
    '[Content_Types].xml': types([['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'], ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'], ['ppt/theme/theme1.xml', 'theme'], ...slides.map((_, i): [string, string] => [`ppt/slides/slide${i + 1}.xml`, 'presentationml.slide'])]),
    '_rels/.rels': rels([['officeDocument', 'ppt/presentation.xml']]),
    'ppt/_rels/presentation.xml.rels': rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`])]),
    'ppt/presentation.xml': `${XML}<p:presentation ${A}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="${W}"/></p:presentation>`,
    'ppt/slideMasters/slideMaster1.xml': `${XML}<p:sldMaster ${A}>${tree(`${bg('FFFFFF')}<p:spTree>${group}${holders}</p:spTree>`)}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': `${XML}<p:sldLayout ${A} type="obj">${tree(`<p:spTree>${group}${holders}</p:spTree>`)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/theme/theme1.xml': `${XML}<a:theme xmlns:a="${OFF}/drawingml/2006/main" name="Wakeel"><a:themeElements><a:clrScheme name="Wakeel">${rgb('dk1', '1D2B26')}${rgb('lt1', 'FFFFFF')}${rgb('dk2', '0B3B2D')}${rgb('lt2', 'F3F8F6')}${rgb('accent1', '0F7A5A')}${rgb('accent2', '2BA57C')}${rgb('accent3', 'D9A441')}${rgb('accent4', '3B7DB8')}${rgb('accent5', 'C75D4B')}${rgb('accent6', '6C7A75')}${rgb('hlink', '0F7A5A')}${rgb('folHlink', '6C7A75')}</a:clrScheme><a:fontScheme name="Wakeel"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Wakeel"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    ...Object.fromEntries(slides.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, slide(s, i)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['slideLayout', '../slideLayouts/slideLayout1.xml']])]])),
  })
}

// ---- the page a PDF is printed from
export function pdfPage(md: string) {
  const x = (s: string) => runs(s).map(r => (r.b ? `<b>${esc(r.text)}</b>` : esc(r.text))).join('')
  const body = blocks(md).map(b => b.t === 'h' ? `<h${b.n} dir="auto">${x(b.text)}</h${b.n}>` : b.t === 'break' ? '<hr>' : b.t === 'code' ? `<pre dir="ltr">${esc(b.text)}</pre>` : b.t === 'li' ? `<div class="li" dir="auto"><span>${esc(b.mark)}</span><span>${x(b.text)}</span></div>`
    : b.t === 'table' ? `<table dir="${b.rows.some(r => isRtl(r.join(''))) ? 'rtl' : 'ltr'}">${b.rows.map((r, i) => `<tr>${b.rows[0].map((_, c) => (i ? `<td>${x(r[c] ?? '')}</td>` : `<th>${x(r[c] ?? '')}</th>`)).join('')}</tr>`).join('')}</table>` : `<p dir="auto">${x(b.text)}</p>`).join('\n')
  return `<!doctype html><html dir="${isRtl(md.slice(0, 2000)) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta http-equiv="content-security-policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="viewport" content="width=700"><style>
@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;width:100%;font:15px/1.75 'Segoe UI','Noto Naskh Arabic','Noto Sans Arabic',Tahoma,Arial,sans-serif;color:#1d2b26;background:#fff;overflow-wrap:anywhere}
h1,h2,h3{color:#0f5a43;line-height:1.4;margin:18px 0 8px;break-after:avoid}h1{font-size:26px;border-bottom:2px solid #0f7a5a;padding-bottom:6px;margin-top:0}h2{font-size:20px}h3{font-size:17px}p{margin:0 0 10px}
.li{display:flex;gap:8px;margin:0 0 6px;padding-inline-start:10px}table{width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:14px}th,td{border:1px solid #c9d3cf;padding:6px 9px;text-align:start;vertical-align:top}th{background:#e3f1eb}tr{break-inside:avoid}pre{background:#f2f4f3;padding:10px;white-space:pre-wrap;font:12.5px/1.6 Consolas,monospace}hr{border:0;border-top:1px solid #c9d3cf;margin:16px 0}</style></head><body>${body}</body></html>`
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
