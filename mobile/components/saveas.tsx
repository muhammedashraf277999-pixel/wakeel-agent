import { Pressable, View } from 'react-native'
import { useState } from 'react'
import { t } from '../lib/i18n'
import { Result, useFree } from './free'
import { Button, Chips, Icon, T, useColors } from './ui'

export type Kind = '' | 'docx' | 'pdf' | 'pptx' | 'xlsx'
const files = [['pdf', 'PDF'], ['docx', 'Word'], ['pptx', 'PowerPoint'], ['xlsx', 'Excel']] as const
/** Chosen before the work: what the result comes as. */
export const Kinds = ({ value, onChange }: { value: Kind; onChange: (v: Kind) => void }) => <><T w={500} size={14}>{t('النتيجة تطلع إيه؟', 'What should the result be?')}</T><Chips value={value} onChange={onChange} items={[{ v: '' as Kind, label: t('رد هنا', 'An answer here') }, ...files.map(([v, label]) => ({ v: v as Kind, label }))]} /></>
export const asFile = (k: Kind) => (k ? `\n\nسلّم النتيجة ملف ${files.find(f => f[0] === k)![1]} كامل ومنسق بـ make_document واسمه ينتهي بـ .${k}، واكتب لي هنا ملخص قصير بأهم اللي فيه.` : '')
/** The same result as a file of any kind, made on the device: nothing is done again and no model is asked. */
export function SaveAs({ title, text }: { title: string; text: string }) {
  const c = useColors(), free = useFree(), [open, setOpen] = useState(false)
  const name = (text.match(/^\s*#+\s+(.+)$/m)?.[1] ?? title.split('\n')[0]).replace(/[\\/:*?"<>|#`]|\*\*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || t('النتيجة', 'Result')
  return <View style={{ gap: 10 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('احفظها ملف', 'Save as a file')} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="document-outline" size={18} color={c.accent} /><T size={14} w={500} color={c.accent} style={{ flex: 1 }}>{t('احفظها ملف: PDF أو Word أو PowerPoint أو Excel', 'Save as a file: PDF, Word, PowerPoint or Excel')}</T><Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.accent} /></Pressable>
    {open ? <><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{files.map(([k, label]) => <Button key={k} kind="soft" style={{ flexGrow: 1 }} disabled={free.busy} title={label} onPress={() => free.run('make_document', { name: `${name}.${k}`, content: text.replace(/^\s*!\[[^\]]*\]\([^)]*\)\s*$/gm, ''), plain: true })} />)}</View><Result of={free} /></> : null}
  </View>
}
