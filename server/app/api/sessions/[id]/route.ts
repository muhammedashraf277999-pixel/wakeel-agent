import { revokeSession } from '@/lib/auth'
import { route } from '@/lib/http'

export const DELETE = route({ can: ['settings', 'update'] }, x => revokeSession(x.params.id, x.tenantId, x.userId, x.ip))
