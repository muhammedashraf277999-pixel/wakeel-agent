import { useState } from 'react'
import { Choose, Result, useFree } from '../components/free'
import { Button, Chips, Screen, T } from '../components/ui'
import { t } from '../lib/i18n'

type Column = { name: string; number: boolean; date: boolean }
/** Exact totals and a chart from an Excel or CSV file, by choosing columns. */
export default function Table() {
  const [file, setFile] = useState<string[]>([]), [columns, setColumns] = useState<Column[]>([]), [by, setBy] = useState(''), [value, setValue] = useState(''), [op, setOp] = useState('sum'), [chart, setChart] = useState('bar'), [period, setPeriod] = useState('month'), free = useFree()
  const choose = async (v: string[]) => {
    setFile(v); setColumns([]); setBy(''); setValue(''); free.clear(); if (!v.length) return
    const r = await free.run('analyze_table', { file: v[0] }); if (!r) return
    // The overview has a row for each column: its name, filled cells, numbers, ..., an example.
    const rows = r.text.split('\n').filter(l => l.startsWith('|')).slice(2).map(l => l.slice(1, -1).split('|').map(z => z.trim()))
    const list = rows.map(z => ({ name: z[0], number: !!z[3], date: /^\d{4}[-/]\d{1,2}|^\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(z[7] ?? '') })); setColumns(list); setBy(list.find(z => !z.number)?.name ?? ''); setValue(list.find(z => z.number)?.name ?? '')
  }
  const group = columns.find(z => z.name === by), ops: [string, string][] = [['sum', t('المجموع', 'Sum')], ['avg', t('المتوسط', 'Average')], ['count', t('العدد', 'Count')], ['max', t('الأعلى', 'Highest')], ['min', t('الأقل', 'Lowest')]]
  return <Screen back title={t('تحليل جدول', 'Analyze a table')} footer={columns.length ? <Button icon="bar-chart" busy={free.busy} disabled={free.busy || !by || (op !== 'count' && !value)} title={t('احسب وارسم', 'Calculate and draw')} onPress={() => free.run('analyze_table', { file: file[0], group_by: by, op, chart, ...(op === 'count' ? {} : { value }), ...(group?.date ? { period } : {}) })} /> : undefined}>
    <T dim>{t('حسابات دقيقة ورسم من ملف Excel أو CSV، من غير إنترنت ومن غير نموذج.', 'Exact numbers and a chart from an Excel or CSV file, with no internet and no model.')}</T>
    <Choose ends={/\.(csv|xlsx)$/i} value={file} onChange={choose} />
    {columns.length ? <>
      <T w={500} size={14}>{t('قسّم حسب', 'Group by')}</T><Chips value={by} onChange={setBy} items={columns.map(z => ({ v: z.name, label: z.name }))} />
      {group?.date ? <Chips value={period} onChange={setPeriod} items={[{ v: 'day', label: t('كل يوم', 'By day') }, { v: 'month', label: t('كل شهر', 'By month') }, { v: 'year', label: t('كل سنة', 'By year') }]} /> : null}
      <T w={500} size={14}>{t('احسب', 'Calculate')}</T><Chips value={op} onChange={setOp} items={ops.map(([v, label]) => ({ v, label }))} />
      {op !== 'count' ? <><T w={500} size={14}>{t('لعمود', 'Of the column')}</T><Chips value={value} onChange={setValue} items={columns.filter(z => z.number).map(z => ({ v: z.name, label: z.name }))} /></> : null}
      <T w={500} size={14}>{t('الرسم', 'Chart')}</T><Chips value={chart} onChange={setChart} items={[{ v: 'bar', label: t('أعمدة', 'Bars') }, { v: 'line', label: t('خط للتغير مع الوقت', 'Line, for change over time') }]} /></> : null}
    <Result of={free} />
  </Screen>
}
