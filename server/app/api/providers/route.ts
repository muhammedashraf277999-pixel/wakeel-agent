import { v7 } from 'uuid'
import { z } from 'zod'
import { vault } from '@/lib/crypto'
import { HttpError, route } from '@/lib/http'
import { chat } from '@/lib/llm'
import { isTrustedLlm } from '@/lib/net'

export const GET = route({ can: ['settings', 'view'] }, x => x.tx(async c => (await c.query(
  'select id, name, base_url, default_model from model_providers where is_enabled order by id')).rows))

const body = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(80), baseUrl: z.url().max(300),
  apiKey: z.string().trim().max(500).optional(), model: z.string().trim().min(1).max(200),
}).strict()
export const POST = route({ can: ['settings', 'update'], body }, async x => {
  const b = x.body
  if (!b.baseUrl.startsWith('https://') && !isTrustedLlm(b.baseUrl)) throw new HttpError(400, 'العنوان لازم يبدأ بـ https')
  const apiKey = b.apiKey || await x.tx(async c => {
    const old = (await c.query('select api_key_enc, base_url from model_providers where id = $1', [b.id])).rows[0]
    // A saved key is only reused at the address it was saved for.
    if (!old || new URL(old.base_url).origin !== new URL(b.baseUrl).origin) throw new HttpError(400, 'اكتب المفتاح')
    return (await vault(c, x.tenantId)).open(old.api_key_enc, 'provider.key')
  })
  const r = await chat([{ baseUrl: b.baseUrl, apiKey, model: b.model }], [{ role: 'user', content: 'Reply with: ok' }], [], 300)
    .catch(e => { throw new HttpError(502, `الاتصال بالنموذج فشل: ${e instanceof Error ? e.message.slice(0, 150) : ''}`) })
  return x.tx(async c => {
    const v = await vault(c, x.tenantId)
    await c.query(
      `insert into model_providers (id, tenant_id, name, base_url, api_key_enc, default_model) values ($1,$2,$3,$4,$5,$6)
       on conflict (id) do update set name = excluded.name, base_url = excluded.base_url, api_key_enc = excluded.api_key_enc, default_model = excluded.default_model, is_enabled = true`,
      [b.id, x.tenantId, b.name, b.baseUrl, v.seal(apiKey, 'provider.key'), b.model])
    if (!(await c.query('select 1 from agents limit 1')).rowCount) await c.query(
      'insert into agents (id, tenant_id, created_by, name, instructions_enc, provider_id) values ($1,$2,$3,$4,$5,$6)',
      [v7(), x.tenantId, x.userId, 'وكيلي', v.seal('نفّذ المطلوب بدقة، ورتّب النتيجة في نقاط قصيرة وواضحة.', 'agent.instructions'), b.id])
    await x.audit(c, 'provider_saved', 'model_providers', b.id)
    return { model: r.model }
  })
})
