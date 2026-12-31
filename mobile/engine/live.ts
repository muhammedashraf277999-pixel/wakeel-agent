import { z } from 'zod'
import type { Q } from './db'
import { flat } from './find'
import { getJson } from './net'
import { ApiError, NetworkError, type Platform, type Row } from './platform'
import type { Tool } from './tools'

// Weather, money, prayer times, and alerts with a condition. The figures come straight from their sources, so no model can get them wrong.

// ---------- places
export type City = { name: string; lat: number; lon: number; tz: string; cc: string }
const EG = 'Africa/Cairo', SA = 'Asia/Riyadh', AE = 'Asia/Dubai'
/** Known without asking anybody. A search by name alone puts a village in Yemen before Mansoura. */
const CITIES: [string, string, number, number, string, string][] = [
  ['القاهرة', 'cairo', 30.0444, 31.2357, EG, 'EG'], ['الجيزة', 'giza', 30.0131, 31.2089, EG, 'EG'], ['الإسكندرية', 'alexandria', 31.2001, 29.9187, EG, 'EG'], ['المنصورة', 'mansoura', 31.0409, 31.3785, EG, 'EG'], ['طنطا', 'tanta', 30.7865, 31.0004, EG, 'EG'],
  ['الزقازيق', 'zagazig', 30.5877, 31.502, EG, 'EG'], ['المحلة الكبرى', 'mahalla', 30.9706, 31.1669, EG, 'EG'], ['دمنهور', 'damanhour', 31.0341, 30.4682, EG, 'EG'], ['كفر الشيخ', 'kafr el sheikh', 31.1107, 30.9388, EG, 'EG'], ['دمياط', 'damietta', 31.4165, 31.8133, EG, 'EG'],
  ['بورسعيد', 'port said', 31.2653, 32.3019, EG, 'EG'], ['الإسماعيلية', 'ismailia', 30.5965, 32.2715, EG, 'EG'], ['السويس', 'suez', 29.9668, 32.5498, EG, 'EG'], ['بنها', 'banha', 30.466, 31.1848, EG, 'EG'], ['شبين الكوم', 'shebin el kom', 30.5503, 31.0106, EG, 'EG'],
  ['الفيوم', 'fayoum', 29.3084, 30.8428, EG, 'EG'], ['بني سويف', 'beni suef', 29.0661, 31.0994, EG, 'EG'], ['المنيا', 'minya', 28.1099, 30.7503, EG, 'EG'], ['أسيوط', 'asyut', 27.1809, 31.1837, EG, 'EG'], ['سوهاج', 'sohag', 26.5591, 31.6957, EG, 'EG'],
  ['قنا', 'qena', 26.1551, 32.716, EG, 'EG'], ['الأقصر', 'luxor', 25.6872, 32.6396, EG, 'EG'], ['أسوان', 'aswan', 24.0889, 32.8998, EG, 'EG'], ['الغردقة', 'hurghada', 27.2579, 33.8116, EG, 'EG'], ['شرم الشيخ', 'sharm el sheikh', 27.9158, 34.33, EG, 'EG'],
  ['مرسى مطروح', 'marsa matrouh', 31.3543, 27.2373, EG, 'EG'], ['العريش', 'arish', 31.1316, 33.7984, EG, 'EG'], ['6 أكتوبر', '6 october', 29.9285, 30.9188, EG, 'EG'], ['العاشر من رمضان', '10th of ramadan', 30.2964, 31.7463, EG, 'EG'],
  ['الرياض', 'riyadh', 24.7136, 46.6753, SA, 'SA'], ['جدة', 'jeddah', 21.4858, 39.1925, SA, 'SA'], ['مكة', 'mecca', 21.3891, 39.8579, SA, 'SA'], ['المدينة المنورة', 'medina', 24.5247, 39.5692, SA, 'SA'], ['الدمام', 'dammam', 26.4207, 50.0888, SA, 'SA'],
  ['دبي', 'dubai', 25.2048, 55.2708, AE, 'AE'], ['أبو ظبي', 'abu dhabi', 24.4539, 54.3773, AE, 'AE'], ['الشارقة', 'sharjah', 25.3463, 55.4209, AE, 'AE'], ['الكويت', 'kuwait', 29.3759, 47.9774, 'Asia/Kuwait', 'KW'], ['الدوحة', 'doha', 25.2854, 51.531, 'Asia/Qatar', 'QA'],
  ['المنامة', 'manama', 26.2285, 50.586, 'Asia/Bahrain', 'BH'], ['مسقط', 'muscat', 23.588, 58.3829, 'Asia/Muscat', 'OM'], ['عمّان', 'amman', 31.9539, 35.9106, 'Asia/Amman', 'JO'], ['بيروت', 'beirut', 33.8938, 35.5018, 'Asia/Beirut', 'LB'], ['بغداد', 'baghdad', 33.3152, 44.3661, 'Asia/Baghdad', 'IQ'],
  ['الخرطوم', 'khartoum', 15.5007, 32.5599, 'Africa/Khartoum', 'SD'],
]
const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.')
const plain = (s: string) => flat(digits(s).replace(/[\u064b-\u0652\u0640\u200e\u200f]/g, '')).replace(/[؟?!.،,:؛"'«»]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(), bare = (s: string) => plain(s).replace(/^(?:مدينه|محافظه) /, '').replace(/^ال/, '')
export const known = (name: string): City | null => { const n = bare(name), c = CITIES.find(z => bare(z[0]) === n || z[1] === n || (n.length > 3 && bare(z[0]).split(' ')[0] === n)); return c ? { name: c[0], lat: c[2], lon: c[3], tz: c[4], cc: c[5] } : null }
const place = z.object({ name: z.string(), latitude: z.number(), longitude: z.number(), timezone: z.string(), country_code: z.string().optional(), population: z.number().optional() })
export async function cityOf(p: Platform, name: string): Promise<City> {
  const own = known(name); if (own) return own
  const n = name.trim().slice(0, 80); if (n.length < 2) throw new ApiError(400, 'اكتب اسم المدينة')
  const j = await getJson(p, `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(n)}&count=10&format=json&language=${/[\u0600-\u06ff]/.test(n) ? 'ar' : 'en'}`)
  const l = (Array.isArray(j?.results) ? j.results as unknown[] : []).flatMap(r => { const g = place.safeParse(r); return g.success ? [g.data] : [] }), weight = (g: z.infer<typeof place>) => (g.population ?? 1) * (g.country_code === 'EG' ? 50 : 1), best = l.sort((a, b) => weight(b) - weight(a))[0]
  if (!best) throw new ApiError(404, `مالقيتش مدينة باسم "${n}". اكتبها بشكل تاني أو بالإنجليزي`)
  return { name: best.name, lat: best.latitude, lon: best.longitude, tz: best.timezone, cc: best.country_code ?? '' }
}

// ---------- the person's own choices, kept on this device
const city = z.object({ name: z.string().max(80), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180), tz: z.string().max(60), cc: z.string().max(3) })
export const coin = z.string().regex(/^[A-Z]{3}$/)
const mine = z.object({ city: city.nullable().catch(null), coins: z.array(coin).max(8).catch(['USD', 'SAR']), gold: z.boolean().catch(true), into: coin.catch('EGP'), /** Minutes before each prayer, 0 at its time. */ prayer: z.number().int().min(0).max(60).nullable().catch(null) })
export type Mine = z.infer<typeof mine>
const read = async (q: Q, k: string) => { const v = (await q.one<{ v: string }>('select v from setting where k = ?', k))?.v; try { return v ? JSON.parse(v) as unknown : undefined } catch { return undefined } }
const write = (q: Q, k: string, v: unknown) => q.run('insert into setting (k, v) values (?, ?) on conflict (k) do update set v = excluded.v', k, JSON.stringify(v))
export const mineOf = async (q: Q): Promise<Mine> => mine.parse({ city: null, ...((await read(q, 'today')) as object | undefined) })
export const setMine = async (q: Q, m: Partial<Mine>) => write(q, 'today', { ...await mineOf(q), ...m })

// ---------- clocks of other places
const parts = (at: number, tz: string) => { const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(at); return { hm: f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), day: f({ day: '2-digit', month: '2-digit', year: 'numeric' }).split('/').reverse().join('-') } }
export const dayIn = (at: number, tz: string) => parts(at, tz).day
export const clockIn = (at: number, tz: string) => { const [h, m] = parts(at, tz).hm.split(':'); return `${+h % 12 || 12}:${m} ${+h < 12 ? 'ص' : 'م'}` }
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], weekday = (day: string) => DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()], dayAfter = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

