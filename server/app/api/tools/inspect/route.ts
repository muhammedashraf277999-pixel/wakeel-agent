import { route } from '@/lib/http'
import { inspect, source } from '@/lib/install'

export const POST = route({ can: ['tools', 'create'], body: source }, async x => {
  const r = await inspect(x.body)
  return { ...r.manifest, hash: r.hash.toString('hex') }
})
