import { api } from './api'
import { natural } from './natural'

let rec: MediaRecorder | null = null
/** Ends the recording a moment after the person stops talking, or when nothing is said at all. */
function onQuiet(mic: MediaStream, spoke: () => void) {
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), wave = new Float32Array(1024), start = Date.now(); let last = 0
  ctx.createMediaStreamSource(mic).connect(ear); ear.fftSize = 1024
  const t = setInterval(() => {
    ear.getFloatTimeDomainData(wave)
    if (Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length) > 0.015) { last = Date.now(); spoke() }
    if (last ? Date.now() - last > 3500 : Date.now() - start > 9000) stopListening()
  }, 100)
  return () => { clearInterval(t); void ctx.close() }
}
/** Records until `stopListening`, then turns it into text with the person's own provider. */
export async function listen(voice?: string, handsFree = false): Promise<string | null> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('المايك مقفول أو مش موجود') }), parts: Blob[] = []
  dropped = false; let heard = false, quiet = null as (() => void) | null
  const r = rec = new MediaRecorder(mic, { mimeType: 'audio/webm' }), limit = setTimeout(() => stopListening(), 120_000)
  await new Promise<void>(ok => { r.ondataavailable = e => parts.push(e.data); r.onstop = () => ok(); r.start(); if (handsFree) quiet = onQuiet(mic, () => { heard = true }) })
  clearTimeout(limit); quiet?.(); if (dropped || quiet && !heard) { mic.getTracks().forEach(x => x.stop()); rec = null; return null }
  mic.getTracks().forEach(x => x.stop()); rec = null
  return (await api<{ text: string }>('POST', '/transcribe', { name: 'voice.webm', data: new Uint8Array(await new Blob(parts).arrayBuffer()), ...(voice ? { lang: voice } : {}) })).text || null
}
let dropped = false
/** `drop` throws away what was said until now. */
export const stopListening = (drop = false) => { if (rec?.state === 'recording') { dropped = drop; rec.stop() } }
export const stayAwake = (_on: boolean) => {}
export const handsFreeWork = true
let playing: HTMLAudioElement | null = null, turn = 0
export const stopSpeaking = () => { turn++; speechSynthesis.cancel(); playing?.pause(); playing = null }
export const speaking = () => !!playing || speechSynthesis.speaking || speechSynthesis.pending
/** `other` is the language of the lines that are not Arabic. */
export async function speak(text: string, other = 'en-US') {
  stopSpeaking(); const mine = turn, sound = await natural(text, other)
  if (mine !== turn) return true // stopped while the voice was being made
  if (sound) {
    const url = URL.createObjectURL(new Blob([sound as BlobPart], { type: 'audio/wav' })), a = playing = new Audio(url), end = () => { URL.revokeObjectURL(url); if (playing === a) playing = null }
    a.onended = a.onerror = end; try { await a.play(); return true } catch { end() }
  }
  return device(text, other)
}
/** The voice of the device, which starts at once and costs nothing. */
export const speakPlain = (text: string) => { device(text, 'en-US') }
function device(text: string, other: string) {
  const all = speechSynthesis.getVoices(); let said = false
  for (const line of text.split('\n')) {
    const want = /[\u0600-\u06ff]/.test(line) ? 'ar' : other.slice(0, 2), voice = all.find(v => v.lang === other && want !== 'ar') ?? all.find(v => v.lang.startsWith(want))
    // Long texts go sentence by sentence: the browser drops very long ones.
    if (voice) for (const s of line.match(/[^.!?؟]+[.!?؟]*/g) ?? []) if (s.trim()) { const u = new SpeechSynthesisUtterance(s); u.voice = voice; u.lang = voice.lang; speechSynthesis.speak(u); said = true }
  }
  return said
}
/** Sound only, until `stopListening`. A video is chosen as a file here. */
export async function record(_video = false): Promise<Uint8Array | null> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('المايك مقفول أو مش موجود') }), parts: Blob[] = [], r = rec = new MediaRecorder(mic, { mimeType: 'audio/webm' }), limit = setTimeout(() => stopListening(), 60_000)
  await new Promise<void>(ok => { r.ondataavailable = e => parts.push(e.data); r.onstop = () => ok(); r.start() })
  clearTimeout(limit); mic.getTracks().forEach(x => x.stop()); rec = null; return new Uint8Array(await new Blob(parts).arrayBuffer())
}
export async function playBytes(d: Uint8Array) {
  stopSpeaking(); const url = URL.createObjectURL(new Blob([d as BlobPart], { type: 'audio/wav' })), a = playing = new Audio(url)
  a.onended = a.onerror = () => { URL.revokeObjectURL(url); if (playing === a) playing = null }; await a.play()
}
export const canFilm = false
export const manualStop = true
export const cutsShort = false
