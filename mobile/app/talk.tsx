import { Redirect } from 'expo-router'
import { useState } from 'react'
import { uuidv7 } from '../lib/api'

/** A new conversation that begins by listening. */
export default function Talk() {
  const [id] = useState(uuidv7)
  return <Redirect href={{ pathname: '/chat/[id]', params: { id, call: '1' } }} />
}
