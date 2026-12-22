import { route } from '@/lib/http'
import { listSkills } from '@/lib/store'

export const GET = route({ can: ['tools', 'view'] }, x => listSkills(x.query.get('repo') || 'anthropics/skills'))
