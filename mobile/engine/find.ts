export const flat = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
/** True when every word typed starts a word of the text, with or without the Arabic "the". */
export const hits = (typed: string, text: string) => {
  const cut = (s: string) => flat(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean), bare = (w: string) => w.replace(/^ال(?=.{2})/, ''), all = cut(text).flatMap(w => [w, bare(w)])
  return cut(typed).every(w => all.some(x => x.startsWith(w) || x.startsWith(bare(w))))
}
