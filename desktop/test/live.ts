// The real internet, with the code the app ships: search in Arabic and English, then read what was found.
import assert from 'node:assert/strict'
import { text } from '../../mobile/engine/platform'
import { pageText, searchWeb, UA } from '../../mobile/engine/web'
import { guardedFetch } from '../platform'

let bad = 0
for (const q of process.argv.slice(2).length ? process.argv.slice(2) : ['سعر الدولار في مصر اليوم', 'best laptop 2026 review', 'طريقة عمل الكشري', 'electron release notes']) {
  const out = await searchWeb({ fetch: guardedFetch } as never, q, undefined, []).catch(e => { bad++; return `ERR ${e.message}` }), urls = [...out.matchAll(/^https?:\/\/\S+$/gm)].map(m => m[0])
  console.log(`## ${q}: ${urls.length} results\n${out.slice(0, 500)}`)
  let read = 0
  for (const u of urls.slice(0, 4)) await guardedFetch(u.replace(/^http:/, 'https:'), { headers: UA }).then(r => { const t = r.status === 200 && r.headers['content-type']?.includes('html') ? pageText(text(r.body)) : ''; if (t) read++; console.log(`  ${r.status} ${t.length} ${u.slice(0, 80)} :: ${t.slice(0, 160).replace(/\s+/g, ' ')}`) }).catch(e => console.log(`  ERR ${e.message} ${u.slice(0, 80)}`))
  if (!read) bad++
}
assert.equal(bad, 0)