// ---------- prayer times, worked out on the device
export const PRAYERS = ['الفجر', 'الشروق', 'الضهر', 'العصر', 'المغرب', 'العشا'] as const
export type Prayer = { name: (typeof PRAYERS)[number]; at: number }
/** Angles of dawn and night by the authority each country follows. Umm al-Qura counts night as 90 minutes after sunset. */
const ANGLES: Record<string, [number, number]> = { EG: [19.5, 17.5], SD: [19.5, 17.5], LB: [19.5, 17.5], SA: [18.5, 0], QA: [18, 0], BH: [18.5, 0], KW: [18, 17.5], AE: [18.2, 18.2], JO: [18, 18], US: [15, 15], CA: [15, 15] }
const RAD = Math.PI / 180, sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD), mod = (a: number, b: number) => ((a % b) + b) % b
export function prayers(c: City, day: string): Prayer[] {
  const start = Date.parse(`${day}T00:00:00Z`), [dawn, night] = ANGLES[c.cc] ?? [18, 17]
  const sun = (h: number) => { const d = start / 86_400_000 + 2440587.5 + h / 24 - 2451545, g = 357.529 + 0.98560028 * d, q = 280.459 + 0.98564736 * d, l = q + 1.915 * sin(g) + 0.02 * sin(2 * g), e = 23.439 - 0.00000036 * d; return { down: Math.asin(sin(e) * sin(l)) / RAD, late: mod(q / 15 - mod(Math.atan2(cos(e) * sin(l), cos(l)) / RAD / 15, 24) + 12, 24) - 12 } }
  /** The hour (UTC) when the sun is `below` degrees under the horizon, before or after noon. NaN where it never gets there. */
  const when = (below: (down: number) => number, side: -1 | 0 | 1) => { let h = 12 - c.lon / 15; for (let i = 0; i < 4; i++) { const s = sun(h), noon = 12 - c.lon / 15 - s.late; if (!side) h = noon; else h = noon + side * Math.acos((-sin(below(s.down)) - sin(s.down) * sin(c.lat)) / (cos(s.down) * cos(c.lat))) / RAD / 15 } return h }
  const rise = when(() => 0.833, -1), set = when(() => 0.833, 1), dark = 24 - (set - rise), or = (h: number, other: number) => (Number.isFinite(h) ? h : other) // far north the sky never gets dark enough: a seventh of the night then
  const hours = [or(when(() => dawn, -1), rise - dark / 7), rise, when(() => 0, 0) + 1 / 60, when(d => -Math.atan(1 / (1 + Math.tan(Math.abs(c.lat - d) * RAD))) / RAD, 1), set, night ? or(when(() => night, 1), set + dark / 7) : set + 1.5]
  return hours.flatMap((h, i) => (Number.isFinite(h) ? [{ name: PRAYERS[i], at: Math.round((start + h * 3600_000) / 60_000) * 60_000 }] : []))
}
export const nextPrayer = (c: City, now = Date.now()) => { const d = dayIn(now, c.tz); return [...prayers(c, d), ...prayers(c, dayAfter(d, 1))].find(x => x.name !== 'الشروق' && x.at > now) ?? null }
export function prayerText(c: City, day = dayIn(Date.now(), c.tz), now = Date.now()) {
  const l = prayers(c, day), n = day === dayIn(now, c.tz) ? nextPrayer(c, now) : null, left = n ? Math.round((n.at - now) / 60_000) : 0
  return [`## 🕌 مواقيت الصلاة في ${c.name}`, `${weekday(day)} ${day}`, '', '| الصلاة | الوقت |', '|---|---|', ...l.map(x => `| ${x.name} | ${clockIn(x.at, c.tz)} |`), '', n ? `الجاية: **${n.name}** ${left < 60 ? `بعد ${left} دقيقة` : `بعد ${Math.floor(left / 60)} ساعة و${left % 60} دقيقة`}.` : '', 'محسوبة على جهازك، وممكن تفرق دقيقة أو اتنين عن أذان المسجد.'].filter((s, i, a) => s || a[i - 1]).join('\n')
}

