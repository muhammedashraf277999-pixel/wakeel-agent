import { eating } from './eating'
import { human } from './human'
import { muscle } from './muscle'
import { strength } from './strength'

export type Guide = { src: [string, string][]; text: string }
/** A detailed guide to every book of the plan, by the book's name. Ours from public sources: no text of a book is in it. */
export const GUIDES: Record<string, Guide> = { ...strength, ...muscle, ...eating, ...human }
export type Part = { title: string; own: boolean; lines: string[] }
export const partsOf = (text: string): Part[] => text.trim().split(/\n(?=#)/).map(p => { const [h, ...lines] = p.split('\n'); return { title: h.replace(/^#\+? /, ''), own: h.startsWith('#+'), lines } })
