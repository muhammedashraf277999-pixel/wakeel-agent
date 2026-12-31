import { requireNativeModule } from 'expo-modules-core'

export type Picked = { uri: string; name: string; size: number; mime: string }
export default requireNativeModule<{
  /** The gallery for pictures, the file window for the rest. Null when closed without choosing; anything that goes wrong is an error with its reason. */
  pick(kind: 'photo' | 'media' | 'file', many: boolean): Promise<Picked[] | null>
  readPicked(uri: string, max: number): Promise<Uint8Array>
  /** Any picture the phone can open, as a light JPEG. */
  photoPicked(uri: string): Promise<Uint8Array>
  /** The sound of a long video and frames with their times on one picture. `sound` is null when none can be read. */
  lightClip(uri: string): Promise<{ sound: Uint8Array | null; sheet: Uint8Array | null }>
  argon2(password: string, salt: Uint8Array): Promise<Uint8Array>
  fetch(url: string, method: string, headers: Record<string, string>, body: Uint8Array | null, timeout: number, max: number, loopback: boolean): Promise<{ status: number; headers: Record<string, string>; body: Uint8Array }>
  /** POST that also sends the answer as `said` events, line by line, while it arrives. */
  fetchLive(id: number, url: string, headers: Record<string, string>, body: Uint8Array, timeout: number, max: number, loopback: boolean): Promise<{ status: number; headers: Record<string, string>; body: Uint8Array }>
  addListener(name: 'said', on: (e: { id: number; text: string }) => void): void
  addListener(name: 'shared', on: () => void): { remove(): void }
  pdfText(data: Uint8Array): Promise<string>
  runPage(html: string, script: string, seconds: number): Promise<string>
  /** WAV of the phone's own voice, or null when it has none for the language. */
  sayFile(text: string, man: boolean): Promise<Uint8Array | null>
  /** Opens the phone's recorder or camera. Null when closed without recording. */
  record(video: boolean): Promise<Uint8Array | null>
  /** Plays a video in the phone's player. False when there is none. */
  watch(data: Uint8Array): Promise<boolean>
  pdf(html: string): Promise<Uint8Array>
  wireOpen(host: string, port: number): Promise<number>
  wireWrite(id: number, data: Uint8Array): Promise<void>
  wireRead(id: number): Promise<Uint8Array>
  wireClose(id: number): Promise<void>
  lanAddresses(): string[]
  deviceName(): string
  lanConnect(host: string, port: number, timeout: number): Promise<number>
  lanListen(port: number): Promise<number>
  lanAccept(id: number): Promise<number>
  lanShut(id: number): void
  calendarReady(): boolean
  calendarRead(from: number, to: number): Promise<{ title: string; at: number; end: number; allDay: boolean; place: string }[]>
  calendarAdd(title: string, note: string, at: number, end: number): Promise<void>
  health(): Promise<string>
  speak(text: string, other: string): Promise<boolean>
  /** Plays a WAV recording. False when the phone could not. */
  play(sound: Uint8Array): Promise<boolean>
  speaking(): boolean
  takeShared(): Promise<{ text: string; name: string | null; mime: string | null; data: Uint8Array | null; sheet?: Uint8Array | null; error: 'refused' | 'big' | 'read' | null } | null>
  stopSpeaking(): void
  widget(title: string, lines: string): void
  takePhoto(): Promise<Uint8Array | null>
  shrinkPhoto(data: Uint8Array): Promise<Uint8Array>
  listen(language: string): Promise<string | null>
  allowApps(apps: string[]): void
  /** False in the store version, which has no way to use other apps. */
  hasControl(): boolean
  canControl(): boolean
  installedApps(): Promise<{ id: string; name: string }[]>
  openApp(app: string): Promise<string>
  readScreen(): Promise<string>
  aboutItem(item: number): Promise<{ app: string; label: string; hint: string }>
  act(kind: 'tap' | 'type' | 'up' | 'down' | 'back', item: number, text: string): Promise<string>
  openControlSettings(): boolean
  openAppInfo(): boolean
  restart(): void
  /** The phone's own clock. Null when closed without choosing. */
  pickTime(hour: number, minute: number): Promise<string | null>
  pickDate(year: number, month: number, day: number): Promise<string | null>
  hideScreen(on: boolean): Promise<void>
  hideRecents(on: boolean): Promise<void>
  copy(text: string): void
  stayAwake?(on: boolean): Promise<void>
  notify(title: string, text: string, loud?: boolean): void
  canNotify(): boolean
  /** Opens a file of the shared folder in another app. False when no app reads it. */
  view(name: string, mime: string): boolean
  wakeAt(at: number | null): void
  /** Whether Android lets reminders come at their very minute. */
  /** Asks the person to add the button of the pulled-down bar. False where the phone cannot ask. */
  askTile(): boolean
  openAssistant(): boolean
  canBeExact(): boolean
  askExact(): boolean
  setBackground(on: boolean): void
  unrestricted(): boolean
  askUnrestricted(): boolean
  openMakerSettings(): boolean
}>('WakeelNative')