// ---------- weather
const SKY: [number, string, string][] = [[0, '☀️', 'صحو'], [2, '🌤️', 'غائم جزئياً'], [3, '☁️', 'غائم'], [48, '🌫️', 'شبورة'], [57, '🌦️', 'رذاذ'], [67, '🌧️', 'مطر'], [77, '❄️', 'تلج'], [82, '🌧️', 'زخات مطر'], [86, '❄️', 'زخات تلج'], [99, '⛈️', 'عواصف رعدية']]
export const sky = (code: number) => { const s = SKY.find(z => code <= z[0]) ?? SKY[3]; return { icon: s[1], word: s[2] } }
const nums = z.array(z.number().nullable()), forecast = z.object({ current: z.object({ temperature_2m: z.number(), apparent_temperature: z.number(), relative_humidity_2m: z.number(), wind_speed_10m: z.number(), weather_code: z.number() }), hourly: z.object({ time: z.array(z.string()), precipitation_probability: nums }), daily: z.object({ time: z.array(z.string()).min(1), weather_code: nums, temperature_2m_max: nums, temperature_2m_min: nums, precipitation_probability_max: nums, precipitation_sum: nums, uv_index_max: nums }) })
export type Weather = { city: string; now: { t: number; feels: number; humid: number; wind: number; code: number }; days: { day: string; code: number; max: number; min: number; rain: number; mm: number; uv: number }[]; /** The first hour of the next day that will probably be wet. */ wet: string | null }
/** The same figures are not asked for twice in a short time. They are the same for everybody, so nothing of a person is kept here. */
const kept = new Map<string, { at: number; v: Promise<unknown> }>()
function once<T>(p: Platform, k: string, ms: number, get: () => Promise<T>): Promise<T> {
  const own = owner(p) + k, old = kept.get(own); if (old && Date.now() - old.at < ms) return old.v as Promise<T>
  const v = get(); kept.set(own, { at: Date.now(), v }); v.catch(() => { if (kept.get(own)?.v === v) kept.delete(own) }); if (kept.size > 60) kept.delete(kept.keys().next().value!); return v
}
const owners = new WeakMap<object, string>(); let count = 0
const owner = (p: Platform) => { let o = owners.get(p); if (!o) owners.set(p, o = `${++count}|`); return o }
const bad = () => new ApiError(502, 'مصدر البيانات رد بشكل مش مفهوم. جرّب تاني كمان شوية')
export const weather = (p: Platform, c: City) => once(p, `w${c.lat},${c.lon}`, 20 * 60_000, async (): Promise<Weather> => {
  const r = forecast.safeParse(await getJson(p, `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&hourly=precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max&timezone=auto&forecast_days=7`)); if (!r.success) throw bad()
  const { current: n, daily: d, hourly: h } = r.data, here = `${dayIn(Date.now(), c.tz)}T${parts(Date.now(), c.tz).hm}`, from = Math.max(0, h.time.findIndex(t => t >= here.slice(0, 13))), i = h.precipitation_probability.slice(from, from + 24).findIndex(x => (x ?? 0) >= 50), v = (l: (number | null)[], k: number) => l[k] ?? 0
  return { city: c.name, now: { t: n.temperature_2m, feels: n.apparent_temperature, humid: n.relative_humidity_2m, wind: n.wind_speed_10m, code: n.weather_code }, days: d.time.map((day, k) => ({ day, code: v(d.weather_code, k), max: v(d.temperature_2m_max, k), min: v(d.temperature_2m_min, k), rain: v(d.precipitation_probability_max, k), mm: v(d.precipitation_sum, k), uv: v(d.uv_index_max, k) })), wet: i < 0 ? null : h.time[from + i] }
})
const deg = (n: number) => `${Math.round(n)}°`, dayName = (day: string, i: number) => (i === 0 ? 'النهارده' : i === 1 ? 'بكرة' : weekday(day)), hour12 = (t: string) => { const h = +t.slice(11, 13); return `${h % 12 || 12} ${h < 12 ? 'ص' : 'م'}` }
export function advice(w: Weather) {
  const d = w.days[0], t = w.days[1]
  return [w.wet ? `المطر متوقع حوالي ${hour12(w.wet)}، خد شمسية` : '', d.max >= 38 ? 'حر شديد: اشرب مية كتير وابعد عن الشمس وقت الضهر' : d.uv >= 8 ? 'الشمس قوية وقت الضهر، حط واقي' : '', d.min <= 9 ? 'الليل بارد، البس تقيل' : '', w.now.wind >= 40 ? 'الرياح شديدة' : '', t && Math.abs(t.max - d.max) >= 5 ? `بكرة ${t.max > d.max ? 'أحر' : 'أبرد'} بـ ${Math.round(Math.abs(t.max - d.max))} درجات` : ''].filter(Boolean).join('. ')
}
export function weatherText(w: Weather, days = 3) {
  const s = sky(w.now.code), tip = advice(w)
  return [`## ${s.icon} الطقس في ${w.city}`, `دلوقتي **${deg(w.now.t)}** (محسوسة ${deg(w.now.feels)})، ${s.word}. الرطوبة ${Math.round(w.now.humid)}%، والرياح ${Math.round(w.now.wind)} كم في الساعة.`, '', '| اليوم | الحالة | العظمى | الصغرى | المطر |', '|---|---|---|---|---|', ...w.days.slice(0, days).map((d, i) => `| ${dayName(d.day, i)} | ${sky(d.code).icon} ${sky(d.code).word} | ${deg(d.max)} | ${deg(d.min)} | ${Math.round(d.rain)}% |`), '', ...(tip ? [`${tip}.`, ''] : []), 'المصدر: [Open-Meteo](https://open-meteo.com)'].join('\n')
}

