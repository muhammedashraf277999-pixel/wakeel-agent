import { api } from './api'

let rec: MediaRecorder | null = null
/** Records until `stopListening`, then turns it into text with the person's own provider. */
export async function listen(): Promise<string | null> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('المايك مقفول أو مش موجود') }), parts: Blob[] = []
  const r = rec = new MediaRecorder(mic, { mimeType: 'audio/webm' }), limit = setTimeout(stopListening, 120_000)
  await new Promise<void>(ok => { r.ondataavailable = e => parts.push(e.data); r.onstop = () => ok(); r.start() })
  clearTimeout(limit); mic.getTracks().forEach(x => x.stop()); rec = null
  return (await api<{ text: string }>('POST', '/transcribe', { name: 'voice.webm', data: new Uint8Array(await new Blob(parts).arrayBuffer()) })).text || null
}
export const stopListening = () => { if (rec?.state === 'recording') rec.stop() }
export const stopSpeaking = () => speechSynthesis.cancel()
export async function speak(text: string) {
  stopSpeaking()
  const want = /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en', all = speechSynthesis.getVoices(), voice = all.find(v => v.lang.startsWith(want))
  if (!voice) return false
  // Long texts go sentence by sentence: the browser drops very long ones.
  for (const s of text.match(/[^.!?؟\n]+[.!?؟\n]*/g) ?? []) { const u = new SpeechSynthesisUtterance(s); u.voice = voice; u.lang = voice.lang; speechSynthesis.speak(u) }
  return true
}
export const manualStop = true
