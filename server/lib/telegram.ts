import { env } from './env'

export const telegramOn = () => !!env().TELEGRAM_BOT_TOKEN
export async function tg<T = unknown>(method: string, body: object | FormData = {}, timeout = 20_000): Promise<T> {
  const form = body instanceof FormData
  let r: Response
  try {
    r = await fetch(`${env().TELEGRAM_API}/bot${env().TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', body: form ? body : JSON.stringify(body),
      headers: form ? undefined : { 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeout),
    })
  } catch { throw new Error(`telegram ${method}: network`) } // the original error would carry the bot token in its URL
  const j = await r.json().catch(() => ({})) as { ok?: boolean; result: T; description?: string }
  if (!j.ok) throw new Error(`telegram ${method}: ${r.status} ${j.description ?? ''}`)
  return j.result
}
export async function sendText(chat: string, text: string, extra: object = {}) {
  const chars = [...text]
  for (let i = 0; i < chars.length; i += 3500)
    await tg('sendMessage', { chat_id: chat, text: chars.slice(i, i + 3500).join(''), link_preview_options: { is_disabled: true }, ...(i + 3500 >= chars.length ? extra : {}) })
}
export function sendFile(chat: string, name: string, data: Buffer) {
  const f = new FormData()
  f.set('chat_id', chat)
  f.set('document', new Blob([new Uint8Array(data)]), name)
  return tg('sendDocument', f, 60_000)
}
let botName: string | undefined
export const getBotName = async () => (botName ??= (await tg<{ username: string }>('getMe')).username)
