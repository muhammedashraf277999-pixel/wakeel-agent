import { api } from './api'

let rec: MediaRecorder | null = null
/** Ends the recording a moment after the person stops talking, or when nothing is said at all. */
function onQuiet(mic: MediaStream, spoke: () => void) {
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), wave = new Float32Array(1024), start = Date.now(); let last = 0
  ctx.createMediaStreamSource(mic).connect(ear); ear.fftSize = 1024
  const t = setInterval(() => {
    ear.getFloatTimeDomainData(wave)
    if (Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length) > 0.015) { last = Date.now(); spoke() }
    if (last ? Date.now() - last > 1600 : Date.now() - start > 9000) stopListening()
  }, 100)
  return () => { clearInterval(t); void ctx.close() }
}
/** Records until `stopListening`, then turns it into text with the person's own provider. */
export async function listen(_voice?: string, handsFree = false): Promise<string | null> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('المايك مقفول أو مش موجود') }), parts: Blob[] = []
  let heard = false, quiet = null as (() => void) | null
  const r = rec = new MediaRecorder(mic, { mimeType: 'audio/webm' }), limit = setTimeout(stopListening, 120_000)
  await new Promise<void>(ok => { r.ondataavailable = e => parts.push(e.data); r.onstop = () => ok(); r.start(); if (handsFree) quiet = onQuiet(mic, () => { heard = true }) })
  clearTimeout(limit); quiet?.(); if (quiet && !heard) { mic.getTracks().forEach(x => x.stop()); rec = null; return null }
  mic.getTracks().forEach(x => x.stop()); rec = null
  return (await api<{ text: string }>('POST', '/transcribe', { name: 'voice.webm', data: new Uint8Array(await new Blob(parts).arrayBuffer()) })).text || null
}
export const stopListening = () => { if (rec?.state === 'recording') rec.stop() }
export const stopSpeaking = () => speechSynthesis.cancel()
export const speaking = () => speechSynthesis.speaking || speechSynthesis.pending
/** `other` is the language of the lines that are not Arabic. */
export async function speak(text: string, other = 'en-US') {
  stopSpeaking()
  const all = speechSynthesis.getVoices(); let said = false
  for (const line of text.split('\n')) {
    const want = /[\u0600-\u06ff]/.test(line) ? 'ar' : other.slice(0, 2), voice = all.find(v => v.lang === other && want !== 'ar') ?? all.find(v => v.lang.startsWith(want))
    // Long texts go sentence by sentence: the browser drops very long ones.
    if (voice) for (const s of line.match(/[^.!?؟]+[.!?؟]*/g) ?? []) if (s.trim()) { const u = new SpeechSynthesisUtterance(s); u.voice = voice; u.lang = voice.lang; speechSynthesis.speak(u); said = true }
  }
  return said
}
export const manualStop = true
