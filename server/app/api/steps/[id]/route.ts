import { z } from 'zod'
import { route } from '@/lib/http'
import { decideStep } from '@/lib/tasks'

export const POST = route({ can: ['tasks', 'update'], body: z.object({ approve: z.boolean() }).strict() }, x => x.tx(async c => {
  await decideStep(c, x.userId, x.params.id, x.body.approve)
  await x.audit(c, x.body.approve ? 'tool_approved' : 'tool_rejected', 'run_steps', x.params.id)
}))
