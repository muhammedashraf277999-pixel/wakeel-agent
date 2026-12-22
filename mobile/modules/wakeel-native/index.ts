import { requireNativeModule } from 'expo-modules-core'

export default requireNativeModule<{
  argon2(password: string, salt: Uint8Array): Promise<Uint8Array>
  fetch(url: string, method: string, headers: Record<string, string>, body: Uint8Array | null, timeout: number, max: number, loopback: boolean): Promise<{ status: number; headers: Record<string, string>; body: Uint8Array }>
  pdfText(data: Uint8Array): Promise<string>
  allowApps(apps: string[]): void
  canControl(): boolean
  installedApps(): Promise<{ id: string; name: string }[]>
  openApp(app: string): Promise<string>
  readScreen(): Promise<string>
  aboutItem(item: number): Promise<{ app: string; label: string; hint: string }>
  act(kind: 'tap' | 'type' | 'up' | 'down' | 'back', item: number, text: string): Promise<string>
  openControlSettings(): boolean
  openAppInfo(): boolean
  notify(title: string, text: string): void
  setBackground(on: boolean): void
  unrestricted(): boolean
  askUnrestricted(): boolean
  openMakerSettings(): boolean
}>('WakeelNative')
