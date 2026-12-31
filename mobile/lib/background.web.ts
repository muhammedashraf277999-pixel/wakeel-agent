// The desktop app stays next to the clock and does this itself.
export const hasBackground = false
export const backgroundOn = async () => true
export const hasControl = false
export const hideRecents = async (_: boolean) => {}
export const holdSecret = () => () => {}
export const pickTime = async (_h: number, _m: number): Promise<string | null> => null
export const pickDate = async (_y: number, _m: number, _d: number): Promise<string | null> => null
export const unrestricted = () => true
export const canBeExact = () => true
export const askExact = () => {}
export type Hold = 'blocked' | 'off' | 'late' | null
export const alertHold = async (): Promise<Hold> => null
export const allowAlerts = async () => {}
export const askAlerts = async () => {}
export const openControlSettings = () => {}
export const restart = () => location.reload()
export const openAppInfo = () => {}
export const openMakerSettings = () => {}
export const startBackground = async () => {}
export const stopBackground = () => {}
export const changeBackground = async (_on: boolean) => {}
export const askForPermissions = async () => {}
export const askCalendar = async () => {}
export const askTile = () => false
export const openAssistant = () => false
