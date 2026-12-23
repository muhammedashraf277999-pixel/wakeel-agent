import type { Href } from 'expo-router'
import type { IconName } from '../components/ui'
import { flat, mend } from '../engine/find'
import { t } from './i18n'
import { jobs } from './ready'

export type Pick = { icon: IconName; label: string; to: Href }
/** The words that only ask for the thing, so what is left is its subject. */
const bare = (s: string) => s.replace(/^\s*((ممكن|لو سمحت|من فضلك|عايزك|عايز|عاوز|محتاج|اعملي|اعمل لي|اعمللي|اعمل|تعمل لي|تعمل|هات لي|هات|please|make me|make|create|i want|a|an)\s+)+/i, '').replace(/^\s*((ال)?فيديوهات|(ال)?فيديو|ريلز|ريل|reel|video)\s*(قصير|short)?\s*(عن|about|on|:)?\s*/i, '').trim()
/** Which part of the app fits a request, by fixed rules that cost nothing. Null leaves it to the agent, who has every tool. */
export function pick(text: string): Pick | null {
  const raw = text.trim(), s = flat(mend(raw)); if (raw.length < 8 || raw.length > 4000 || /https?:\/\//.test(raw)) return null
  // Something that already has a time, or is about finished work, is a plain task.
  if (/^(لخص|ترجم|اشرح|صحح|راجع|حلل|summari|translate|explain)/.test(s)) return null
  const go = (icon: IconName, label: string, pathname: string, params: Record<string, string>): Pick => ({ icon, label, to: { pathname, params } as unknown as Href })
  if (/فيديو|ريل|\breel|\bvideo/.test(s) && /اعمل|عايز|عاوز|انتج|محتاج|make|create|want/.test(s) && !/سكريبت|افكار|script|ideas/.test(s)) return go('videocam', t('استوديو الفيديو', 'Video studio'), '/studio', { about: bare(raw) || raw })
  const j = jobs().find(x => x.say.test(s)); if (j) return go(j.icon, j.title, '/ready', { id: j.id, about: raw })
  if (/(بحث|ابحث|دور) .{0,25}(عميق|معمق|شامل|مفصل|كله)|deep research/.test(s)) return go('telescope', t('البحث العميق', 'Deep research'), '/research', { about: raw })
  if (/(عايز|عاوز|نفسي|حابب) (اتعلم|اذاكر)|علمني|want to learn|teach me/.test(s)) return go('school', t('كورس كامل بمتابعة', 'A full course'), '/learn', { about: raw.replace(/^\s*(أنا\s+)?(عايز|عاوز|نفسي|حابب)\s+[أا]?تعلم\s+|^\s*علمني\s+|^i want to learn\s+/i, '') })
  if (/(لحد|لغايه) (الاخر|ما يخلص)|من (الاول|الالف) ل(لاخر|لياء)|(افتح|ابدا|اطلق|اعمل) (مشروع|متجر|شركه|بيزنس|براند|محل)(?!\p{L})|(open|start|launch) (a|my) (shop|store|business|company)/u.test(s)) return go('rocket', t('هدف ينفذه خطوة خطوة', 'A goal, done step by step'), '/projects', { goal: raw })
  return null
}
