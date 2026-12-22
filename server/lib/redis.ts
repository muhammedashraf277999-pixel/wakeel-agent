import Redis from 'ioredis'
import { env } from './env'

let client: Redis | undefined
export const redis = () => (client ??= new Redis(env().REDIS_URL, { maxRetriesPerRequest: 2 }))

/** Returns false once `key` was hit more than `max` times in the window. */
export async function allow(key: string, max: number, seconds: number) {
  const r = await redis().multi().incr(`rl:${key}`).expire(`rl:${key}`, seconds, 'NX').exec()
  return Number(r![0][1]) <= max
}
