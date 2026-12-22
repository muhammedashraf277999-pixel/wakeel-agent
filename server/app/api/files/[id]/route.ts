import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { vault } from '@/lib/crypto'
import { env } from '@/lib/env'
import { loadFile } from '@/lib/files'
import { found, route } from '@/lib/http'

export const GET = route({ can: ['files', 'export'] }, x => x.tx(async c => {
  const f = found((await c.query('select * from files where id = $1', [x.params.id])).rows[0])
  const data = await loadFile(await vault(c, x.tenantId), f.storage_key)
  await x.audit(c, 'file_downloaded', 'files', f.id)
  return new Response(new Uint8Array(data), { headers: { 'content-type': f.mime, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.original_name)}` } })
}))
export const DELETE = route({ can: ['files', 'delete'] }, async x => {
  const key = await x.tx(async c => {
    const f = found((await c.query('delete from files where id = $1 returning storage_key', [x.params.id])).rows[0])
    await x.audit(c, 'file_deleted', 'files', x.params.id)
    return f.storage_key as string
  })
  await rm(join(env().FILES_DIR, key), { force: true })
})
