import { createHash } from 'node:crypto'
import { audit } from '../lib/auth'
import { lookupHash, sha256, vault } from '../lib/crypto'
import { withoutTenant, withTenant } from '../lib/db'
import { loadFile } from '../lib/files'
import { HttpError } from '../lib/http'
import { allow, redis } from '../lib/redis'
import { createTask, decideStep } from '../lib/tasks'
import { sendFile, sendText, tg } from '../lib/telegram'

export async function deliverDue() {
  const due = await withoutTenant(async c => (await c.query('select * from claim_deliveries(10)')).rows)
  for (const d of due) {
    const job = await withTenant(d.tenant_id, async c => {
      const v = await vault(c, d.tenant_id)
      const r = (await c.query(
        `select d.attempts, r.id as run_id, r.status, r.result_enc, r.error, t.title_enc, ch.address_enc from deliveries d
         join task_runs r on r.id = d.run_id join tasks t on t.id = r.task_id join channels ch on ch.id = d.channel_id where d.id = $1`, [d.delivery_id])).rows[0]
      const files = (await c.query('select storage_key, original_name from files where run_id = $1 order by id', [r.run_id])).rows
      r.title = v.open(r.title_enc, 'task.title')
      return { v, files, attempts: r.attempts, chat: v.open(r.address_enc, 'channel.address'),
        text: r.status === 'done' ? `✅ ${r.title}\n\n${v.open(r.result_enc, 'run.result')}` : `⚠️ ${r.title}\n\nتعذر التنفيذ: ${r.error ?? ''}` }
    })
    let error: string | null = null
    try {
      await sendText(job.chat, job.text)
      for (const f of job.files) await sendFile(job.chat, f.original_name, await loadFile(job.v, f.storage_key))
    } catch (e) { error = e instanceof Error ? e.message.slice(0, 300) : 'unknown' }
    await withTenant(d.tenant_id, c => c.query(
      "update deliveries set status = $2, last_error = $3, sent_at = case when $2 = 'sent' then now() end where id = $1",
      [d.delivery_id, error ? (job.attempts >= 5 ? 'failed' : 'pending') : 'sent', error]))
  }
}

type Update = {
  update_id: number
  message?: { text?: string; chat: { id: number; type: string } }
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: { id: number; type: string } } }
}
let offset = 0
export async function pollTelegram() {
  const updates = await tg<Update[]>('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, 35_000)
  for (const u of updates) {
    await handle(u).catch(e => console.error('telegram update:', e instanceof Error ? e.message : 'unknown'))
    offset = u.update_id + 1
  }
}

async function handle(u: Update) {
  const chat = (u.message ?? u.callback_query?.message)?.chat
  if (!chat || chat.type !== 'private') return
  const chatId = String(chat.id)
  if (!(await allow(`tg:${chatId}`, 30, 60))) return
  const text = u.message?.text?.trim()

  const token = text?.match(/^\/start ([\w-]{20,64})$/)?.[1]
  if (token) return link(chatId, token)

  const hit = await withoutTenant(async c => (await c.query('select * from resolve_webhook($1)', [lookupHash(`tg:${chatId}`)])).rows[0])
  if (!hit) return void await sendText(chatId, 'البوت ده خاص. لو أنت صاحبه، افتح التطبيق واختار: الإعدادات ثم ربط تيليجرام.')
  const say = (t: string) => sendText(chatId, t)

  await withTenant(hit.tenant_id, async c => {
    const m = (await c.query(
      `select m.user_id from channels ch join memberships m on m.user_id = ch.user_id and m.status = 'ACTIVE' where ch.id = $1`, [hit.channel_id])).rows[0]
    if (!m) return
    const who = { tenantId: hit.tenant_id as string, userId: m.user_id as string }
    const cb = u.callback_query
    if (cb) {
      const [, act, step] = cb.data?.match(/^(ap|no):([0-9a-f-]{36})$/) ?? []
      if (!step) return
      await decideStep(c, who.userId, step, act === 'ap')
      await audit(c, { ...who, action: act === 'ap' ? 'tool_approved' : 'tool_rejected', entity: 'run_steps', entityId: step })
      return () => tg('editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message!.message_id, reply_markup: { inline_keyboard: [[{ text: act === 'ap' ? 'تمت الموافقة ✅' : 'تم الرفض ❌', callback_data: 'x' }]] } })
    }
    if (!text) return () => say('ابعتلي المهمة مكتوبة.')
    if (text === '/start' || text === '/help') return () => say('اكتب المهمة عادي وهنفذها، مثلاً: "كل يوم الساعة 8 الصبح ابعتلي ملخص أخبار التكنولوجيا".\n/tasks يعرض مهامك المفتوحة.')
    if (text === '/tasks') {
      const { rows } = await c.query("select title_enc, status, next_run_at, timezone from tasks where deleted_at is null and status in ('queued','scheduled','running','waiting_approval') order by next_run_at limit 30")
      const v = await vault(c, who.tenantId)
      return () => say(rows.map(t => `• ${v.open(t.title_enc, 'task.title')}${t.status === 'scheduled' ? ` (${new Date(t.next_run_at).toLocaleString('ar-EG', { timeZone: t.timezone, dateStyle: 'medium', timeStyle: 'short' })})` : ''}`).join('\n') || 'مفيش مهام مفتوحة.')
    }
    // Same update delivered twice gives the same id, so the task is created once.
    const h = createHash('sha256').update(`tg:${chatId}:${u.update_id}`).digest('hex')
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
    await createTask(c, who, { prompt: text.slice(0, 20_000), priority: 1, telegram: true }, { id })
    return () => tg('sendChatAction', { chat_id: chatId, action: 'typing' })
  }).then(after => after?.()).catch(async e => {
    if (e instanceof HttpError) await say(e.message)
    else throw e
  }).finally(() => u.callback_query && tg('answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => {}))
}

async function link(chatId: string, token: string) {
  const raw = await redis().getdel(`tglink:${sha256(token).toString('hex')}`)
  if (!raw) return void await sendText(chatId, 'رابط الربط انتهى. اعمل رابط جديد من التطبيق.')
  const { tenantId, userId, channelId } = JSON.parse(raw)
  try {
    await withTenant(tenantId, async c => {
      const v = await vault(c, tenantId)
      await c.query("delete from channels where user_id = $1 and kind = 'telegram'", [userId])
      await c.query("insert into channels (id, tenant_id, user_id, kind, address_enc, webhook_hash, verified_at) values ($1,$2,$3,'telegram',$4,$5,now())",
        [channelId, tenantId, userId, v.seal(chatId, 'channel.address'), lookupHash(`tg:${chatId}`)])
      // Open tasks that were created before linking report here too.
      await c.query(`insert into task_channels (tenant_id, task_id, channel_id) select tenant_id, id, $2 from tasks
        where created_by = $1 and deleted_at is null and status in ('queued','scheduled','running','waiting_approval')`, [userId, channelId])
      await audit(c, { tenantId, userId, action: 'telegram_linked', entity: 'channels', entityId: channelId })
    })
  } catch (e) {
    if ((e as { code?: string }).code !== '23505') throw e
    return void await sendText(chatId, 'المحادثة دي مربوطة بحساب تاني.')
  }
  await sendText(chatId, 'تم الربط ✅ ابعتلي أي مهمة هنا وهرد عليك بالنتيجة.')
}
