import { requireNativeModule } from 'expo-modules-core'

export default requireNativeModule<{
  argon2(password: string, salt: Uint8Array): Promise<Uint8Array>
  fetch(url: string, method: string, headers: Record<string, string>, body: Uint8Array | null, timeout: number, max: number, loopback: boolean): Promise<{ status: number; headers: Record<string, string>; body: Uint8Array }>
  pdfText(data: Uint8Array): Promise<string>
  notify(title: string, text: string): void
  setBackground(on: boolean): void
  unrestricted(): boolean
  askUnrestricted(): boolean
  openMakerSettings(): boolean
}>('WakeelNative')
