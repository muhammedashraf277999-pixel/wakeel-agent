import { View } from 'react-native'
import { t } from '../lib/i18n'
import { Button, Row } from './ui'

const asks = (): [string, string][] => [
  [t('طلّع البيانات إكسل', 'Data to Excel'), t('اقرا الصورة وطلّع كل بياناتها في جدول، وهاتها ملف Excel.', 'Read the picture, take all its data into a table and give it to me as an Excel file.')],
  [t('ضيفها في جوجل شيت', 'Add to Google Sheets'), t('اقرا بيانات الصورة وضيفها في جوجل شيت اسمه: ', 'Read the data in the picture and add it to the Google Sheet named: ')],
  [t('ابحث عن اللي فيها', 'Search what it shows'), t('شوف إيه اللي في الصورة وابحث عنه على النت، وهات أهم المعلومات بالروابط.', 'See what is in the picture, search the web for it and give me the main facts with links.')],
  [t('حسّن الصورة', 'Enhance it'), t('حسّن الصورة ووضّحها وهاتهالي.', 'Make the picture clearer and give it back to me.')],
  [t('الكلام في Word', 'Text to Word'), t('اكتب كل الكلام اللي في الصورة زي ما هو وهاته ملف Word.', 'Write out all the text in the picture as it is and give it to me as a Word file.')],
]
/** The pictures added to a message, and what can be done with them in one press. */
export function Photos({ images, onRemove, onAsk }: { images: string[]; onRemove: (id: string) => void; onAsk: (text: string) => void }) {
  if (!images.length) return null
  return <View style={{ gap: 8, paddingBottom: 8 }}>
    <Row style={{ flexWrap: 'wrap', gap: 8 }}>{images.map((x, n) => <Button key={x} kind="soft" icon="close" title={t(`صورة ${n + 1}`, `Picture ${n + 1}`)} onPress={() => onRemove(x)} />)}</Row>
    <Row style={{ flexWrap: 'wrap', gap: 8 }}>{asks().map(([label, text]) => <Button key={label} kind="soft" title={label} onPress={() => onAsk(text)} />)}</Row>
  </View>
}