// ---------- money
const COINS: [string, string, string][] = [['USD', 'دولار أمريكي', 'دولار(?: امريكي)?|dollars?|usd'], ['EUR', 'يورو', 'يورو|euros?|eur'], ['SAR', 'ريال سعودي', 'ريال(?: سعودي)?|sar|riyals?'], ['QAR', 'ريال قطري', 'ريال قطري|qar'], ['OMR', 'ريال عماني', 'ريال عماني|omr'], ['AED', 'درهم إماراتي', 'درهم(?: اماراتي)?|aed|dirhams?'], ['MAD', 'درهم مغربي', 'درهم مغربي|mad'], ['KWD', 'دينار كويتي', 'دينار(?: كويتي)?|kwd'], ['JOD', 'دينار أردني', 'دينار اردني|jod'], ['BHD', 'دينار بحريني', 'دينار بحريني|bhd'], ['LYD', 'دينار ليبي', 'دينار ليبي|lyd'], ['GBP', 'جنيه إسترليني', '(?:جنيه )?استرليني|gbp|pounds? sterling'], ['EGP', 'جنيه مصري', 'جنيه(?: مصري)?|مصري|egp'], ['TRY', 'ليرة تركية', 'ليره(?: تركيه?)?|try'], ['CNY', 'يوان صيني', 'يوان(?: صيني)?|cny|yuan'], ['JPY', 'ين ياباني', 'ين ياباني|jpy|yen'], ['CHF', 'فرنك سويسري', 'فرنك سويسري|chf'], ['CAD', 'دولار كندي', 'دولار كندي|cad'], ['AUD', 'دولار أسترالي', 'دولار استرالي|aud'], ['INR', 'روبية هندية', 'روبيه(?: هنديه)?|inr']]
export const coinName = (c: string) => COINS.find(z => z[0] === c)?.[1] ?? c
/** With its article: الدولار الأمريكي. */
const theCoin = (c: string) => coinName(c).split(' ').map(w => (/^[\u0600-\u06ff]/.test(w) ? `ال${w}` : w)).join(' ')
const codeOf = (s: string) => COINS.filter(z => new RegExp(`^(?:${z[2]})$`).test(s)).at(-1)?.[0] ?? null
export type Rates = { at: number; rates: Record<string, number> }
export const rates = (p: Platform) => once(p, 'fx', 3600_000, async (): Promise<Rates> => {
  const r = z.object({ result: z.literal('success'), time_last_update_unix: z.number(), rates: z.record(z.string(), z.number().positive()) }).safeParse(await getJson(p, 'https://open.er-api.com/v6/latest/USD')); if (!r.success) throw bad(); return { at: r.data.time_last_update_unix * 1000, rates: r.data.rates }
})
export function change(r: Rates, from: string, to: string, amount = 1) { const a = r.rates[from], b = r.rates[to]; if (!a || !b) throw new ApiError(400, `مش لاقي سعر ${a ? to : from}. اكتب رمز العملة زي USD`); return amount / a * b }
/** Dollars for a gram of pure gold, and when. */
export const gold = (p: Platform) => once(p, 'gold', 10 * 60_000, async () => {
  const r = z.object({ spot_usd_oz: z.number().positive(), stale: z.boolean().optional(), updated_at: z.string() }).safeParse(await getJson(p, 'https://xaus.com/api/v1/spot')); if (!r.success) throw bad(); return { ounce: r.data.spot_usd_oz, gram: r.data.spot_usd_oz / 31.1034768, at: Date.parse(r.data.updated_at) || Date.now() }
})
export const karat = (gram: number, k: number) => gram * k / 24
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 }), whole = (n: number) => Math.round(n).toLocaleString('en-US'), dated = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const FX_BY = 'المصدر: [Rates By Exchange Rate API](https://www.exchangerate-api.com)', GOLD_BY = 'المصدر: [XAUS](https://xaus.com)'
export async function moneyText(p: Platform, from: string, to: string, amount = 1) {
  const r = await rates(p), one = change(r, from, to)
  return [`**${amount.toLocaleString('en-US')} ${coinName(from)} = ${money(one * amount)} ${coinName(to)}**`, amount === 1 ? `و1 ${coinName(to)} = ${money(1 / one)} ${coinName(from)}.` : `الواحد بـ ${money(one)}.`, '', `سعر استرشادي عالمي بتاريخ ${dated(r.at)}، والبنك أو الصرافة ممكن يفرقوا شوية.`, FX_BY].join('\n')
}
export async function goldText(p: Platform, into: string) {
  const [g, r] = await Promise.all([gold(p), rates(p)]), x = change(r, 'USD', into)
  return ['## 🪙 سعر الدهب', '| العيار | الجرام |', '|---|---|', ...[24, 21, 18].map(k => `| ${k} | ${whole(karat(g.gram, k) * x)} ${coinName(into)} |`), `| الأونصة | ${money(g.ounce)} دولار |`, '', 'محسوب من السعر العالمي من غير مصنعية، وسعر الصاغة عندك بيختلف عنه شوية.', GOLD_BY].join('\n')
}

