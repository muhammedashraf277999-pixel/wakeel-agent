import { useQuery } from '@tanstack/react-query'
import { router, type Href } from 'expo-router'
import { useDeferredValue, useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Chips, Empty, Field, Icon, Note, Row, Screen, Skeleton, T, useColors } from '../components/ui'
import { api, useApi } from '../lib/api'
import { SKILLS } from '../engine/skills'
import { hasControl } from '../lib/background'
import { getLang, t } from '../lib/i18n'

type Installed = { id: string; source: string; title: string; description: string | null; tools: string[] | null; mode: 'auto' | 'ask' | 'deny' }
export type StoreItem = { ref: string; title: string; description: string; version: string; url: string; headers: { name: string; description: string; required: boolean }[] }
/** Where each one is used. Empty: the tab beside this one. */
const builtin = (): [string, string, string][] => [
  [t('بحث الويب', 'Web search'), t('نتائج حديثة من الإنترنت', 'Fresh results from the internet'), '/research'], [t('قراءة الصفحات وملفات PDF', 'Read pages and PDFs'), t('يفتح الروابط ويلخصها', 'Opens and summarizes links'), '/research'],
  [t('الملفات', 'Files'), t('يقرأ ملفاتك وينشئ ملفات جديدة', 'Reads your files and creates new ones'), '/files'], [t('الجدولة والتذكير', 'Scheduling'), t('مهام في موعد أو متكررة', 'One-time or repeating tasks'), '/new'],
  [t('البحث عن أداة', 'Tool finder'), t('لو ناقصه أداة، يدوّر لك في المتجر ويقترحها', 'Searches the store for a missing tool and suggests it'), ''], [t('القائمة الثابتة', 'Saved list'), t('يحفظ المهام اللي بتكررها', 'Keeps the tasks you repeat'), '/saved'],
  [t('البرمجة', 'Coding'), t('يكتب مشاريع كاملة في ملف zip، ويصلح كودك، ويجرّب JavaScript فعلياً', 'Writes whole projects as a zip, fixes your code, and really runs JavaScript'), '/agents'], [t('المواعيد والمصاريف', 'Calendar and spending'), t('يسجل المواعيد وينبهك، ويسجل مصاريفك', 'Saves events with alerts and tracks spending'), '/events'],
  [t('المستندات', 'Documents'), t('Word وExcel وPowerPoint وPDF جاهزة', 'Ready Word, Excel, PowerPoint and PDF files'), '/make'], [t('الصور والصوت', 'Pictures and voice'), t('يفهم الفواتير والمستندات المصورة، وتقدر تكلمه', 'Understands photographed invoices and papers, and you can talk to it'), '/talk'],
  [t('الإيميل والتقويم', 'Email and calendar'), t('Gmail وتقويم جوجل، بعد ما تربطهم من الإعدادات', 'Gmail and Google Calendar, once linked in Settings'), '/google'], [t('الفولدر واللوجات وصحة الجهاز', 'Folder, logs and device health'), t('يعدل ملفاتك بموافقتك، ويلخص الأخطاء، ويفحص الجهاز', 'Edits your files with your OK, sums up errors, checks the device'), '/folder'],
  [t('الذاكرة', 'Memory'), t('يفتكر تفضيلاتك', 'Remembers your preferences'), '/memory'], [t('الحساب', 'Calculator'), t('عمليات دقيقة', 'Exact arithmetic'), '/offline'],
]
export default function Tools() {
  const [tab, setTab] = useState<'mine' | 'need' | 'registry' | 'skills' | 'url'>('mine')
  return <Screen copy back title={t('الإضافات والمهارات', 'Add-ons and skills')}>
    <Chips value={tab} onChange={setTab} items={[{ v: 'mine', label: t('أدواتي', 'Mine') }, { v: 'need', label: t('مناسب لشغلي', 'For my work') }, { v: 'registry', label: t('متجر MCP', 'MCP store') }, { v: 'skills', label: t('مهارات GitHub', 'GitHub skills') }, { v: 'url', label: t('رابط مباشر', 'By link') }]} />
    {tab === 'mine' ? <Mine onNeed={() => setTab('need')} /> : tab === 'need' ? <Need /> : tab === 'registry' ? <Registry /> : tab === 'skills' ? <Skills /> : <ByUrl />}
  </Screen>
}
const place: Record<string, string> = { scam: '/scam', contract: '/review', meeting: '/meeting', slides: '/make', sheet: '/make', doc: '/make', image: '/images', code: '/agents', online: '/learn', teach: '/learn', food: '/food', research: '/research', plan: '/section/assistant', write: '/content' }
const visit = (to: string) => (to === '/events' ? router.navigate(to) : router.push(to as Href))
const open = (item: object) => router.push({ pathname: '/install', params: { item: JSON.stringify(item) } })

