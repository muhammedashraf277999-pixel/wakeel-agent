const AR = /[\u0600-\u06ff]+/g, bare = (s: string) => s.replace(/```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+/g, ' ')
/** Which side a text is written from. Arabic keeps the right even with foreign names in it, and one Arabic name does not turn an English text. */
export const rtlOf = (s: string) => { const b = bare(s), ar = b.match(AR)?.length ?? 0; return ar > 0 && ar * 4 >= (b.match(/[a-z]{2,}/gi)?.length ?? 0) }
/** One line of a text: a whole foreign sentence stands on its own side, a foreign name alone stays with the text around it. */
export const lineRtl = (line: string, all: boolean) => (all ? /[\u0600-\u06ff]/.test(line) || (bare(line).match(/[a-z]{2,}/gi)?.length ?? 0) < 4 : rtlOf(line))
/** 2 is said as one word, and 3 to 10 take the plural. */
export const dayz = (n: number) => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n >= 3 && n <= 10 ? `${n} أيام` : `${n} يوم`)
