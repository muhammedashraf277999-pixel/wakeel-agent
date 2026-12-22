export type Val = string | number | null | Uint8Array
export type Row = Record<string, any>
/** One SQLite connection. The file is encrypted with `key` (hex, 32 bytes) by SQLCipher. */
export interface RawDb { exec(sql: string): Promise<void>; run(sql: string, p: Val[]): Promise<number>; all(sql: string, p: Val[]): Promise<Row[]>; close(): Promise<void> }
export type Req = { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; timeout?: number; max?: number }
export type Res = { status: number; headers: Record<string, string>; body: Uint8Array }
export interface Platform {
  openDb(name: string, key: string): Promise<RawDb>
  deleteDb(name: string): Promise<void>
  /** Argon2id, 64 MiB, 3 passes, 32 byte output. */
  argon2(password: string, salt: Uint8Array): Promise<Uint8Array>
  random(n: number): Uint8Array
  /** Android Keystore on the phone, the system credential store on a computer. */
  getSecret(k: string): Promise<string | null>
  setSecret(k: string, v: string): Promise<void>
  delSecret(k: string): Promise<void>
  /** Refuses private network addresses at the socket, redirects included. Only http://127.0.0.1 is allowed when `loopback` is set. */
  fetch(url: string, r: Req, loopback?: boolean): Promise<Res>
  pdfText(data: Uint8Array): Promise<string>
  notify(title: string, text: string): void
}
/** No answer came back at all, as opposed to an error answer. */
export class NetworkError extends Error {}
export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }
export const text = (b: Uint8Array) => new TextDecoder().decode(b)
export const bytes = (s: string) => new TextEncoder().encode(s)
export const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
export const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16))
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'خطأ غير معروف').slice(0, 1500)
