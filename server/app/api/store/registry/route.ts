import { route } from '@/lib/http'
import { searchRegistry } from '@/lib/store'

export const GET = route({ can: ['tools', 'view'] }, x => searchRegistry((x.query.get('q') ?? '').slice(0, 100)))