// ---------- alerts with a condition
const about = { id: z.string().max(40), text: z.string().max(200), /** Told already: a price once, the weather once for each day. */ told: z.string().max(40).optional() }
const alert = z.discriminatedUnion('what', [
  z.object({ ...about, what: z.literal('rate'), from: coin, to: coin, op: z.enum(['above', 'below']), value: z.number().positive() }).strict(),
  z.object({ ...about, what: z.literal('gold'), karat: z.union([z.literal(24), z.literal(21), z.literal(18)]), to: coin, op: z.enum(['above', 'below']), value: z.number().positive() }).strict(),
  z.object({ ...about, what: z.literal('rain'), city }).strict(),
  z.object({ ...about, what: z.literal('temp'), city, op: z.enum(['above', 'below']), value: z.number().min(-60).max(60) }).strict(),
])
export type Alert = z.infer<typeof alert>
export type Wish = { what: 'rate' | 'gold' | 'rain' | 'temp' | 'prayer'; op?: 'above' | 'below' | 'reach'; value?: number; from?: string; to?: string; karat?: number; city?: string; minutes?: number }
export const alertsOf = async (q: Q): Promise<Alert[]> => { const l = await read(q, 'alerts'); return (Array.isArray(l) ? l : []).flatMap(a => { const r = alert.safeParse(a); return r.success ? [r.data] : [] }) }
const saveAlerts = (q: Q, l: Alert[]) => write(q, 'alerts', l)
export const dropAlert = async (q: Q, id: string) => { const l = await alertsOf(q); await saveAlerts(q, l.filter(a => a.id !== id)); return l.length }
const NO_CITY = 'انت في أنهي مدينة؟ اكتبها وأنا أحفظها، أو اختارها من شاشة "يومك".', side = (op: string) => (op === 'above' ? 'عدى' : 'نزل عن')
export async function addAlert(p: Platform, q: Q, id: string, w: Wish): Promise<string> {
  const m = await mineOf(q), l = await alertsOf(q); if (l.length >= 30) throw new ApiError(409, 'عندك 30 تنبيه. امسح واحد الأول')
  if (w.what === 'prayer') { const c = w.city ? await cityOf(p, w.city) : m.city; if (!c) return NO_CITY; const n = Math.max(0, Math.min(60, Math.round(w.minutes ?? 10))); await setMine(q, { prayer: n, city: m.city ?? c }); return n ? `تمام، هنبهك قبل كل صلاة بـ ${n} دقيقة في ${(m.city ?? c).name}.` : `تمام، هنبهك وقت كل صلاة في ${(m.city ?? c).name}.` }
  let a: Alert, now = ''
  if (w.what === 'rain' || w.what === 'temp') {
    const c = w.city ? await cityOf(p, w.city) : m.city; if (!c) return NO_CITY
    if (w.what === 'rain') a = { id, what: 'rain', city: c, text: `لو متوقع مطر في ${c.name}` }
    else { if (typeof w.value !== 'number') throw new ApiError(400, 'اكتب درجة الحرارة'); const op = w.op === 'below' ? 'below' as const : 'above' as const; a = { id, what: 'temp', city: c, op, value: w.value, text: `لو الحرارة في ${c.name} ${op === 'above' ? 'عدت' : 'نزلت عن'} ${w.value}°` } }
  } else {
    if (typeof w.value !== 'number' || !(w.value > 0)) throw new ApiError(400, 'اكتب السعر اللي عايز التنبيه عنده')
    const to = w.to ?? m.into, k = w.karat === 24 || w.karat === 18 ? w.karat : 21, r = await rates(p), from = w.from ?? 'USD', is = w.what === 'gold' ? karat((await gold(p)).gram, k) * change(r, 'USD', to) : change(r, from, to), op = w.op === 'above' || w.op === 'below' ? w.op : is < w.value ? 'above' as const : 'below' as const
    now = ` السعر دلوقتي ${money(is)}.`
    if (op === 'above' ? is > w.value : is < w.value) return `السعر ${op === 'above' ? 'فوق' : 'تحت'} ${w.value.toLocaleString('en-US')} فعلاً:${now} قولي رقم تاني أتابعه.`
    a = w.what === 'gold' ? { id, what: 'gold', karat: k, to, op, value: w.value, text: `لو جرام الدهب عيار ${k} ${side(op)} ${w.value.toLocaleString('en-US')} ${coinName(to)}` } : { id, what: 'rate', from, to, op, value: w.value, text: `لو ${theCoin(from)} ${side(op)} ${w.value.toLocaleString('en-US')} ${coinName(to)}` }
  }
  // The same wish again changes nothing.
  if (!l.some(z => z.text === a.text && !z.told)) await saveAlerts(q, [...l.filter(z => z.text !== a.text), alert.parse(a)])
  await q.run("delete from setting where k = 'alerts_at'") // looked at right away
  return `تمام، هنبهك ${a.text}.${now} بتابعها كل ساعة تقريباً، ومن غير ما تستهلك من مفاتيحك.`
}
/** What each alert has to say now. Prices are told once; weather once for the day it is about. */
export async function dueAlerts(p: Platform, l: Alert[]): Promise<{ id: string; told: string; say: string }[]> {
  const out: { id: string; told: string; say: string }[] = []; let off: unknown
  for (const a of l) try {
    if (a.what === 'rate' || a.what === 'gold') {
      if (a.told) continue
      const r = await rates(p), is = a.what === 'gold' ? karat((await gold(p)).gram, a.karat) * change(r, 'USD', a.to) : change(r, a.from, a.to)
      if (a.op === 'above' ? is > a.value : is < a.value) out.push({ id: a.id, told: dated(Date.now()), say: `${a.what === 'gold' ? `🪙 جرام الدهب عيار ${a.karat}` : `💵 ${theCoin(a.from)}`} ${side(a.op)} ${a.value.toLocaleString('en-US')}: دلوقتي ${money(is)} ${coinName(a.to)}` })
    } else {
      const w = await weather(p, a.city), i = w.days.slice(0, 2).findIndex(d => (!a.told || d.day > a.told) && (a.what === 'rain' ? d.rain >= 50 : a.op === 'above' ? d.max > a.value : d.min < a.value)); if (i < 0) continue
      const d = w.days[i]; out.push({ id: a.id, told: d.day, say: a.what === 'rain' ? `🌧️ مطر متوقع ${dayName(d.day, i)} في ${a.city.name} بنسبة ${Math.round(d.rain)}%${i === 0 && w.wet ? `، حوالي ${hour12(w.wet)}` : ''}` : `🌡️ ${a.city.name} ${dayName(d.day, i)}: ${a.op === 'above' ? `العظمى ${deg(d.max)}` : `الصغرى ${deg(d.min)}`}` })
    }
  } catch (e) { off = e } // one source that is down does not silence the others
  if (off && !out.length) throw off
  return out
}
/** Marks before anything is told, so a stop in the middle never tells twice. */
export const markAlerts = async (q: Q, hits: { id: string; told: string }[]) => saveAlerts(q, (await alertsOf(q)).map(a => { const h = hits.find(z => z.id === a.id); return h ? { ...a, told: h.told } : a }))
/** The prayer to speak of now, with a key that is told once. And when the next one is due, for the alarm. */
export function duePrayer(m: Mine, now = Date.now()) {
  if (m.prayer === null || !m.city) return null
  const c = m.city, d = dayIn(now, c.tz), before = m.prayer * 60_000, l = [...prayers(c, d), ...prayers(c, dayAfter(d, 1))].filter(x => x.name !== 'الشروق'), hit = l.find(x => x.at - before <= now && now < x.at + 5 * 60_000), next = l.find(x => x.at - before > now), left = hit ? Math.round((hit.at - now) / 60_000) : 0
  return { next: next ? next.at - before : null, hit: hit ? { key: `${dayIn(hit.at, c.tz)} ${hit.name}`, say: left > 1 ? `🕌 ${hit.name} بعد ${left} دقيقة (${clockIn(hit.at, c.tz)})` : `🕌 حان وقت صلاة ${hit.name} (${clockIn(hit.at, c.tz)})` } : null }
}
/** What the morning brief adds. Whatever cannot be reached is left out. */
export async function morningLines(p: Platform, q: Q) {
  const m = await mineOf(q); if (!m.city) return ''
  const c = m.city, [w, r, g] = await Promise.all([weather(p, c).catch(() => null), m.coins.length || m.gold ? rates(p).catch(() => null) : null, m.gold ? gold(p).catch(() => null) : null]), tip = w ? advice(w) : ''
  return [w ? `${sky(w.days[0].code).icon} ${c.name}: ${deg(w.days[0].min)} لـ ${deg(w.days[0].max)}، ${sky(w.days[0].code).word}${tip ? `. ${tip}` : ''}` : '', `🕌 ${prayers(c, dayIn(Date.now(), c.tz)).filter(x => x.name !== 'الشروق').map(x => `${x.name} ${clockIn(x.at, c.tz)}`).join('، ')}`, r ? [...m.coins.filter(k => k !== m.into && r.rates[k]).map(k => `${coinName(k)} ${money(change(r, k, m.into))}`), g ? `دهب 21: ${whole(karat(g.gram, 21) * change(r, 'USD', m.into))}` : ''].filter(Boolean).map((s, i) => (i ? s : `💵 ${s}`)).join('، ') : ''].filter(Boolean).join('\n')
}

