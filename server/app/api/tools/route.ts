import { z } from 'zod'
import { vault } from '@/lib/crypto'
import { route } from '@/lib/http'
import { source, verified } from '@/lib/install'

export const GET = route({ can: ['tools', 'view'] }, x => x.tx(async c => (await c.query(
  `select i.id, i.source, i.ref, i.pinned_version, i.is_enabled, i.manifest->>'title' as title, i.manifest->>'description' as description,
     (select jsonb_agg(t->>'name') from jsonb_array_elements(i.manifest->'tools') t) as tools,
     coalesce((select max(mode) from agent_tools a where a.tool_id = i.id), 'ask') as mode
   from tool_installs i order by i.id desc`)).rows))

const body = z.object({ id: z.uuid(), hash: z.string().length(64), item: source }).strict()
export const POST = route({ can: ['tools', 'create'], body }, async x => {
  const { item, id } = x.body
  const { manifest, hash } = await verified(item, x.body.hash)
  const skill = item.source === 'skill'
  await x.tx(async c => {
    const v = await vault(c, x.tenantId)
    const ref = skill ? `${item.repo}:${item.path}` : item.ref
    // Installing again replaces the version and returns the tool to "ask me first".
    const { rows: [r] } = await c.query(
      `insert into tool_installs (id, tenant_id, source, ref, pinned_version, manifest_hash, manifest, endpoint, credentials_enc, installed_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (tenant_id, source, ref) do update set pinned_version = excluded.pinned_version,
         manifest_hash = excluded.manifest_hash, manifest = excluded.manifest, endpoint = excluded.endpoint, credentials_enc = excluded.credentials_enc, is_enabled = true returning id`,
      [id, x.tenantId, item.source, ref, skill ? item.sha : item.version, hash, manifest, skill ? null : item.url,
        !skill && Object.keys(item.headers).length ? v.seal(JSON.stringify(item.headers), 'tool.credentials') : null, x.userId])
    await c.query('delete from agent_tools where tool_id = $1', [r.id])
    await x.audit(c, 'tool_installed', 'tool_installs', r.id, { ref })
  })
})
