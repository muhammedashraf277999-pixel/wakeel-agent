export type Val = string | number | null | Uint8Array
export type Row = Record<string, any>
/** One SQLite connection. The file is encrypted with `key` (hex, 32 bytes) by SQLCipher. */
export interface RawDb { exec(sql: string): Promise<void>; run(sql: string, p: Val[]): Promise<number>; all(sql: string, p: Val[]): Promise<Row[]>; close(): Promise<void> }
export type Req = { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; timeout?: number; max?: number; /** Gets the answer in pieces while it arrives. The whole of it is still returned at the end. */ onText?: (piece: string) => void }
export type Res = { status: number; headers: Record<string, string>; body: Uint8Array }
export interface Platform {
  openDb(name: string, key: string): Promise<RawDb>
  deleteDb(name: string): Promise<void>
  /** Argon2id, 64 MiB, 3 passes, 32 byte output. */
  argon2(password: string, salt: Uint8Array): Promise<Uint8Array>
  random(n: number): Uint8Array
  /** Android Keystore on the phone, the system credential store on a computer. */
  /** The screens can ask for a fingerprint. Without it a locked room asks for the password. */
  finger?: boolean
  getSecret(k: string): Promise<string | null>
  setSecret(k: string, v: string): Promise<void>
  delSecret(k: string): Promise<void>
  /** Refuses private network addresses at the socket, redirects included. Only http://127.0.0.1 is allowed when `loopback` is set. */
  fetch(url: string, r: Req, loopback?: boolean): Promise<Res>
  /** The largest video or recording kept here, in bytes. */
  mediaMax: number
  /** Pages end with a form feed. */ pdfText(data: Uint8Array): Promise<string>
  /** `loud`: it has a minute of its own, so it comes over the screen with a sound. */
  notify(title: string, text: string, loud?: boolean): void
  /** Has the device wake this program at that time, null for never. Absent where the program never sleeps. */ wakeAt?(at: number | null): void
  /** Loads `html` in a hidden page with no network and no files, and gives the text that the promise in `script` ends with. */
  runPage?(html: string, script: string, /** How long it may take. */ seconds?: number, /** The page keeps what it stores for the next time. On a phone it always does. */ keep?: boolean): Promise<string>
  /** Part of a large public file, or all of it when the server does not cut. `total` is the size of the whole. */
  slice?(url: string, from: number, size: number): Promise<{ data: Uint8Array; total: number }>
  /** Says it in the device's own voice into a WAV recording. Null when no voice for its language is installed. */
  sayFile?(text: string, man: boolean): Promise<Uint8Array | null>
  /** Prints `html` on A4 pages. */
  pdf?(html: string): Promise<Uint8Array>
  /** An encrypted connection whose certificate is checked against `host`. */
  tls?(host: string, port: number): Promise<Wire>
  /** The devices on the same Wi-Fi. Only addresses inside private networks are reached or answered. */
  lan?: { name: string; addresses(): string[]; listen(port: number): Promise<{ accept(): Promise<Wire>; close(): void }>; connect(host: string, port: number, timeout: number): Promise<Wire> }
  /** The phone's own calendar, which Google Calendar syncs with. */
  calendar?: { ready(): boolean; read(from: number, to: number): Promise<{ title: string; at: number; end: number; allDay: boolean; place: string }[]>; add(title: string, note: string, at: number, end: number): Promise<void> }
  /** A folder the person picks. Paths are relative with `/`; the platform refuses links that lead outside. */
  folder?: { pick(): Promise<{ root: string; name: string } | null>; list(root: string): Promise<{ path: string; size: number; at: number }[]>; read(root: string, path: string, tail?: number): Promise<Uint8Array>; write(root: string, path: string, data: Uint8Array): Promise<void>; remove(root: string, path: string): Promise<void>; /** Null when it is not there. */ size(root: string, path: string): Promise<number | null>; /** Adds to the end of a file, or starts it over. */ append(root: string, path: string, data: Uint8Array, fresh: boolean): Promise<void> }
  /** Any picture the device opens (HEIC too), upright, light and as JPEG. */ photo?(data: Uint8Array): Promise<Uint8Array>
  /** Memory in bytes, where a model can run on the device itself. Absent on a phone. */
  memory?: number
  /** Whether the device has any connection right now. */
  online?(): Promise<boolean>
  /** Battery, memory, storage and connection, in words. */
  health?(): Promise<string>
  /** The home screen widget. */
  glance?(title: string, lines: string): void
  /** Using other apps on this phone. Absent on a computer. */
  phone?: Phone
}
/** `read` gives an empty array once the other side has closed. */
export interface Wire { write(b: Uint8Array): Promise<void>; read(): Promise<Uint8Array>; close(): Promise<void> }
export interface Phone {
  allow(apps: string[]): void
  ready(): boolean
  installed(): Promise<{ id: string; name: string }[]>
  open(app: string): Promise<string>
  screen(): Promise<string>
  about(item: number): Promise<{ app: string; label: string; hint: string }>
  act(kind: 'tap' | 'type' | 'up' | 'down' | 'back', item: number, text: string): Promise<string>
}
/** The phone is locked: the task waits for its owner to open it. */
export class LockedError extends Error {}
/** The person pressed stop while the agent was using an app. */
export class StoppedByUser extends Error {}
/** No answer came back at all, as opposed to an error answer. */
export class NetworkError extends Error {}
export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }
export const text = (b: Uint8Array) => new TextDecoder().decode(b)
export const bytes = (s: string) => new TextEncoder().encode(s)
export const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
export const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16))
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'خطأ غير معروف').slice(0, 1500)