// ---------- plain questions and wishes, read by rules
type Ask = { tool: string; args: Row }
const FILL = /(?:^|\s)(?:هو|هي|من فضلك|لو سمحت|ممكن|عايز|اعرف|اعرفلي|قولي|قوللي|هاتلي|هات|وريني|شوف|شوفلي|كام|بكام|عامل|عامله|ايه|سعر|اسعار|دلوقتي|دلوقت|حاليا|يا وكيلي|وكيلي|بيساوي|يساوي|حول|حولي|تحويل|كم)(?=\s|$)/g
const PLACE = '(?: (?:في|ف|فى) (?<city>[\\p{L}\\d ]{2,30}?))?', DAY = '(?: (?<day>النهارده|انهارده|اليوم|بكره|بكرا|الاسبوع|الاسبوع ده|اليومين دول))?'
const strip = (s: string) => { let a = ` ${plain(s)} `, b = ''; while (a !== b) { b = a; a = a.replace(FILL, ' ').replace(/\s+/g, ' ') } return a.trim() }
/** The longer names first, so "ريال قطري" is not read as a plain ريال. */
const COIN = [...COINS].sort((a, b) => Number(/ /.test(b[2].split('|')[0])) - Number(/ /.test(a[2].split('|')[0]))).map(z => z[2]).join('|')
/** A short question about the weather, money or prayer, and nothing else in the message. */
export function liveAsk(text: string): Ask | null {
  if (text.length > 70 || !/[\u0600-\u06ff]/.test(text)) return null
  const full = plain(text), s = strip(text); let m: RegExpMatchArray | null
  if ((m = s.match(new RegExp(`^(?:حاله |اخبار |درجه |درجات )?(?:ال)?(?:جو|طقس|حراره)${DAY}${PLACE}(?: (?<late>النهارده|بكره|الاسبوع))?$`, 'u'))) || (m = s.match(new RegExp(`^(?:هي )?(?:هتمطر|هتشتي|في مطر|فيه مطر)${DAY}${PLACE}(?: (?<late>النهارده|بكره))?$`, 'u')))) return { tool: 'weather', args: { ...(m.groups?.city ? { city: m.groups.city.trim() } : {}), days: /اسبوع/.test(full) ? 7 : 3 } }
  if ((m = s.match(new RegExp(`^(?:مواقيت|مواعيد|اوقات|ميعاد|موعد|وقت|الساعه)? ?(?:ال)?(?:صلاه|اذان|صلوات)(?: (?:الفجر|الضهر|الظهر|العصر|المغرب|العشا|العشاء))?(?: امتي)?${DAY}${PLACE}(?: امتي)?$`, 'u'))) || (m = s.match(new RegExp(`^(?:الفجر|الضهر|الظهر|العصر|المغرب|العشا|العشاء) (?:امتي|الساعه|بياذن امتي|هياذن امتي|هيدن امتي)${PLACE}$`, 'u')))) return { tool: 'prayer_times', args: { ...(m.groups?.city ? { city: m.groups.city.trim() } : {}), ...(/بكر/.test(full) ? { date: 'tomorrow' } : {}) } }
  if (/^(?:جرام )?(?:ال)?(?:دهب|ذهب)(?: عيار (?:24|21|18))?(?: النهارده| اليوم)?$/.test(s) && s !== full) return { tool: 'money_rates', args: { gold: true } }
  m = s.replace(/ (?:النهارده|انهارده|اليوم)$/, '').match(new RegExp(`^(?<n>\\d[\\d,.]*)? ?(?:ال)?(?<a>${COIN})(?: (?:(?:ب|ل|بال|لل|الي|في|مقابل) ?)?(?:ال)?(?<b>${COIN}))?$`))
  if (!m || (s === full && !m.groups!.n)) return null
  const from = codeOf(m.groups!.a), to = m.groups!.b ? codeOf(m.groups!.b) : null, n = Number((m.groups!.n ?? '1').replace(/,/g, '')); if (!from || !(n > 0) || from === to || (from === 'EGP' && !to)) return null
  return { tool: 'money_rates', args: { from, ...(to ? { to } : {}), amount: n } }
}
/** "Tell me if the dollar passes 50": read whole, or left to the model. */
export function alertWish(text: string): Wish | null {
  if (text.length > 160) return null
  const s = plain(text); if (!/(?:^|\s)(?:نبهني|تنبهني|بلغني|تبلغني|عرفني|تعرفني|فكرني|قولي|تقولي|ابعتلي|تنبيه)(?=\s|$)/.test(s) || /كل (?:يوم|اسبوع|ساعه|شهر)/.test(s)) return null
  if (/قبل (?:كل )?(?:ال)?(?:صلاه|اذان|صلوات)|(?:وقت|مع|عند) كل (?:صلاه|اذان)/.test(s)) { const n = s.match(/(\d{1,2})/)?.[1]; return { what: 'prayer', minutes: n ? +n : /قبل/.test(s) ? 10 : 0 } }
  if (!/(?:^|\s)(?:لو|لما|اول ما|اذا)\s/.test(s)) return null
  const rest = s.replace(/عيار (?:24|21|18)/, ' '), l = rest.match(/\d[\d,.]*/g) ?? [], k = Number(s.match(/عيار (24|21|18)/)?.[1]) || undefined, place = s.match(/ (?:في|ف) ([\p{L} ]{3,25}?)(?= (?:لو|لما|بكره|النهارده|عدت|زادت|نزلت|وصلت)|$)/u)?.[1], where = place && known(place) ? { city: place } : {}
  if (/مطر|هتمطر|تمطر|هتشتي/.test(s) && !l.length && (!place || 'city' in where)) return { what: 'rain', ...where }
  if (l.length !== 1) return null
  const value = Number(l[0].replace(/,/g, '')), low = /(?:^|\s)(?:نزل|نزلت|ينزل|تنزل|قل|قلت|يقل|تقل|تحت|اقل|هبط|رخص|وقع)(?=\s|$)/.test(s), high = /(?:^|\s)(?:عدي|عدت|يعدي|تعدي|زاد|زادت|يزيد|تزيد|طلع|طلعت|فوق|اكتر|كسر|غلي|تخطي)(?=\s|$)/.test(s), reach = /وصل|يوصل|بقي|يبقي/.test(s); if (!value || low === high && !reach) return null
  const op = low ? 'below' as const : high ? 'above' as const : 'reach' as const
  if (/دهب|ذهب/.test(s)) return { what: 'gold', op, value, karat: k }
  if (/حراره|درجه|الجو/.test(s)) return { what: 'temp', op, value, ...where }
  const from = s.match(new RegExp(`(?:^|\\s)(?:ال)?(${COIN})(?=\\s|$)`))?.[1], code = from && codeOf(from); return code && code !== 'EGP' ? { what: 'rate', from: code, op, value } : null
}
/** Said to the model when the request is about these, so it does not search for what is already exact. */
export const LIVE = /الجو(?!\p{L})|طقس|حرار|مطر|دولار|يورو|ريال|درهم|دينار|استرليني|عمل[ةه]|عملات|(?<!\p{L})(?:ال)?[دذ]هب(?!\p{L})|صلا[ةه]|[أا]ذان|\b(?:weather|temperature|rain|forecast|exchange rate|currency|gold|prayer)\b/iu
export const LIVE_TOOLS = ['weather', 'money_rates', 'prayer_times', 'smart_alert']
export const LIVE_NOTE = 'الطقس وأسعار العملات والدهب ومواقيت الصلاة ليها أدوات مباشرة أدق من البحث: weather وmoney_rates وprayer_times. وأي "نبهني لو" على سعر أو مطر أو حرارة أو قبل الصلاة نفّذها بـ smart_alert.'

