import { View } from 'react-native'
import { t } from '../lib/i18n'
import { Icon, Row, T, useColors } from './ui'

/** Requests and tokens of a run, by the model that answered. */
export type Used = Record<string, { calls: number; tokens: number }>
export const short = (n: number) => (n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')} ${t('ألف', 'K')}` : `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} ${t('مليون', 'M')}`)
export const total = (u: Used) => Object.values(u).reduce((a, x) => ({ calls: a.calls + x.calls, tokens: a.tokens + x.tokens }), { calls: 0, tokens: 0 })
export const add = (l: Used[]): Used => { const out: Used = {}; for (const u of l) for (const [k, x] of Object.entries(u)) out[k] = { calls: (out[k]?.calls ?? 0) + x.calls, tokens: (out[k]?.tokens ?? 0) + x.tokens }; return out }
export const useText = (u: Used) => { const { calls, tokens } = total(u); return t(`${short(tokens)} توكن في ${calls} ${calls > 2 && calls < 11 ? 'طلبات' : 'طلب'}`, `${short(tokens)} tokens in ${calls} request${calls === 1 ? '' : 's'}`) }
export function UsedLine({ used }: { used: Used }) {
  const c = useColors(), list = Object.entries(used).sort((a, b) => b[1].tokens - a[1].tokens)
  if (!list.length) return null
  return <View style={{ gap: 4 }}><Row><Icon name="speedometer-outline" size={18} color={c.dim} /><T size={14} w={500} style={{ flex: 1 }}>{t('استهلك', 'Used')} {useText(used)}</T></Row>
    {list.map(([m, x]) => <Row key={m}><T size={13} dim lines={1} style={{ flex: 1 }}>{m}</T><T size={13} dim>{short(x.tokens)}</T></Row>)}</View>
}
