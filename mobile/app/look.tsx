import { Redirect } from 'expo-router'
import { useState } from 'react'
import { uuidv7 } from '../lib/api'

/** A picture first, then the question about it, in a new chat. */
export default function Look() { const [id] = useState(uuidv7); return <Redirect href={{ pathname: '/chat/[id]', params: { id, camera: '1' } }} /> }