// ---------- tools
const S = (description: string) => ({ type: 'string', description }), text = (a: Row, k: string) => (typeof a[k] === 'string' && a[k] ? String(a[k]).trim().slice(0, 80) : ''), def = (name: string, description: string, properties: object, required: string[] = []): Tool['def'] => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } })
const HOME = { type: 'boolean', description: 'true when the user said they live there, to remember it' }, theirs = async (a: Row, p: Platform, q: Q) => { const n = text(a, 'city'); if (!n) return (await mineOf(q)).city; const c = await cityOf(p, n); if (a.home === true) await setMine(q, { city: c }); return c }
export const liveTools: Tool[] = [
  { title: 'الطقس', web: true, def: def('weather', "The weather now and for the next days, straight from a forecast service. Without city it is the user's own city.", { city: S('city name'), home: HOME, days: { type: 'integer', description: '1 to 7' } }), run: async (a, x) => { const c = await theirs(a, x.p, x.db); return c ? weatherText(await weather(x.p, c), Math.max(1, Math.min(7, Number(a.days) || 3))) : NO_CITY } },
  { title: 'العملات والدهب', web: true, def: def('money_rates', "Today's exchange rate of any currency, a conversion, or the gold price. Use it for every sum of money that must be turned into another currency.", { from: S('three-letter code, like USD'), to: S("three-letter code; default the user's own, EGP"), amount: { type: 'number' }, gold: { type: 'boolean', description: 'true for the price of a gram of gold' } }), run: async (a, x) => {
    const m = await mineOf(x.db), to = text(a, 'to').toUpperCase() || m.into, from = text(a, 'from').toUpperCase() || 'USD', n = Number(a.amount ?? 1); if (!(n > 0) || n > 1e15) throw new Error('المبلغ مش مظبوط')
    return a.gold === true ? goldText(x.p, to) : moneyText(x.p, from, to, n)
  } },
  { title: 'مواقيت الصلاة', web: true, def: def('prayer_times', "Prayer times of a day. Without city it is the user's own city.", { city: S('city name'), home: HOME, date: S('YYYY-MM-DD or tomorrow; default today') }), run: async (a, x) => { const c = await theirs(a, x.p, x.db), d = text(a, 'date'), today = c ? dayIn(Date.now(), c.tz) : ''; return c ? prayerText(c, d === 'tomorrow' ? dayAfter(today, 1) : /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : today) : NO_CITY } },
  { title: 'تنبيه بشرط', def: def('smart_alert', 'Watch something for the user by itself, with no model, and tell them when it happens: a currency or gold passing a price, rain expected, temperature passing a degree, or before every prayer. Use it and not schedule_task for these. Also lists or removes them.', { action: { type: 'string', enum: ['add', 'list', 'remove'] }, what: { type: 'string', enum: ['rate', 'gold', 'rain', 'temp', 'prayer'] }, op: { type: 'string', enum: ['above', 'below'] }, value: { type: 'number', description: 'the price or degree' }, from: S('currency to watch, like USD'), to: S('currency of the price, default EGP'), karat: { type: 'integer', enum: [24, 21, 18] }, city: S('default the user\'s own'), minutes: { type: 'integer', description: 'before each prayer, 0 to 60' }, id: S('for remove, from list; for the prayers write prayer') }, ['action']), run: async (a, x) => {
    if (a.action === 'list') { const l = await alertsOf(x.db), m = await mineOf(x.db); return [...l.map(z => `${z.id} | ${z.text}${z.told && (z.what === 'rate' || z.what === 'gold') ? ` (حصل يوم ${z.told})` : ''}`), ...(m.prayer === null ? [] : [`prayer | قبل كل صلاة بـ ${m.prayer} دقيقة`])].join('\n') || 'مفيش تنبيهات.' }
    if (a.action === 'remove') { const id = text(a, 'id'); if (id === 'prayer') { await setMine(x.db, { prayer: null }); return 'وقفت تنبيه الصلاة.' } if (!(await alertsOf(x.db)).some(z => z.id === id)) throw new Error('مفيش تنبيه بالرقم ده. شوف list'); await dropAlert(x.db, id); return 'اتمسح.' }
    const what = text(a, 'what') as Wish['what']; if (!['rate', 'gold', 'rain', 'temp', 'prayer'].includes(what)) throw new Error('اكتب what')
    const code = (k: string) => { const c = coin.safeParse(text(a, k).toUpperCase()); return c.success ? c.data : undefined }
    return addAlert(x.p, x.db, x.uid(), { what, op: a.op === 'above' || a.op === 'below' ? a.op : 'reach', value: typeof a.value === 'number' ? a.value : undefined, from: code('from'), to: code('to'), karat: typeof a.karat === 'number' ? a.karat : undefined, city: text(a, 'city') || undefined, minutes: typeof a.minutes === 'number' ? a.minutes : undefined })
  } },
]
/** Everything the screen of the day shows that needs the internet. What fails says so by itself. */
export async function liveNow(p: Platform, m: Mine) {
  const why = (e: unknown) => ({ error: e instanceof NetworkError ? 'مفيش اتصال دلوقتي' : (e as Error).message }), [w, r, g] = await Promise.all([m.city ? weather(p, m.city).catch(why) : null, rates(p).catch(why), m.gold ? gold(p).catch(why) : null])
  const ok = !('error' in r) ? r : null
  return { weather: w && 'days' in w ? { ...w, tip: advice(w), sky: sky(w.now.code), days: w.days.map((d, i) => ({ ...d, name: dayName(d.day, i), icon: sky(d.code).icon })) } : w, money: ok ? { at: ok.at, coins: m.coins.filter(c => c !== m.into && ok.rates[c]).map(c => ({ code: c, name: coinName(c), price: change(ok, c, m.into) })), gold: g && 'gram' in g ? [24, 21, 18].map(k => ({ karat: k, price: karat(g.gram, k) * change(ok, 'USD', m.into) })) : [], into: coinName(m.into) } : r }
}
export const COIN_LIST = COINS.map(z => ({ code: z[0], name: z[1] })), CITY_LIST = CITIES.map(z => z[0])
