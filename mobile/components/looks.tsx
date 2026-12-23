import { View } from 'react-native'
import { THEMES, type Theme } from '../engine/themes'
import { t } from '../lib/i18n'
import { Icon, Press, T, useColors } from './ui'

const names = (): Record<Theme, string> => ({ green: t('أخضر', 'Green'), blue: t('أزرق', 'Blue'), purple: t('بنفسجي', 'Purple'), orange: t('برتقالي', 'Orange'), black: t('أسود', 'Black') })
/** The colors a file or design is made in. */
export function Looks({ value, onChange }: { value: string; onChange: (v: Theme) => void }) {
  const c = useColors(), n = names()
  return <View style={{ gap: 8 }}><T w={500} size={14}>{t('الألوان', 'Colors')}</T><View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{(Object.keys(THEMES) as Theme[]).map(k => <Press key={k} accessibilityRole="radio" accessibilityState={{ checked: value === k }} accessibilityLabel={n[k]} onPress={() => onChange(k)}
    style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: `#${THEMES[k][0]}`, borderWidth: 3, borderColor: value === k ? c.text : 'transparent' }}>{value === k ? <Icon name="checkmark" size={20} color="#fff" /> : <View />}</Press>)}</View></View>
}
