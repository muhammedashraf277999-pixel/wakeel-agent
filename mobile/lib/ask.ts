import { router } from 'expo-router'
import { api, uuidv7 } from './api'

/** Opens a new chat that starts with this message. */
export async function startChat(text: string, title?: string) {
  const chat = uuidv7()
  await api('POST', `/chats/${chat}`, { id: uuidv7(), title: title?.slice(0, 200), text: text.slice(0, 20_000) })
  router.push(`/chat/${chat}`)
}
