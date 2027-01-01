import { useEffect, useRef, useState } from 'react'
import { Linking, Switch, View } from 'react-native'
import { router } from 'expo-router'
import { digits, Fill, Head, useAct } from '../components/care'
import { OnTime } from '../components/ontime'
import { TimeField } from '../components/time'
import { CLIPS, PHOTOS } from '../lib/photos'
import { Pic } from '../components/pic'
import { ReadIt } from '../components/readit'
import { Act, Acts, Button, Card, Chips, Field, Icon, More, Note, Press, Rise, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { BOOKS, LIFTS, SLOTS as PLACES } from '../engine/lifts'
import { AIMS, GEAR, TRAIN } from '../engine/train'
import { BUSY, CASES, GOALS, LEAVE, SOURCES, type Meal, type Need, type Profile, type Step, type Workout } from '../engine/fit'
import { LIMITS } from '../engine/moves'
import type { Sum } from '../engine/foods'
import { api, useApi } from '../lib/api'
import { askAlerts } from '../lib/background'
import { t } from '../lib/i18n'

type Alarms = { meals: string | null; move: string | null; water: boolean; weigh: boolean }
type Day = { meals: Meal[]; total: Sum }
type Work = Workout
type SetDone = { id: string; kg: number; reps: number }
type Plan = { week: { name: string; now: boolean; list: { id: string; name: string; sets: number; lo: number; hi: number; secs: number | null }[] }[]; sets: { name: string; sets: number }[]; best: { name: string; from: number; now: number; times: number }[] }
type Data = { me: null } | { me: Profile; stop: string; need: Need | null; menu: Day | null; tomorrow: Day | null; ate: string[]; move: Work | null; plan: Plan | null; moved: boolean; week: { day: string; done: boolean }[]; alarms: Alarms }
const slot = (at: Meal['at']) => ({ b: t('الفطار', 'Breakfast'), l: t('الغدا', 'Lunch'), d: t('العشا', 'Dinner'), s: t('سناك', 'Snack') })[at]
const amount = (s: Step) => `${s.secs ? t(`${s.secs} ثانية`, `${s.secs} sec`) : t(`${s.reps} مرة`, `${s.reps} times`)}${s.sides ? t(' لكل ناحية', ' each side') : ''}`

/** Food and quiet exercise for the person's own body, counted from published tables. */
export default function Fit() {
  const q = useApi<Data>('/fit', 30_000), a = useAct(), d = q.data, [tab, setTab] = useState<'food' | 'move' | 'books' | 'set'>('food'), [edit, setEdit] = useState(false), [play, setPlay] = useState(false), form = !!d && (!d.me || edit)
  if (play && d?.me && d.move) return <Player work={d.move} onEnd={(minutes, sets) => { setPlay(false); if (minutes || sets.length) void a.act('moved', () => api('POST', '/fit/moved', { minutes: Math.min(180, minutes || 1), sets })) }} />
  return <Screen back title={t('خطة صحتك', 'Your health plan')} onRefresh={() => q.refetch()}>
    {a.error || q.error ? <Note bad text={a.error || q.error!.message} /> : a.ok ? <Note good text={a.ok} /> : null}
    {!d ? q.error ? null : <Skeleton rows={3} /> : form ? <About me={d.me} a={a} onDone={() => setEdit(false)} /> : d.me ? <>
      <Rise><Chips value={tab} onChange={setTab} items={[{ v: 'food', label: t('الأكل', 'Food') }, { v: 'move', label: t('التمرين', 'Exercise') }, { v: 'books', label: t('الكتب', 'Books') }, { v: 'set', label: t('التنبيهات وبياناتي', 'Reminders and me') }]} /></Rise>
      {tab === 'food' ? d.stop ? <Note bad text={d.stop} /> : <Food d={d} a={a} /> : tab === 'move' ? d.move ? <Exercise d={d} a={a} work={d.move} onPlay={() => setPlay(true)} /> : <Note bad text={t('حالتك محتاجة كلمة الدكتور قبل أي تمرين. المشي الهادي غالباً مناسب، بس اسأله الأول.', 'Your case needs a doctor’s word before exercise.')} /> : tab === 'books' ? <Books /> : <Set d={d} a={a} onEdit={() => setEdit(true)} />}
    </> : null}
  </Screen>
}

type A = ReturnType<typeof useAct>
function Many<K extends string>({ label, of, value, onChange }: { label: string; of: Record<K, string>; value: K[]; onChange: (v: K[]) => void }) {
  const c = useColors()
  return <View style={{ gap: 8 }}><T w={500} size={14}>{label}</T><Row style={{ flexWrap: 'wrap', gap: 8 }}>{(Object.keys(of) as K[]).map(k => { const on = value.includes(k); return <Press key={k} accessibilityRole="checkbox" accessibilityLabel={of[k]} accessibilityState={{ checked: on }} onPress={() => onChange(on ? value.filter(x => x !== k) : [...value, k])} style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.soft : c.card, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? c.accent : c.dim} /><T size={14} w={on ? 700 : 400}>{of[k]}</T></Press> })}</Row></View>
}
function About({ me, a, onDone }: { me: Profile | null; a: A; onDone: () => void }) {
  const [f, setF] = useState({ sex: me?.sex ?? 'm', age: me ? String(me.age) : '', height: me ? String(me.height) : '', kg: me ? String(me.kg) : '', want: me?.want ? String(me.want) : '', goal: me?.goal ?? 'lose', busy: me?.busy ?? 'low', cases: me?.cases ?? [], leave: me?.leave ?? [], limits: me?.limits ?? [], level: me?.level ?? 1, train: me?.train ?? 'gym', aim: me?.aim ?? 'muscle', days: me?.days ?? 3, gear: me?.gear ?? [] } as Omit<Profile, 'age' | 'height' | 'kg' | 'want'> & { age: string; height: string; kg: string; want: string })
  const set = (v: Partial<typeof f>) => setF(o => ({ ...o, ...v })), no = (s: string) => Number(digits(s)), ok = (s: string, from: number, to: number) => no(s) >= from && no(s) <= to
  const list = <K extends string>(o: Record<K, string>) => (Object.keys(o) as K[]).map(v => ({ v, label: o[v] })), num = (label: string, k: 'age' | 'height' | 'kg' | 'want', ph: string) => <View style={{ flex: 1 }}><Field ltr label={label} placeholder={ph} keyboardType="decimal-pad" value={f[k]} onChangeText={v => set({ [k]: v })} maxLength={5} /></View>
  return <Rise><Card style={{ gap: 14 }}><Head icon="body" title={t('عرفني عليك الأول', 'About you first')} sub={t('الخطة بتتحسب على جسمك أنت. البيانات بتفضل على جهازك.', 'The plan is counted for your body. It stays on your device.')} />
    <Chips value={f.sex} onChange={sex => set({ sex })} items={[{ v: 'm', label: t('راجل', 'Man') }, { v: 'f', label: t('ست', 'Woman') }]} />
    <Row style={{ alignItems: 'flex-start' }}>{num(t('السن', 'Age'), 'age', '35')}{num(t('الطول (سم)', 'Height, cm'), 'height', '172')}{num(t('الوزن (كجم)', 'Weight, kg'), 'kg', '88')}</Row>
    <T w={500} size={14}>{t('هدفك إيه؟', 'Your goal')}</T><Chips value={f.goal} onChange={goal => set({ goal })} items={list(GOALS)} />
    {f.goal === 'lose' ? num(t('عايز توصل لكام كيلو؟ (اختياري)', 'Goal weight, kg (optional)'), 'want', '78') : null}
    <T w={500} size={14}>{t('يومك عامل إزاي؟', 'Your day')}</T><Chips value={f.busy} onChange={busy => set({ busy })} items={list(BUSY)} />
    <Many label={t('عندك حاجة من دول؟ مهم علشان سلامتك', 'Any of these? It matters for your safety')} of={CASES} value={f.cases} onChange={cases => set({ cases })} />
    <Many label={t('حاجة مابتاكلهاش أو عندك حساسية منها', 'Foods you leave out')} of={LEAVE} value={f.leave} onChange={leave => set({ leave })} />
    <Many label={t('وجع يمنعك من تمارين معينة', 'Pain that limits exercise')} of={LIMITS} value={f.limits} onChange={limits => set({ limits })} />
    <T w={500} size={14}>{t('مستواك في التمرين', 'Exercise level')}</T><Chips value={f.level} onChange={level => set({ level, days: Math.min(f.days, level + 3) })} items={[{ v: 1, label: t('لسه ببدأ', 'Beginner') }, { v: 2, label: t('متوسط', 'Medium') }, { v: 3, label: t('قوي', 'Strong') }]} />
    <T w={500} size={14}>{t('هتتمرن فين؟', 'Where you train')}</T><Chips value={f.train} onChange={train => set({ train })} items={list(TRAIN)} />
    {f.train === 'quiet' ? null : <>{f.train === 'home' ? <Many label={t('عندك إيه في البيت؟ سيبها فاضية لو مفيش', 'What you have at home, if anything')} of={GEAR} value={f.gear} onChange={gear => set({ gear })} /> : null}
      <T w={500} size={14}>{t('عايز توصل لإيه من التمرين؟', 'What you train for')}</T><Chips value={f.aim} onChange={aim => set({ aim })} items={list(AIMS)} />
      <T w={500} size={14}>{t('كام يوم في الأسبوع؟', 'Days a week')}</T><Chips value={f.days} onChange={days => set({ days })} items={[2, 3, 4, 5, 6].filter(n => n <= f.level + 3).map(v => ({ v, label: String(v) }))} /></>}
    <Button icon="checkmark" title={t('اعمل خطتي', 'Make my plan')} busy={a.busy === 'me'} disabled={!!a.busy} need={[!ok(f.age, 10, 100) && t('السن', 'age'), !ok(f.height, 120, 220) && t('الطول بالسنتيمتر', 'height in cm'), !ok(f.kg, 30, 300) && t('الوزن بالكيلو', 'weight in kg')]}
      onPress={() => a.act('me', async () => { const r = await api<{ text: string }>('POST', '/fit', { ...f, age: Math.round(no(f.age)), height: no(f.height), kg: no(f.kg), want: f.goal === 'lose' && f.want.trim() ? no(f.want) : null }); onDone(); return r })} />
    {me ? <Button kind="soft" title={t('رجوع', 'Back')} onPress={onDone} /> : null}
    <T size={13} dim>{t('الخطة للبالغين الأصحاء ومش بديل عن الدكتور. لو عندك مرض مزمن أو بتاخد دوا بانتظام، وريها لدكتورك الأول.', 'For healthy adults, and not in place of a doctor. With an illness or a regular medicine, show it to your doctor first.')}</T></Card></Rise>
}
type Full = Extract<Data, { me: Profile }>
const Stat = ({ a, b }: { a: string; b: string }) => <View style={{ flex: 1 }}><T size={12} dim>{a}</T><T w={700}>{b}</T></View>
function Food({ d, a }: { d: Full; a: A }) {
  const [when, setWhen] = useState<'menu' | 'tomorrow' | 'buy'>('menu'), n = d.need!, day = when === 'tomorrow' ? d.tomorrow! : d.menu!, eaten = d.menu!.meals.filter(m => d.ate.includes(m.key)).reduce((s, m) => s + m.kcal, 0)
  return <>
    <Rise><Card style={{ gap: 12 }}><Head icon="nutrition" title={t(`${n.kcal} سعر في اليوم`, `${n.kcal} kcal a day`)} sub={d.me.goal === 'lose' ? t(`جسمك بيحرق حوالي ${n.burn}`, `Your body uses about ${n.burn}`) : t('حسب جسمك وهدفك', 'By your body and goal')} />
      <Fill part={eaten / n.kcal} label={t(`أكلت ${eaten} من ${n.kcal} سعر`, `${eaten} of ${n.kcal} kcal eaten`)} /><T size={13} dim>{t(`علّمت على ${eaten} سعر من ${n.kcal}`, `${eaten} of ${n.kcal} kcal ticked`)}</T>
      <Row><Stat a={t('مؤشر الكتلة', 'BMI')} b={String(n.bmi)} /><Stat a={t('الوزن الصحي لطولك', 'Healthy weight')} b={`\u2066${n.healthy[0]}-${n.healthy[1]}\u2069`} />{n.weeks ? <Stat a={t('توصل لهدفك في', 'Goal in about')} b={t(`\u2066${n.weeks[0]}-${n.weeks[1]}\u2069 أسبوع`, `${n.weeks[0]}-${n.weeks[1]} weeks`)} /> : null}</Row>
      {n.note ? <T size={13} dim>{n.note}</T> : null}</Card></Rise>
    <Chips value={when} onChange={setWhen} items={[{ v: 'menu', label: t('النهارده', 'Today') }, { v: 'tomorrow', label: t('بكرة', 'Tomorrow') }, { v: 'buy', label: t('مشتريات الأسبوع', 'Week’s shopping') }]} />
    {when === 'buy' ? <Buy /> : <>
      {day.meals.map((m, i) => <Rise key={m.key} i={i + 1}><Card style={{ gap: 10 }}><Pic id={m.id} name={m.name} /><Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><T size={12} dim>{slot(m.at)}</T><T w={700} size={17}>{m.name}</T><T size={13} dim>{t(`${m.kcal} سعر · بروتين ${m.protein} جم · ملح ${m.salt} جم`, `${m.kcal} kcal · protein ${m.protein} g · salt ${m.salt} g`)}</T></View>
        {when === 'menu' ? <Press accessibilityRole="checkbox" accessibilityLabel={t(`أكلت ${m.name}`, `Ate ${m.name}`)} accessibilityState={{ checked: d.ate.includes(m.key) }} disabled={!!a.busy || d.ate.includes(m.key)} hitSlop={8} onPress={() => a.act(m.key, () => api('POST', '/fit/ate', { key: m.key }))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Tick on={d.ate.includes(m.key)} /></Press> : null}</Row>
        <View style={{ gap: 2 }}>{m.items.filter(x => x.g >= 5).map(x => <Row key={x.name}><T size={14} style={{ flex: 1 }}>{x.name}</T><T size={14} dim>{t(`${x.about ? `${x.about} · ` : ''}${x.g} جم`, `${x.g} g`)}</T></Row>)}</View>
        <T size={14} dim>{m.how}</T>
        {d.ate.includes(m.key) ? null : <Acts><Act icon="swap-horizontal" title={t('بدّلها', 'Change it')} busy={a.busy === `s${m.key}`} disabled={!!a.busy} onPress={() => a.act(`s${m.key}`, () => api('POST', '/fit/swap', { key: m.key }))} /></Acts>}</Card></Rise>)}
      <T size={13} dim>{t(`المجموع ${day.total.kcal} سعر، بروتين ${day.total.protein} جم (${n.aim > n.protein ? `هدفك مع التمرين ${n.aim}` : `أقل كمية ليك ${n.protein}`})، ألياف ${day.total.fiber} جم، ملح ${day.total.salt} جم${day.total.salt > 5 ? '. الملح أعلى من 5 جم، قلله في الطبخ' : ''}. الأوزان للأكل بعد الطبخ.`, `Total ${day.total.kcal} kcal, protein ${day.total.protein} g (your least is ${n.protein}), fibre ${day.total.fiber} g, salt ${day.total.salt} g. Weights are for cooked food.`)}</T></>}
  </>
}
const Tick = ({ on }: { on: boolean }) => { const c = useColors(); return <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={30} color={on ? c.accent : c.dim} /> }
function Buy() {
  const q = useApi<{ name: string; g: number }[]>('/fit/shopping', 60_000)
  return q.error ? <Note bad text={q.error.message} /> : !q.data ? <Skeleton rows={3} /> : <Rise><Card style={{ gap: 6 }}><T w={700}>{t('مشتريات 7 أيام', 'Seven days of food')}</T><T size={13} dim>{t('أوزان الأكل بعد الطبخ. الرز والبقول الناشفة حوالي التلت.', 'Cooked weights. Dry rice and beans are about a third.')}</T>
    {q.data.filter(x => x.g >= 20).map(x => <Row key={x.name} style={{ minHeight: 32 }}><T style={{ flex: 1 }}>{x.name}</T><T w={500}>{x.g >= 1000 ? t(`${Math.round(x.g / 100) / 10} كيلو`, `${Math.round(x.g / 100) / 10} kg`) : t(`${x.g} جم`, `${x.g} g`)}</T></Row>)}</Card></Rise>
}
const range = (x: { lo: number; hi: number }) => `\u2066${x.lo}-${x.hi}\u2069`
function Exercise({ d, a, work, onPlay }: { d: Full; a: A; work: Work; onPlay: () => void }) {
  const c = useColors(), main = work.steps.filter(s => s.round === 1), rest = work.kind === 'rest', p = d.plan
  return <>
    <Rise><Card style={{ gap: 12 }}><Head icon="barbell" title={work.name ? (rest && !d.moved ? t(`راحة، والجاي: ${work.name}`, `Rest. Next: ${work.name}`) : work.name) : rest ? t('النهارده راحة', 'A rest day') : work.kind === 'strong' ? t('تمرين قوة', 'Strength') : t('حركة خفيفة', 'Easy movement')} sub={t(`حوالي ${work.minutes} دقيقة${work.name ? (work.light ? '، أسبوع خفيف' : '') : '، من غير تنطيط ولا صوت'}${work.kcal ? `، ${work.kcal} سعر تقريباً` : ''}`, `About ${work.minutes} minutes${work.name ? '' : ', no jumping'}${work.kcal ? `, roughly ${work.kcal} kcal` : ''}`)} />
      <Row style={{ justifyContent: 'space-between' }}>{d.week.map(x => <View key={x.day} accessible accessibilityLabel={`${x.day} ${x.done ? t('اتمرنت', 'done') : t('من غير تمرين', 'none')}`} style={{ alignItems: 'center', gap: 4 }}><View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: x.done ? c.accent : c.soft }}>{x.done ? <Icon name="checkmark" size={16} color={c.card} /> : null}</View><T size={11} dim>{new Date(`${x.day}T12:00:00`).toLocaleDateString(t('ar-EG', 'en-US'), { weekday: 'narrow' })}</T></View>)}</Row>
      {d.moved ? <Note good text={t('تمرين النهارده اتسجل 👏', 'Today’s exercise is logged')} /> : <Button icon="play" kind={rest && work.name ? 'soft' : undefined} title={rest && work.name ? t('اتمرن النهارده برضه', 'Train today anyway') : t('ابدأ التمرين', 'Start')} onPress={onPlay} />}
      {work.name ? <T size={13} dim>{t('سيب عدتين احتياطي في كل مجموعة. وقبل أول تمرين تقيل اعمل مجموعتين خفاف بنص الوزن.', 'Keep two repeats in reserve in every set, and do two light sets before the first heavy exercise.')}</T> : null}</Card></Rise>
    {p ? <Rise><Card style={{ gap: 4 }}>
      <More title={t(`جدول الأسبوع، ${p.week.length} أيام`, `The week, ${p.week.length} days`)}>{p.week.map((w, i) => <View key={i} style={{ gap: 2, paddingVertical: 6 }}><T w={700} style={w.now ? { color: c.accent } : undefined}>{`${i + 1}. ${w.name}${w.now ? t(' (الجاي)', ' (next)') : ''}`}</T>{w.list.map(x => <Row key={x.id}><T size={14} style={{ flex: 1 }}>{x.name}</T><T size={14} dim>{`${x.sets} × ${x.secs ? t(`${x.secs} ث`, `${x.secs} s`) : range(x)}`}</T></Row>)}</View>)}
        <T size={13} dim>{t(`مجموعات كل عضلة في الأسبوع: ${p.sets.map(x => `${x.name} ${x.sets}`).join('، ')}`, `Sets a week: ${p.sets.map(x => `${x.name} ${x.sets}`).join(', ')}`)}</T></More>
      {p.best.length ? <More title={t('تقدمك في الأوزان', 'Your progress')}>{p.best.map(x => <Row key={x.name} style={{ minHeight: 32 }}><T size={14} style={{ flex: 1 }}>{x.name}</T><T size={14} w={500}>{t(`من ${x.from} لـ ${x.now} كيلو`, `${x.from} to ${x.now} kg`)}</T></Row>)}</More> : null}</Card></Rise> : null}
    {main.map((s, i) => <Rise key={s.id} i={i + 1}><Card style={{ gap: 8 }}><Pic id={s.id} name={s.name} /><Row><View style={{ flex: 1 }}>{s.lift ? <T size={12} dim>{s.lift.place}</T> : null}<T w={700}>{t(s.name, s.en)}</T><T size={13} dim>{s.rounds > 1 && work.name ? `${t(`${s.rounds} مجموعات`, `${s.rounds} sets`)} × ${s.lift ? `${range(s.lift)}${s.sides ? t(' لكل ناحية', ' each side') : ''}` : amount(s)}${t(`، راحة ${s.rest} ثانية`, `, rest ${s.rest} s`)}` : `${amount(s)}${s.rounds > 1 ? t(` × ${s.rounds} لفات`, ` × ${s.rounds} rounds`) : ''}`}</T></View></Row>
      {s.lift ? <View style={{ borderRadius: 12, padding: 10, gap: 2, backgroundColor: c.soft }}>{s.lift.kg ? <T w={700} style={{ color: c.accent }}>{t(`وزن النهارده: ${s.lift.kg} كيلو`, `Today: ${s.lift.kg} kg`)}</T> : null}<T size={13}>{s.lift.tip}</T>{s.lift.last ? <T size={12} dim>{t(`آخر مرة: ${s.lift.last}`, `Last time: ${s.lift.last}`)}</T> : null}</View> : null}
      {s.steps.map((x, k) => <T key={k} size={14}>{`${k + 1}. ${x}`}</T>)}<T size={13} dim>{t(`انتبه: ${s.watch}`, s.watch)}</T>
      {s.lift && !d.moved ? <Acts><Act icon="swap-horizontal" title={t('بدّله', 'Change it')} busy={a.busy === s.lift.key} disabled={!!a.busy} onPress={() => a.act(s.lift!.key, () => api('POST', '/fit/lift', { key: s.lift!.key }))} /></Acts> : null}</Card></Rise>)}
    {p ? <Library /> : null}
    <Note bad text={t('وقف فوراً لو حسيت بألم في الصدر أو دوخة أو ضيق نفس شديد، واتصل بالإسعاف 123.', 'Stop at once with chest pain, dizziness or hard breathing, and call 123.')} />
  </>
}
type Place = keyof typeof PLACES
/** Every exercise with weights, by what it trains. */
function Library() {
  const [at, setAt] = useState<Place>('press')
  return <Card style={{ gap: 4 }}><More title={t(`كل تمارين الأوزان والأجهزة (${LIFTS.length})`, `All ${LIFTS.length} exercises with weights`)}><Chips value={at} onChange={setAt} items={(Object.keys(PLACES) as Place[]).map(v => ({ v, label: PLACES[v] }))} />
    {LIFTS.filter(l => l.slot === at).map(l => <View key={l.id} style={{ gap: 4, paddingVertical: 8 }}><Pic id={l.id} name={l.name} /><T w={700}>{t(l.name, l.en)}</T>{l.steps.map((x, k) => <T key={k} size={14}>{`${k + 1}. ${x}`}</T>)}<T size={13} dim>{t(`انتبه: ${l.watch}`, l.watch)}</T></View>)}</More></Card>
}
/** What the plan takes from each book, in the app's own words. */
function Books() {
  const c = useColors(), [about, setAbout] = useState<'move' | 'food'>('move')
  return <><Chips value={about} onChange={setAbout} items={[{ v: 'move', label: t('التمرين', 'Training') }, { v: 'food', label: t('التغذية', 'Nutrition') }]} />
    <T size={13} dim>{t('كل كتاب ليه ملخص مفصل بكلامنا، بيتقرا من غير نت. وجنبه لينك للكتاب نفسه: كامل لو مجاني، أو الجزء اللي صاحبه ناشره، أو مكان شراه.', 'Each book has a detailed summary in our own words, which opens with no internet, and a link to the book itself: all of it when free, the part its owner put out, or where to buy it.')}</T>
    {BOOKS.filter(b => b.about === about).map((b, i) => <Rise key={b.name} i={i}><Card style={{ gap: 6 }}><T w={700}>{b.name}</T><T size={12} dim>{b.by}</T>{b.says.map(s => <T key={s} size={14}>{`• ${s}`}</T>)}<T size={14} style={{ color: c.accent }}>{t(`في خطتك: ${b.used}`, b.used)}</T>
      <Acts><Act icon="book" title={t('اقرا الملخص المفصل', 'Read the full summary')} onPress={() => router.push(`/book/${BOOKS.indexOf(b)}`)} /><ReadIt book={b} /></Acts><T size={12} dim>{b.read[2]}</T></Card></Rise>)}</>
}
/** One exercise at a time with its own clock. The clock follows the real time, so a pause of the screen does not stretch it. */
function Player({ work, onEnd }: { work: Work; onEnd: (minutes: number, sets: SetDone[]) => void }) {
  const sets = useRef<SetDone[]>([]), kept = useRef<Record<string, string>>({}), [kg, setKg] = useState(''), [reps, setReps] = useState('')
  const c = useColors(), [i, setI] = useState(0), [rest, setRest] = useState(false), [half, setHalf] = useState(0), [run, setRun] = useState(true), [left, setLeft] = useState(0), end = useRef(0), began = useRef(Date.now()), s = work.steps[i], timed = rest ? s.rest : s.secs ?? 0
  const next = () => { if (!rest && s.sides && half === 0) return setHalf(1); if (!rest && s.rest && i < work.steps.length - 1) { setRest(true); return } setRest(false); setHalf(0); if (i < work.steps.length - 1) setI(i + 1); else onEnd(Math.max(1, Math.round((Date.now() - began.current) / 60_000)), sets.current) }
  const no = (v: string) => Number(digits(v)) || 0
  // A set is written down as it ends, on its second side when it has two.
  const set = () => { if (!rest && s.lift && !(s.sides && half === 0)) { sets.current.push({ id: s.id, kg: Math.min(1000, no(kg)), reps: Math.min(200, Math.round(no(reps))) }); kept.current[s.id] = kg } next() }
  useEffect(() => { if (rest || half || !s.lift) return; setKg(kept.current[s.id] ?? (s.lift.kg ? String(s.lift.kg) : '')); setReps(String(s.lift.hi)) }, [i, rest, half])
  const go = useRef(next); go.current = next
  useEffect(() => { setLeft(timed); setRun(true); end.current = Date.now() + timed * 1000 }, [i, rest, half, timed])
  useEffect(() => { if (!timed || !run) return; const h = setInterval(() => { const n = Math.ceil((end.current - Date.now()) / 1000); if (n <= 0) { clearInterval(h); go.current() } else setLeft(n) }, 250); return () => clearInterval(h) }, [i, rest, half, timed, run])
  const up = work.steps[i + 1]
  return <Screen title={t('التمرين', 'Exercise')} footer={<Row><Button style={{ flex: 1 }} icon={rest || s.secs ? 'play-skip-forward' : 'checkmark'} title={rest ? t('كفاية راحة', 'Skip rest') : s.secs ? t('اللي بعده', 'Next') : s.sides && half === 0 ? t('خلصت الناحية دي', 'This side is done') : t('خلصته', 'Done')} onPress={set} />{timed ? <Button kind="soft" icon={run ? 'pause' : 'play'} title={run ? t('وقف', 'Pause') : t('كمّل', 'Go on')} onPress={() => { if (!run) end.current = Date.now() + left * 1000; setRun(!run) }} /> : null}</Row>}>
    <Fill part={i / work.steps.length} label={t(`${i + 1} من ${work.steps.length}`, `${i + 1} of ${work.steps.length}`)} />
    <Card style={{ gap: 14, alignItems: 'center' }}><Pic id={rest ? up?.id : s.id} name={rest ? up?.name ?? '' : s.name} tall={230} play key={rest ? up?.id : s.id} /><T size={13} dim>{rest ? t('راحة', 'Rest') : `${t(`${i + 1} من ${work.steps.length}`, `${i + 1} of ${work.steps.length}`)}${s.rounds > 1 ? t(` · ${work.name ? 'مجموعة' : 'لفة'} ${s.round} من ${s.rounds}`, ` · round ${s.round} of ${s.rounds}`) : ''}`}</T>
      <T w={700} size={26} style={{ textAlign: 'center' }}>{rest ? t(`اللي جاي: ${up?.name ?? ''}`, `Next: ${up?.en ?? ''}`) : t(s.name, s.en)}</T>
      <T w={700} size={64} style={{ color: c.accent }}>{timed ? String(left) : s.lift ? `× ${range(s.lift)}` : `× ${s.reps}`}</T>{s.sides && !rest ? <T w={500}>{half === 0 ? t('الناحية اليمين', 'Right side') : t('الناحية الشمال', 'Left side')}</T> : null}
      {s.lift && !rest ? <Row style={{ alignSelf: 'stretch', alignItems: 'flex-start' }}>{s.lift.step ? <View style={{ flex: 1 }}><Field ltr label={t('الوزن (كيلو)', 'Weight, kg')} placeholder="20" keyboardType="decimal-pad" value={kg} onChangeText={setKg} maxLength={6} /></View> : null}<View style={{ flex: 1 }}><Field ltr label={t('عملت كام عدة؟', 'Repeats done')} keyboardType="number-pad" value={reps} onChangeText={setReps} maxLength={3} /></View></Row> : null}</Card>
    <Card style={{ gap: 8 }}>{(rest ? up?.steps ?? [] : s.steps).map((x, k) => <T key={k}>{`${k + 1}. ${x}`}</T>)}{rest ? null : <T size={14} dim>{t(`انتبه: ${s.watch}`, s.watch)}</T>}</Card>
    <Button kind="soft" icon="close" title={t('إنهاء التمرين', 'End')} onPress={() => { const m = (Date.now() - began.current) / 60_000; onEnd(m >= 3 ? Math.round(m) : 0, sets.current) }} />
  </Screen>
}
/** Kept once the hour is whole, so typing it on a computer works too. */
function At({ value, onChange }: { value: string; onChange: (v: string) => void }) { const [v, setV] = useState(value); return <TimeField label={t('الساعة', 'At')} value={v} onChange={x => { setV(x); if (/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) onChange(x) }} /> }
function Set({ d, a, onEdit }: { d: Full; a: A; onEdit: () => void }) {
  const c = useColors(), al = d.alarms, put = (v: Partial<Alarms>) => a.act('alarm', async () => { const r = await api<{ text: string }>('POST', '/fit/alarms', { ...al, ...v }); if (Object.values(v).some(Boolean)) void askAlerts(); return r })
  const line = (label: string, on: boolean, flip: (v: boolean) => void) => <Row style={{ minHeight: 48 }}><T style={{ flex: 1 }}>{label}</T><Switch accessibilityLabel={label} value={on} disabled={!!a.busy} onValueChange={flip} trackColor={{ true: c.accent }} /></Row>
  return <>
    <OnTime />
    <Rise><Card style={{ gap: 8 }}><Head icon="notifications" title={t('التنبيهات', 'Reminders')} sub={t('على الموبايل، وعلى تيليجرام لو مربوط.', 'On this device, and Telegram when linked.')} />
      {line(t('أكل اليوم', 'The day’s food'), !!al.meals, v => put({ meals: v ? '08:00' : null }))}{al.meals ? <At value={al.meals} onChange={meals => put({ meals })} /> : null}
      {d.move ? line(t('وقت التمرين', 'Exercise time'), !!al.move, v => put({ move: v ? '19:00' : null })) : null}{al.move ? <At value={al.move} onChange={move => put({ move })} /> : null}
      {line(t('المية كل ساعتين من 10 لـ 8', 'Water every two hours, 10 to 8'), al.water, water => put({ water }))}{line(t('الوزن كل جمعة 9 الصبح', 'Weight, Fridays at 9'), al.weigh, weigh => put({ weigh }))}</Card></Rise>
    <Rise i={1}><Card style={{ gap: 12 }}><Head icon="body" title={t(`${d.me.kg} كجم، ${d.me.height} سم`, `${d.me.kg} kg, ${d.me.height} cm`)} sub={t('عدّل وزنك كل أسبوعين علشان الخطة تتحسب من جديد.', 'Change your weight every two weeks, and the plan is counted again.')} /><Button kind="soft" icon="create" title={t('عدّل بياناتي', 'Change my details')} onPress={onEdit} /></Card></Rise>
    <Rise i={2}><Card style={{ gap: 4 }}>{Object.keys(PHOTOS).length ? <More title={t('أصحاب الصور', 'Photo credits')}><T size={13} dim>{t('الصور والمقاطع اتصغّرت، وبعضها اتقص.', 'Pictures and clips were made smaller, and some were cropped.')}</T>{[...new Map([...Object.values(PHOTOS), ...Object.values(CLIPS)].map(p => [p.page, p])).values()].map(p => <Press key={p.page} accessibilityRole="link" accessibilityLabel={p.by} onPress={() => void Linking.openURL(p.page)} style={{ minHeight: 44, justifyContent: 'center' }}><T size={13} style={{ color: c.accent }}>{`${p.by} · ${p.licence} · ${p.page.split('/')[2]}`}</T></Press>)}</More> : null}<More title={t('الأرقام دي منين؟', 'Where the numbers come from')}>{SOURCES.map(s => <Press key={s.name} accessibilityRole="link" accessibilityLabel={s.name} onPress={() => void Linking.openURL(s.url)} style={{ minHeight: 48, justifyContent: 'center' }}><T w={500} style={{ color: c.accent }}>{s.name}</T><T size={13} dim>{s.what}</T></Press>)}</More></Card></Rise>
  </>
}
