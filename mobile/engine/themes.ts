/** Main, heading, soft, deep, words on deep, lines, pale. The first is what the builders below write; the others take its place. */
export const THEMES = {
  green: ['0F7A5A', '0F5A43', 'E3F1EB', '0B3B2D', 'D5EDE4', 'C9D3CF', 'F3F8F6'], blue: ['1F6FB2', '174F80', 'E4EEF8', '0C2F4F', 'D3E4F4', 'CAD3DC', 'F3F7FB'], purple: ['6B4BB8', '4B3385', 'EDE8F8', '2A1A52', 'DED4F3', 'D3CEDD', 'F8F6FC'],
  orange: ['B9501A', '863A0F', 'FBEBE1', '4A1F08', 'F6DCCB', 'DDD2CB', 'FDF7F3'], black: ['333A3F', '1F2427', 'ECEEEF', '15191C', 'DADEE0', 'CFD3D5', 'F6F7F7'],
}
export type Theme = keyof typeof THEMES
/** A set of the app's, or one made from the person's own color. */
export type Look = Theme | string[]
export const setOf = (l: Look) => (typeof l === 'string' ? THEMES[l] : l)
export const themeOf = (v: unknown): Theme => (typeof v === 'string' && Object.hasOwn(THEMES, v) ? v as Theme : 'green')
