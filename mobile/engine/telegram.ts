/** What the app writes (Markdown) in the forms that Telegram shows. Every word is escaped here, so text from a page can not become a button, a picture or a tag. */
import { lineRtl, rtlOf } from './side'
const MAX = 3500, RLM = '\u200f'
const RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/, LINE = /^\s*([-*_])(\s*\1){2,}\s*$/, HEAD = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/, ITEM = /^(\s*)(?:([-*+•])|(\d{1,3})[.)])\s+(.*)$/
type Block = { kind: 'text' | 'quote'; text: string } | { kind: 'head'; text: string; level: number } | { kind: 'item'; text: string; deep: number; n?: string } | { kind: 'code'; text: string } | { kind: 'table'; rows: string[][] } | { kind: 'gap' }
const isTable = (l: string[], i: number) => l[i].includes('|') && !!l[i + 1]?.includes('|') && RULE.test(l[i + 1])
const cells = (s: string) => s.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, ' ').trim())

function blocks(md: string): Block[] {
  const l = md.replace(/\r/g, '').split('\n'), out: Block[] = []
  for (let i = 0; i < l.length; i++) {
    const s = l[i], fence = s.match(/^\s*(```+|~~~+)/)?.[1]
    if (fence) { const code: string[] = []; while (++i < l.length && !l[i].trim().startsWith(fence)) code.push(l[i]); out.push({ kind: 'code', text: code.join('\n') }); continue }
    if (isTable(l, i)) {
      const rows = [cells(s)]; i++
      while (i + 1 < l.length && l[i + 1].includes('|') && l[i + 1].trim()) rows.push(cells(l[++i]))
      out.push({ kind: 'table', rows: rows.map(r => rows[0].map((_, n) => r[n] ?? '')) }); continue
    }
    const head = s.match(HEAD), item = LINE.test(s) ? null : s.match(ITEM)
    if (!s.trim() || LINE.test(s)) out.push({ kind: 'gap' })
    else if (head) out.push({ kind: 'head', text: head[2], level: head[1].length })
    else if (item) out.push({ kind: 'item', text: item[4], deep: Math.min(3, Math.floor(item[1].replace(/\t/g, '  ').length / 2)), n: item[3] })
    else if (/^\s*>/.test(s)) out.push({ kind: 'quote', text: s.replace(/^\s*>\s?/, '') })
    else out.push({ kind: 'text', text: s.trimEnd() })
  }
  return out
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Marks inside a line. What is not a whole mark is shown as it was written, except stars left alone. */
function inline(s: string): string {
  const kept: string[] = [], keep = (h: string) => `\u0001${kept.push(h) - 1}\u0002`
  const t = esc(s.replace(/[\u0001\u0002]/g, '').replace(/<br\s*\/?>/gi, ' '))
    .replace(/`([^`\n]+)`/g, (_, c: string) => keep(`<code>${c}</code>`))
    .replace(/!?\[([^\]\n]*)\]\((https?:\/\/[^\s)"]+)\)/g, (_, name: string, url: string) => `${keep(`<a href="${url}">`)}${name || url}${keep('</a>')}`)
    
    // A long address breaks an Arabic line, so the name of its site stands for it.
    .replace(/https?:\/\/[^\s<>"،؛]+/g, w => { const u = w.replace(/(?:[.,:;!?)\]*_]|&(?:gt|lt);?)+$/, ''); return `${keep(`<a href="${u}">${u.replace(/^https?:\/\/(?:www\.)?/, '').split(/[/?#]/)[0]}</a>`)}${w.slice(u.length)}` })
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<b>$1</b>').replace(/(?<![\p{L}\p{N}_])__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}_])/gu, '<b>$1</b>')
    .replace(/(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]+?)(?<=\S)\*(?![\p{L}\p{N}*])/gu, '<i>$1</i>').replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '<s>$1</s>').replace(/\*\*/g, '')
  return t.replace(/\u0001(\d+)\u0002/g, (_, n) => kept[+n])
}
const strip = (h: string) => h.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const flat = (s: string) => strip(inline(s))
/** A heading that has smaller ones under it opens a part, and looks like it. */
const opens = (l: Block[], i: number) => { const b = l[i], next = l.slice(i + 1).find(z => z.kind === 'head'); return b.kind === 'head' && b.level < 3 && next?.kind === 'head' && next.level > b.level }

/** For any Telegram, old or new: bold headings, real bullets, and a table told row by row. */
export function classic(md: string): string {
  const out: string[] = [], put = (s: string) => out.push(s), rtl = rtlOf(md)
  const l = blocks(md), parts = l.some((_, i) => opens(l, i))
  for (const [i, b] of l.entries()) {
    if (b.kind === 'gap') put('')
    else if (b.kind === 'head') { const part = opens(l, i); if (out.length && out.at(-1)) put(''); if (part && out.some(Boolean)) put('━━━━━━━━━━━━'); put(`${parts && b.level > 2 ? '🔹 ' : ''}<b>${esc(flat(b.text))}</b>`); if (part) put('') }
    else if (b.kind === 'item') put(`${'\u2003'.repeat(b.deep)}${b.n ? `${b.n}.` : b.deep ? '◦' : '•'} ${inline(b.text)}`)
    else if (b.kind === 'quote') put(`<blockquote>${inline(b.text)}</blockquote>`)
    else if (b.kind === 'code') put(`<pre>${esc(b.text)}</pre>`)
    else if (b.kind === 'text') put(inline(b.text))
    else if (b.kind === 'table') { const [top, ...rows] = b.rows; for (const [n, r] of rows.entries()) { if (!n || r[0] !== rows[n - 1][0]) { if (out.length && out.at(-1)) put(''); put(`▪️ <b>${esc(flat(r[0]))}</b>`) } r.slice(1).forEach((c, i) => { if (c) put(`• ${inline(top[i + 1] ? `${top[i + 1]}: ${c}` : c)}`) }) } }
  }
  // A whole English line stands on the left. An Arabic one that begins with an English name would turn to the left, and its Arabic words with it.
  return out.map(s => (s && !s.startsWith('<pre>') && lineRtl(strip(s), rtl) ? RLM + s : s)).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
/** The same words without any marks, as Telegram gives them back in a reply. */
export const readBack = (md: string) => strip(classic(md)).replace(/[\u200f\s]+/g, ' ').trim()

/** A message with a real table in it (Bot API 10.1). Null when there is none, or when it is wider than Telegram takes. */
export function rich(md: string): { html: string; is_rtl: boolean } | null {
  const l = blocks(md); if (!l.some(b => b.kind === 'table') || l.some(b => b.kind === 'table' && b.rows[0].length > 20)) return null
  const items = (from: number, deep: number): [string, number] => {
    let i = from, h = ''; const tag = (l[from] as { n?: string }).n ? 'ol' : 'ul', start = (l[from] as { n?: string }).n
    while (i < l.length) {
      const b = l[i]; if (b.kind !== 'item' || b.deep < deep) break
      if (b.deep > deep) { const [inner, next] = items(i, b.deep); h = h.endsWith('</li>') ? `${h.slice(0, -5)}${inner}</li>` : `${h}<li>${inner}</li>`; i = next; continue }
      if (!!b.n !== (tag === 'ol')) break
      h += `<li>${inline(b.text)}</li>`; i++
    }
    return [`<${tag}${start && start !== '1' ? ` start="${start}"` : ''}>${h}</${tag}>`, i]
  }
  let html = ''
  for (let i = 0; i < l.length;) {
    const b = l[i]
    if (b.kind === 'item') { const [h, next] = items(i, b.deep); html += h; i = next; continue }
    if (b.kind === 'table') html += `<table bordered striped>${b.rows.map((r, n) => `<tr>${r.map(c => (n ? `<td>${inline(c)}</td>` : `<th>${esc(flat(c))}</th>`)).join('')}</tr>`).join('')}</table>`
    else if (b.kind === 'head') html += opens(l, i) ? `<h2>${esc(flat(b.text))}</h2>` : `<h3>${esc(flat(b.text))}</h3>`
    else if (b.kind === 'quote') html += `<blockquote>${inline(b.text)}</blockquote>`
    else if (b.kind === 'code') html += `<pre>${esc(b.text)}</pre>`
    else if (b.kind === 'text') html += `<p>${inline(b.text)}</p>`
    i++
  }
  return { html, is_rtl: rtlOf(md) }
}

/** Cuts a long text between its parts, never inside a word, a row or a mark. A table that is cut has its headings again. The same text is always cut the same way. */
export function pieces(md: string, max = MAX): string[] {
  const l = md.replace(/\r/g, '').trim().split('\n'), units: string[] = []; let most = max - 200 // room for the heading above a part
  const hard = (s: string, size: number) => { const c = [...s], o: string[] = []; for (let i = 0; i < c.length;) { let n = Math.min(c.length, i + size); if (n < c.length) { const sp = c.lastIndexOf(' ', n); if (sp > i + size / 2) n = sp } o.push(c.slice(i, n).join('').trim()); i = n } return o }
  const group = (lines: string[], top = '') => { let now = top; for (const s of lines.flatMap(s => (s.length + top.length > most ? hard(s, Math.max(500, most - top.length - 1)) : [s]))) { if (now !== top && now.length + s.length + 1 > most) { units.push(now); now = top } now += now ? `\n${s}` : s } if (now.trim() && now !== top) units.push(now) }
  for (let i = 0; i < l.length; i++) {
    if (!l[i].trim()) continue
    const from = i
    if (isTable(l, i)) { i++; while (i + 1 < l.length && l[i + 1].includes('|') && l[i + 1].trim()) i++; group(l.slice(from + 2, i + 1), l.slice(from, from + 2).join('\n')); continue }
    const fence = l[i].match(/^\s*(```+|~~~+)/)?.[1]
    if (fence) { while (i + 1 < l.length && !l[++i].trim().startsWith(fence)); const body = l.slice(from + 1, l[i].trim().startsWith(fence) && i > from ? i : i + 1), was = units.length; most -= 10; group(body); most += 10; for (let n = was; n < units.length; n++) units[n] = `\`\`\`\n${units[n]}\n\`\`\``; continue }
    while (i + 1 < l.length && l[i + 1].trim() && !isTable(l, i + 1) && !/^\s*(```|~~~)/.test(l[i + 1])) i++
    group(l.slice(from, i + 1))
  }
  const out: string[] = []; let now: string[] = [], size = 0
  for (const u of units) {
    if (now.length && size + u.length + 2 > max) { const head = now.length > 1 && !now.at(-1)!.includes('\n') && HEAD.test(now.at(-1)!) ? now.pop()! : ''; out.push(now.join('\n\n')); now = head && head.length + u.length + 2 <= max ? [head] : []; if (head && !now.length) out.push(head); size = now.length ? head.length + 2 : 0 }
    now.push(u); size += u.length + 2
  }
  if (now.length) out.push(now.join('\n\n'))
  return out
}
/** Without any marks, line by line, for when Telegram refuses the marks themselves. */
export const shownLines = (md: string) => strip(classic(md))
export const splitPlain = (s: string) => { const c = [...s], l: string[] = []; for (let i = 0; i < c.length; i += MAX) l.push(c.slice(i, i + MAX).join('')); return l }
