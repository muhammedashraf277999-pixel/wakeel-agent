import { Image, ScrollView, View } from 'react-native'
import { lengthOf, type Film } from '../lib/film'
import { t } from '../lib/i18n'
import { Icon, Press, T, useColors } from './ui'

const Tool = ({ icon, label, off, bad, onPress }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; off?: boolean; bad?: boolean; onPress: () => void }) => {
  const c = useColors(), color = bad ? c.bad : c.accent
  return <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} disabled={off} onPress={onPress} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: off ? 0.35 : 1 }}><Icon name={icon} size={20} color={color} /><T size={11} color={color}>{label}</T></Press>
}
/** Every scene in its place, as wide as it is long. The one pressed is the one the tools and the card below work on. */
export function Timeline({ film, seen, at, onPick, onMove, onSplit, onCopy, onAdd, onRemove }: { film: Film; seen: Record<string, { uri: string }>; at: number; onPick: (n: number) => void; onMove: (by: number) => void; onSplit: (() => void) | null; onCopy: () => void; onAdd: () => void; onRemove: () => void }) {
  const c = useColors(), full = film.scenes.length >= 24
  return <View style={{ gap: 6 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
      {film.scenes.map((s, n) => { const long = lengthOf(s), on = n === at; return <Press key={s.id} accessibilityRole="button" accessibilityLabel={t(`مشهد ${n + 1} على الخط الزمني`, `Scene ${n + 1} on the timeline`)} accessibilityState={{ selected: on }} onPress={() => onPick(n)} style={{ width: Math.round(Math.max(60, Math.min(220, long * 16))), height: 92, borderRadius: 12, overflow: 'hidden', borderWidth: 3, borderColor: on ? c.accent : c.line, backgroundColor: c.soft, justifyContent: 'flex-end' }}>
        {seen[s.id] ? <Image source={{ uri: seen[s.id].uri }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null}
        <View style={{ backgroundColor: 'rgba(8,12,26,0.62)', paddingHorizontal: 6, paddingVertical: 2 }}><T size={11} color="#FFFFFF" lines={1}>{`${n + 1} · ${Math.round(long)}${t('ث', 's')}`}</T></View></Press> })}
    </ScrollView>
    <View style={{ flexDirection: 'row' }}>
      <Tool icon="chevron-up" label={t('قدّم', 'Earlier')} off={at === 0} onPress={() => onMove(-1)} /><Tool icon="chevron-down" label={t('أخّر', 'Later')} off={at >= film.scenes.length - 1} onPress={() => onMove(1)} />
      <Tool icon="cut" label={t('قسّم', 'Split')} off={!onSplit || full} onPress={() => onSplit?.()} /><Tool icon="copy" label={t('كرّر', 'Repeat')} off={full} onPress={onCopy} /><Tool icon="add" label={t('مشهد جديد', 'New scene')} off={full} onPress={onAdd} /><Tool icon="trash-outline" label={t('شيله', 'Remove')} bad off={film.scenes.length < 2} onPress={onRemove} />
    </View>
  </View>
}
