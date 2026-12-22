import { vault } from '@/lib/crypto'
import { MAX_FILE, saveFile } from '@/lib/files'
import { HttpError, route } from '@/lib/http'

export const GET = route({ can: ['files', 'view'] }, x => x.tx(async c =>
  (await c.query('select id, original_name as name, mime, size_bytes as size, created_at from files order by id desc limit 200')).rows))

// Raw bytes with ?name=, which avoids buffering a multipart form. route() must not read the body here.
export const POST = async (req: Request, a: { params: Promise<Record<string, string>> }) => route({ can: ['files', 'create'] }, async x => {
  if (Number(req.headers.get('content-length') ?? Infinity) > MAX_FILE) throw new HttpError(413, 'الحد الأقصى 10 ميجا')
  const data = Buffer.from(await req.arrayBuffer())
  return x.tx(async c => {
    const f = await saveFile(c, await vault(c, x.tenantId), x, x.query.get('name') || 'file.txt', data)
      .catch(e => { throw (e as { code?: string }).code ? e : new HttpError(400, e.message) })
    await x.audit(c, 'file_uploaded', 'files', f.id)
    return f
  })
})(req, a)
