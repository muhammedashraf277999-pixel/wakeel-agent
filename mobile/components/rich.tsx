import { Fragment, useState, type ReactNode } from 'react'
import { Linking, Platform, ScrollView, Text, View } from 'react-native'
import { router } from 'expo-router'
import { openFile } from '../lib/transfer'
import { lineRtl, rtlOf } from '../engine/side'
import { getLang, t } from '../lib/i18n'
import { Icon, Press, T, useColors, type IconName } from './ui'

const inline = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|(?<![*\w])\*(?!\s)[^*\n]+(?<!\s)\*(?![*\w])|(?<![_\w])_(?!\s)[^_\n]+(?<!\s)_(?![_\w])|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()،؛]+)/g
export type Source = { kind: 'file' | 'chat' | 'task' | 'memory' | 'event'; id: string; title: string; at?: string }
const looks: Record<Source['kind'], IconName> = { file: 'document-text-outline', chat: 'chatbubble-outline', task: 'checkbox-outline', memory: 'bookmark-outline', event: 'calendar-outline' }
const from = (s: Source) => s.kind === 'file' ? t(`من ملف: ${s.title}`, `From file: ${s.title}`) : s.kind === 'chat' ? t('من محادثة سابقة', 'From an earlier chat') : s.kind === 'task' ? t('من مهمة سابقة', 'From an earlier task') : s.kind === 'event' ? t('من مواعيدك', 'From your calendar') : t('من اللي فاكره عنك', 'From what I remember about you')
/** What of the person's own an answer stands on. A tap opens the file or the chat. */
export function Sources({ list }: { list: Source[] }) {
  const c = useColors(), [gone, setGone] = useState('')
  const open = (s: Source) => { if (s.kind === 'file') openFile(s.id).catch(e => setGone((e as Error).message)); else if (s.kind === 'chat') router.push(`/chat/${s.id}`); else if (s.kind === 'task') router.push(`/task/${s.id}`); else router.push(s.kind === 'event' ? '/events' : '/memory') }
  if (!list.length) return null
  return <View style={{ gap: 6 }}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map(s => <Press key={`${s.kind}${s.id}`} accessibilityRole="button" accessibilityLabel={`${t('المصدر', 'Source')}: ${s.title}${s.at ? ` · ${s.at}` : ''}`} hitSlop={6} onPress={() => open(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 260, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12 }}>
    <Icon name={looks[s.kind]} size={14} color={c.accent} /><T size={12} w={500} lines={1} style={{ flexShrink: 1 }}>{from(s)}</T></Press>)}</View>{gone ? <T size={12} color={c.bad}>{gone}</T> : null}</View>
}
/** An answer with headings, lists, tables, code and links. Nothing in it can run or load by itself. */
export function Rich({ text }: { text: string }) {
  const c = useColors(), mono = Platform.OS === 'web' ? 'Consolas, monospace' : 'monospace'
  const link = (label: string, url: string, k: number) => <Text key={k} accessibilityRole="link" onPress={() => { Linking.openURL(url) }} style={{ color: c.accent, textDecorationLine: 'underline' }}>{label}</Text>
  const say = (s: string): ReactNode => s.split(inline).map((p, i) => {
    if (p.startsWith('**') && p.length > 4) return <Text key={i} style={{ fontFamily: 'Plex_700' }}>{p.slice(2, -2)}</Text>
    if (/^~~.+~~$/.test(p)) return <Text key={i} style={{ textDecorationLine: 'line-through' }}>{p.slice(2, -2)}</Text>
    if (/^\*[^*]+\*$|^_[^_]+_$/.test(p)) return <Text key={i} style={{ fontStyle: 'italic' }}>{p.slice(1, -1)}</Text>
    if (p.startsWith('`') && p.length > 2) return <Text key={i} style={{ fontFamily: mono, backgroundColor: c.soft }}>{p.slice(1, -1)}</Text>
    const l = p.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
    if (l) return link(l[1], l[2], i)
    if (/^https?:\/\//.test(p)) { const url = p.replace(/[.,:;!?]+$/, ''); return <Fragment key={i}>{link(url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48), url, i)}{p.slice(url.length)}</Fragment> }
    return p
  })
  // Each line stands on the side of its own language, whatever the language of the app. The unseen mark keeps an Arabic line that begins with a foreign name on the right.
  const ui = getLang() === 'ar', all = rtlOf(text), side = (s: string) => { const r = lineRtl(s, all), first = /[a-z\u0600-\u06ff]/i.exec(s)?.[0] ?? '', starts = /[\u0600-\u06ff]/.test(first); return { mark: !first || starts === r ? '' : r ? '\u200f' : '\u200e', turned: r !== ui, style: r === ui ? undefined : { writingDirection: r ? 'rtl' as const : 'ltr' as const, textAlign: Platform.OS === 'web' ? r ? 'right' as const : 'left' as const : 'right' as const } } }
  const out: ReactNode[] = [], lines = text.replace(/\r/g, '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], k = out.length
    if (l.trim().startsWith('```')) {
      const from = ++i
      while (i < lines.length && !lines[i].trim().startsWith('```')) i++
      out.push(<ScrollView key={k} horizontal style={{ backgroundColor: c.bg, borderColor: c.line, borderWidth: 1, borderRadius: 14, direction: 'ltr' }} contentContainerStyle={{ padding: 14 }}><Text selectable style={{ fontFamily: mono, fontSize: 13, lineHeight: 21, color: c.text, writingDirection: 'ltr', textAlign: 'left' }}>{lines.slice(from, i).join('\n')}</Text></ScrollView>)
    } else if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) {
      const cells = (s: string) => s.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim()), rows = [cells(l)]
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cells(lines[i]))
      i--
      out.push(<ScrollView key={k} horizontal contentContainerStyle={{ flexGrow: 1 }} style={{ borderColor: c.line, borderWidth: 1, borderRadius: 14 }}><View style={{ flexGrow: 1 }}>{rows.map((r, n) => <View key={n} style={{ flexDirection: side(rows.flat().join(' ')).turned ? 'row-reverse' : 'row', backgroundColor: n ? undefined : c.soft, borderTopWidth: n ? 1 : 0, borderColor: c.line }}>{rows[0].map((_, m) => <View key={m} style={{ flexGrow: 1, flexBasis: 130, width: 130, padding: 10 }}><T size={14} w={n ? 400 : 700} selectable style={/[\u0600-\u06ff]/.test(r[m] ?? '') ? undefined : { writingDirection: 'ltr' }}>{say(r[m] ?? '')}</T></View>)}</View>)}</View></ScrollView>)
    } else if (/^\s*([-*_])\1\1+\s*$/.test(l)) out.push(<View key={k} style={{ height: 1, backgroundColor: c.line, marginVertical: 4 }} />)
    else if (/^#{1,6}\s/.test(l)) out.push(<T key={k} selectable size={/^#{1,2}\s/.test(l) ? 19 : 17} w={700} style={[{ marginTop: k ? 8 : 0 }, side(l).style]}>{side(l).mark}{say(l.replace(/^#+\s+/, '').replace(/\*\*/g, ''))}</T>)
    else if (/^\s*>/.test(l)) {
      const from = i; while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1])) i++
      out.push(<View key={k} style={{ flexDirection: 'row', overflow: 'hidden', backgroundColor: c.soft, borderRadius: 10 }}><View style={{ width: 3, backgroundColor: c.accent }} /><View style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 10 }}><T size={15} selectable>{say(lines.slice(from, i + 1).map(x => x.replace(/^\s*>\s?/, '')).join('\n'))}</T></View></View>)
    } else {
      const b = l.match(/^(\s*)([-*•]|\d+[.)]|[٠-٩]+[.)-])\s+(.*)$/)
      if (b) out.push(<View key={k} style={{ flexDirection: side(b[3]).turned ? 'row-reverse' : 'row', gap: 8, paddingStart: Math.min(b[1].length, 8) * 5 }}><T size={16} w={500} color={c.accent}>{/\d|[٠-٩]/.test(b[2]) ? b[2] : '•'}</T><T size={16} selectable style={[{ flex: 1 }, side(b[3]).style]}>{side(b[3]).mark}{say(b[3])}</T></View>)
      else if (l.trim()) out.push(<T key={k} size={16} selectable style={side(l).style}>{side(l).mark}{say(l)}</T>)
    }
  }
  return <View style={{ gap: 8 }}>{out}</View>
}
