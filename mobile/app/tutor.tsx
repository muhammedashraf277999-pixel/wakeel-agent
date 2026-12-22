import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Button, Card, Chips, Field, Icon, Note, Row, Screen, T, useColors } from '../components/ui'
import { api, uuidv7 } from '../lib/api'
import { t } from '../lib/i18n'

const languages = () => [{ v: 'en-US', label: t('إنجليزي', 'English'), name: 'الإنجليزية' }, { v: 'fr-FR', label: t('فرنساوي', 'French'), name: 'الفرنسية' }, { v: 'de-DE', label: t('ألماني', 'German'), name: 'الألمانية' }, { v: 'es-ES', label: t('إسباني', 'Spanish'), name: 'الإسبانية' }, { v: 'it-IT', label: t('إيطالي', 'Italian'), name: 'الإيطالية' }, { v: 'tr-TR', label: t('تركي', 'Turkish'), name: 'التركية' }]
const levels = { new: 'مبتدئ: جمل من 3 لـ 6 كلمات وكلمات شائعة جداً', mid: 'متوسط: جمل عادية وأزمنة مختلفة', high: 'متقدم: كلام طبيعي سريع وتعبيرات وتفاصيل' }
/** A conversation partner who corrects. It is a chat with standing instructions, so it is saved and continued like any other. */
export default function Tutor() {
  const c = useColors(), client = useQueryClient(), all = languages(), [lang, setLang] = useState('en-US'), [level, setLevel] = useState<keyof typeof levels>('new'), [scene, setScene] = useState(''), [own, setOwn] = useState(''), [voice, setVoice] = useState(1), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const scenes = [t('التعارف', 'Meeting someone'), t('مطعم', 'Restaurant'), t('مقابلة شغل', 'Job interview'), t('مطار وفندق', 'Airport and hotel'), t('عند الدكتور', 'At the doctor'), t('اجتماع شغل', 'Work meeting'), t('كلام حر', 'Free talk')]
  const start = async () => {
    const l = all.find(x => x.v === lang)!, what = own.trim() || scene || scenes[0], chat = uuidv7(); setBusy(true); setError('')
    try {
      await api('POST', `/chats/${chat}`, { id: uuidv7(), title: t(`محادثة ${l.label}: ${what}`, `${l.label} practice: ${what}`).slice(0, 200), text: t(`يلا نتكلم ${l.label}. الموقف: ${what}. ابدأ إنت.`, `Let us speak ${l.label}. The situation: ${what}. You start.`),
        brief: `أنت مدرس محادثة ${l.name} وشريك في موقف: ${what}. مستوى صاحبك: ${levels[level]}.
القواعد: مثّل دورك في الموقف وخليه هو يتكلم أكتر منك. كل رد من جزئين، كل جزء في سطور لوحده لأن الرد بيتقري بصوت: الأول تصحيح آخر كلامه بالعربي في سطر أو اتنين لو فيه غلط (قال إيه، والصح إيه، وليه)، ولو كلامه صح امدحه في كلمتين. التاني سطرك إنت في الموقف باللغة ${l.name} بس، من جملة لجملتين، وآخره سؤال واحد.
ما تخلطش عربي ولغة تانية في نفس السطر، والكلمة الأجنبية جوه الشرح اكتبها في سطر لوحدها. كلامه جاي من التعرف على الصوت، فتجاهل الترقيم والحروف الكبيرة. لو اتكلم عربي قول له الجملة دي بتتقال إزاي واطلب منه يقولها. كل 8 ردود لخص له أكتر غلطة بتتكرر.
لو قال خلاص أو قيّمني: اديه تقييم من 10، وأهم 3 أخطاء بتصحيحها، واعمل له كروت بالكلمات الجديدة بـ make_cards.` })
      client.invalidateQueries(); router.replace({ pathname: '/chat/[id]', params: { id: chat, voice: lang, ...(voice ? { call: '1' } : {}) } })
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <Screen back title={t('مدرس لغات', 'Language tutor')} footer={<Button icon={voice ? 'call' : 'chatbubble'} busy={busy} title={t('ابدأ المحادثة', 'Start talking')} onPress={start} />}>
    {error ? <Note bad text={error} /> : null}
    <Card><Row><Icon name="language" color={c.accent} /><T style={{ flex: 1 }}>{t('نتكلم في موقف حقيقي، وأصحح لك كل جملة، وفي الآخر قول "قيّمني" تاخد درجتك وكروت بالكلمات الجديدة.', 'We talk through a real situation and I correct each sentence. Say "rate me" at the end for a mark and cards with the new words.')}</T></Row></Card>
    <T w={500} size={14}>{t('اللغة', 'Language')}</T><Chips value={lang} onChange={setLang} items={all} />
    <T w={500} size={14}>{t('مستواك', 'Your level')}</T><Chips value={level} onChange={setLevel} items={[{ v: 'new', label: t('مبتدئ', 'Beginner') }, { v: 'mid', label: t('متوسط', 'Middle') }, { v: 'high', label: t('متقدم', 'Advanced') }]} />
    <T w={500} size={14}>{t('الموقف', 'Situation')}</T><Chips value={own.trim() ? '' : scene || scenes[0]} onChange={v => { setScene(v); setOwn('') }} items={scenes.map(s => ({ v: s, label: s }))} />
    <Field label={t('أو اكتب موقف تاني', 'Or write another one')} value={own} onChangeText={setOwn} maxLength={200} />
    <T w={500} size={14}>{t('إزاي؟', 'How?')}</T><Chips value={voice} onChange={setVoice} items={[{ v: 1, label: t('بالصوت', 'By voice') }, { v: 0, label: t('كتابة', 'By writing') }]} />
  </Screen>
}
