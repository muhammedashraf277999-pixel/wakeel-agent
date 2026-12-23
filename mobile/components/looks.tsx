import { View } from 'react-native'
import { THEMES, type Theme } from '../engine/themes'
import { useApi } from '../lib/api'
import { t } from '../lib/i18n'
import { Icon, Press, T, useColors } from './ui'

const names = (): Record<Theme, string> => ({ green: t('أخضر', 'Green'), blue: t('أزرق', 'Blue'), purple: t('بنفسجي', 'Purple'), orange: t('برتقالي', 'Orange'), black: t('أسود', 'Black') })
export type Look = Theme | 'brand'
export type Brand = { on: boolean; name: string; line: string; phone: string; email: string; site: string; address: string; tax: string; color: string; about: string; logo: string }
/** The person's own brand, or null while it is off or not set. */
export const useBrand = () => { const b = useApi<{ brand: Brand | null }>('/brand').data?.brand; return b?.on ? b : null }
export function Dots<V extends string>({ label, items, value, onChange }: { label: string; items: { v: V; name: string; color: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors()
  return <View style={{ gap: 8 }}><T w={500} size={14}>{label}</T><View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{items.map(({ v, name, color }) => <Press key={v} accessibilityRole="radio" accessibilityState={{ checked: value === v }} accessibilityLabel={name} onPress={() => onChange(v)}
    style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: `#${color}`, borderWidth: 3, borderColor: value === v ? c.text : 'transparent' }}>{value === v ? <Icon name="checkmark" size={20} color="#fff" /> : <View />}</Press>)}</View></View>
}
/** The colors a file or design is made in: the brand's own first, when there is one. */
export function Looks({ value, onChange }: { value: Look; onChange: (v: Look) => void }) {
  const n = names(), b = useBrand()
  return <Dots<Look> label={b ? t(`الألوان (أول واحد: ${b.name})`, `Colors (first: ${b.name})`) : t('الألوان', 'Colors')} value={value === 'brand' && !b ? 'green' : value} onChange={onChange}
    items={[...(b ? [{ v: 'brand' as const, name: t('ألوان البراند', 'Brand colors'), color: b.color }] : []), ...(Object.keys(THEMES) as Theme[]).map(v => ({ v, name: n[v], color: THEMES[v][0] }))]} />
}