function Mine({ onNeed }: { onNeed: () => void }) {
  const q = useApi<Installed[]>('/tools'), [error, setError] = useState('')
  const c = useColors(), ready = (key: string, title: string, about: string, go: () => void) => <Card key={key} label={title} onPress={go} style={{ paddingVertical: 12 }}><Row><View style={{ flex: 1 }}><T w={500}>{title}</T><T size={13} dim>{about}</T></View><Icon name={getLang() === 'ar' ? 'chevron-back' : 'chevron-forward'} color={c.dim} /></Row></Card>
  const act = (fn: Promise<unknown>) => { setError(''); fn.then(() => q.refetch(), e => setError(e.message)) }
  return <>
    {error ? <Note bad text={error} /> : null}
    {q.isLoading ? <Skeleton rows={2} /> : (q.data ?? []).map(i => <Card key={i.id}>
      <T w={700}>{i.title}</T>{i.description || i.tools ? <T size={13} dim lines={3}>{i.description || i.tools!.join('، ')}</T> : null}
      {i.source !== 'skill' ? <Chips value={i.mode} onChange={mode => act(api('PATCH', `/tools/${i.id}`, { mode }))} items={[{ v: 'ask', label: t('استأذنّي', 'Ask me') }, { v: 'auto', label: t('مسموح دايماً', 'Always allow') }, { v: 'deny', label: t('ممنوع', 'Off') }]} /> : null}
      <Button kind="bad" title={t('إزالة', 'Remove')} onPress={() => act(api('DELETE', `/tools/${i.id}`))} />
    </Card>)}
    {hasControl ? <Card label={t('استخدام تطبيقات موبايلك', 'Use apps on your phone')} onPress={() => router.push('/apps')}><T w={700}>{t('استخدام تطبيقات موبايلك', 'Use apps on your phone')}</T><T size={13} dim>{t('الوكيل يفتح ويضغط ويكتب في التطبيقات اللي تختارها إنت بس.', 'The agent opens, presses and types only in the apps you choose.')}</T></Card> : null}
    <Card label={t('أدواتي الخاصة', 'My own tools')} onPress={() => router.push('/gadgets')}><T w={700}>{t('أدواتي الخاصة', 'My own tools')}</T><T size={13} dim>{t('اوصف أداة بكلامك والوكيل يعملهالك.', 'Describe a tool in your words and the agent makes it.')}</T></Card>
    <T w={700}>{t('مهارات متفعلة وجاهزة', 'Skills, on and ready')}</T><T size={13} dim>{t('بتشتغل لوحدها لما تطلب من الشات أو تيليجرام. أو دوس على أي واحدة تفتحها.', 'They start by themselves when you ask in the chat or Telegram. Or press one to open it.')}</T>
    {SKILLS.map(s => ready(s.id, s.title, s.about, () => visit(place[s.id] ?? `/expert/${s.id}`)))}
    <T w={700}>{t('جاهزة مع الوكيل', 'Built in')}</T>
    {builtin().map(([a, b, to]) => ready(a, a, b, () => (to ? visit(to) : onNeed())))}
  </>
}
type Found = { own: { title: string; description: string; body: string }[]; skills: { repo: string; sha: string; path: string; name: string }[]; tools: StoreItem[] }
let kept: { need: string; found: Found | null } = { need: '', found: null } // still here after coming back from a review
function Need() {
  const [need, setNeed] = useState(kept.need), [found, setFound] = useState(kept.found), [busy, setBusy] = useState(false), [error, setError] = useState(''), mine = useApi<Installed[]>('/tools').data ?? []
  const go = async () => { setBusy(true); setError(''); try { const f = await api<Found>('POST', '/store/suggest', { need: need.trim() }); kept = { need, found: f }; setFound(f) } catch (e) { setError((e as Error).message) } setBusy(false) }
  const item = (key: string, title: string, sub: string, what: object) => <Card key={key} label={title} onPress={() => open(what)}><Row><T w={700} style={{ flex: 1 }}>{title}</T>{mine.some(m => m.title === title) ? <T size={12} dim>{t('متثبتة', 'Installed')}</T> : null}</Row><T size={13} dim lines={3}>{sub}</T></Card>
  return <>
    <Field multiline label={t('إيه نوع الشغل اللي بتعمله أو عايزه؟', 'What kind of work do you do or want?')} placeholder={t('بعمل محتوى لصفحة مطعم، وبتابع المنافسين، وبجهز تقرير مبيعات كل أسبوع', 'I write posts for a restaurant page, follow competitors, and make a weekly sales report')} value={need} onChangeText={setNeed} maxLength={2000} />
    <Button icon="sparkles" busy={busy} disabled={busy || need.trim().length < 3} title={t('اقترح لي مهارات', 'Suggest skills')} onPress={go} />
    <T size={13} dim>{t('مفيش حاجة بتتثبت لوحدها. افتح كل اقتراح، اقراه كامل، وثبّت اللي يعجبك.', 'Nothing installs by itself. Open each suggestion, read all of it, and install what you like.')}</T>
    {error ? <Note bad text={error} /> : null}{busy ? <Skeleton rows={3} /> : null}
    {found && !busy ? <>
      {found.own.length ? <T w={700}>{t('مكتوبة لشغلك', 'Written for your work')}</T> : null}{found.own.map(s => item(`o${s.title}`, s.title, s.description, { kind: 'own', ...s }))}
      {found.skills.length ? <T w={700}>{t('مهارات من Anthropic', 'Skills by Anthropic')}</T> : null}{found.skills.map(s => item(s.path, s.name, `${s.repo}`, { kind: 'skill', repo: s.repo, sha: s.sha, path: s.path, title: s.name }))}
      {found.tools.length ? <><T w={700}>{t('خدمات خارجية', 'Outside services')}</T><T size={13} dim>{t('بتشتغل على مواقع أصحابها، وممكن تطلب حساب أو تكون مدفوعة. ثبّت من جهات تعرفها.', 'They run on their owners’ sites, and may ask for an account or payment. Install from people you know.')}</T></> : null}{found.tools.map(i => item(i.ref, i.title, i.description, { kind: 'mcp', ...i }))}
      {!found.own.length && !found.skills.length && !found.tools.length ? <Empty icon="search-outline" title={t('مفيش اقتراحات', 'No suggestions')} text={t('وضّح شغلك أكتر وجرّب تاني.', 'Describe your work in more detail.')} /> : null}
    </> : null}
  </>
}
function Registry() {
  const [text, setText] = useState(''), term = useDeferredValue(text.trim())
  const q = useQuery({ queryKey: ['registry', term], queryFn: async () => { await new Promise(r => setTimeout(r, 350)); return api<StoreItem[]>('POST', '/store/registry', { q: term }) } })
  return <>
    <Field ltr label={t('ابحث في السجل الرسمي', 'Search the official registry')} placeholder="calendar, weather, maps" value={text} onChangeText={setText} autoCapitalize="none" />
    <T size={13} dim>{t('أي حد يقدر ينشر هنا، والأدوات دي بتشتغل على مواقع أصحابها. ثبّت من جهات تعرفها.', 'Anyone can publish here, and these tools run on their owners’ sites. Install from people you know.')}</T>
    {q.isLoading ? <Skeleton /> : q.error ? <Note bad text={q.error.message} /> : q.data?.length ? q.data.map(i => <Card key={i.ref} label={i.title} onPress={() => open({ kind: 'mcp', ...i })}>
      <T w={700} lines={1}>{i.title}</T><T size={13} dim lines={3}>{i.description}</T><Row><T size={12} dim lines={1} style={{ flex: 1 }}>{i.ref}</T>{i.headers.length ? <T size={12} dim>{t('محتاجة مفتاح', 'Needs a key')}</T> : null}</Row>
    </Card>) : <Empty icon="search-outline" title={t('مفيش نتائج', 'No results')} text={t('جرّب كلمة إنجليزية تانية.', 'Try another word.')} />}
  </>
}
function Skills() {
  const [repo, setRepo] = useState('anthropics/skills'), [asked, setAsked] = useState('anthropics/skills')
  const q = useQuery({ queryKey: ['skills', asked], queryFn: () => api<{ sha: string; skills: { path: string; name: string }[] }>('POST', '/store/skills', { repo: asked }), staleTime: 600_000 })
  return <>
    <Field ltr label={t('مستودع GitHub', 'GitHub repository')} value={repo} onChangeText={setRepo} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => setAsked(repo.trim())} />
    <Button kind="soft" title={t('اعرض المهارات', 'Show skills')} busy={q.isFetching} onPress={() => setAsked(repo.trim())} />
    <T size={13} dim>{t('المهارة تعليمات مكتوبة بس. أي سكربتات معاها مش بتتنزل، فالمهارات المعتمدة عليها مش هتشتغل كاملة.', 'A skill is written guidance only. Its scripts are not downloaded, so skills that rely on them are limited.')}</T>
    {q.error ? <Note bad text={q.error.message} /> : q.data?.skills.map(s => <Card key={s.path} onPress={() => open({ kind: 'skill', repo: asked, sha: q.data.sha, path: s.path, title: s.name })}><T w={500}>{s.name}</T></Card>)}
  </>
}
function ByUrl() {
  const [url, setUrl] = useState(''), [title, setTitle] = useState('')
  return <>
    <Field label={t('اسم الأداة', 'Tool name')} value={title} onChangeText={setTitle} />
    <Field ltr label={t('رابط MCP', 'MCP address')} placeholder="https://example.com/mcp" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" />
    <Button title={t('راجع الأداة', 'Review tool')} disabled={!title.trim() || !/^https:\/\/\S+\.\S+/.test(url.trim())} onPress={() => open({ kind: 'mcp', ref: url.trim(), url: url.trim(), title: title.trim(), version: 'live', headers: [{ name: 'Authorization', description: t('اختياري، مثال: Bearer xxxx', 'Optional, e.g. Bearer xxxx'), required: false }] })} />
  </>
}
