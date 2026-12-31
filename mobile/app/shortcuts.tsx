import { useState } from 'react'
import { Head } from '../components/care'
import { Button, Card, Note, Rise, Screen, T } from '../components/ui'
import { askTile, openAssistant } from '../lib/background'
import { t } from '../lib/i18n'

/** Three ways to reach Wakeel without opening it first. */
export default function Shortcuts() {
  const [note, setNote] = useState('')
  return <Screen back title={t('اختصارات الموبايل', 'Phone shortcuts')}>
    {note ? <Note text={note} /> : null}
    <Rise><Card style={{ gap: 12 }}><Head icon="mic-circle" title={t('زرار في شريط الإشعارات', 'A button in the quick settings')} sub={t('اسحب الشريط من فوق، دوس "كلّم وكيلي"، واتكلم.', 'Pull the bar down, press "كلّم وكيلي", and speak.')} />
      <Button icon="add" title={t('ضيف الزرار', 'Add the button')} onPress={() => setNote(askTile() ? '' : t('اسحب شريط الإشعارات مرتين لتحت، دوس القلم أو "تعديل"، وبعدها اسحب "كلّم وكيلي" لفوق.', 'Pull the bar down twice, press the pencil or Edit, then drag "كلّم وكيلي" up.'))} /></Card></Rise>
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="radio-button-on" title={t('المساعد الأساسي للموبايل', 'The phone’s own assistant')} sub={t('يفتح بضغطة طويلة على زرار الباور أو بسحبة من ركن الشاشة، حسب نوع الموبايل.', 'Opens with a long press on power or a swipe from the corner, depending on the phone.')} />
      <Button icon="settings" title={t('اختار وكيلي', 'Choose Wakeel')} onPress={() => { const yes = openAssistant(); setNote(yes ? t('من الشاشة اللي فتحت: "تطبيق المساعد الرقمي"، واختار وكيلي.', 'On the screen that opened: "Digital assistant app", then choose Wakeel.') : t('من إعدادات الموبايل دوّر على "المساعد الرقمي" واختار وكيلي.', 'In the phone settings search for "Digital assistant" and choose Wakeel.')) }} />
      <T size={13} dim>{t('في سامسونج: الإعدادات، الميزات المتقدمة، الزر الجانبي، واختار المساعد الرقمي. بعض الموبايلات بتحجز الزرار لمساعد جوجل.', 'On Samsung: Settings, Advanced features, Side button, then the digital assistant. Some phones keep the button for Google.')}</T></Card></Rise>
    <Rise i={2}><Card style={{ gap: 8 }}><Head icon="text" title={t('من أي كلام في أي تطبيق', 'From any text in any app')} sub={t('جاهزة من غير إعداد: علّم على الكلام، دوس النقط التلاتة، واختار "اسأل وكيلي".', 'Ready with nothing to set: mark the text, press the three dots, choose "اسأل وكيلي".')} />
      <T size={14} dim>{t('هتختار: لخّص، ترجم، رد، أو اتأكد من النصب. ومفيش حاجة بتتقري غير الكلام اللي علّمت عليه.', 'Then pick: sum up, translate, reply or check for a scam. Only the text you marked is read.')}</T></Card></Rise>
  </Screen>
}
