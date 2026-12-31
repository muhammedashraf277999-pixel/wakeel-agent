import { router } from 'expo-router'
import { api, uuidv7 } from './api'

/** Opens a new chat that starts with this message. `brief` stays in force for the whole chat; `call` starts it by voice in that language. */
export async function startChat(text: string, title?: string, more: { brief?: string; call?: string; /** Goes on by voice in the person's own language. */ talk?: boolean; /** The person's own words, not a filled form. A big one is then planned with them first. */ typed?: boolean; space?: string; images?: string[]; mode?: 'assistant' | 'teacher' } = {}) {
  const chat = uuidv7()
  await api('POST', `/chats/${chat}`, { id: uuidv7(), title: title?.slice(0, 200), text: text.slice(0, 20_000), ...(more.talk ? { spoken: true } : more.typed ? { typed: true } : {}), ...(more.brief ? { brief: more.brief } : {}), ...(more.space ? { space: more.space } : {}), ...(more.images?.length ? { images: more.images } : {}), ...(more.mode ? { mode: more.mode } : {}) })
  router.push({ pathname: '/chat/[id]', params: { id: chat, ...(more.call ? { voice: more.call, call: '1' } : more.talk ? { call: '1' } : {}) } })
}
