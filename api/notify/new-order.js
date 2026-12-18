// POST /api/notify/new-order { ids: [seller_order uuid] } — called by the buyer right after
// buyer_create_order. For each order that belongs to this buyer, sends the seller a Telegram
// message (profiles.telegram_id, or seller_settings.tg_chat_id from 0029) unless the seller turned
// off notify.yangi_buyurtma. Each order is notified at most once (seller_orders.tg_notified_at, 0029).
import { adminClient } from '../_lib/supabaseAdmin.js'
import { readJson, requirePost, send, sendError } from '../_lib/http.js'
import { sendTelegram } from '../_lib/telegram.js'

const SITE = (process.env.PUBLIC_SITE_URL || 'https://stomahub.uz').replace(/\/$/, '')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const som = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} so‘m`

export function orderText(o, items = []) {
  const lines = items.slice(0, 10).map((i) => {
    const v = i.variant_label || i.variant
    return `• ${i.name}${v ? ` (${v})` : ''} × ${i.qty} — ${som(Number(i.price) * Number(i.qty))}${i.note ? `\n   ${i.note}` : ''}${i.logo_path ? '\n   📎 Logo fayli biriktirilgan — kabinetdagi buyurtmadan yuklab oling' : ''}`
  })
  const total = Math.max(0, Number(o.subtotal || 0) - Number(o.discount_amount || 0)) + Number(o.delivery_fee || 0)
  return [
    `🛒 Yangi buyurtma ${o.code || ''}`.trim(),
    `Xaridor: ${o.customer_name || '—'}${o.customer_phone ? `, ${o.customer_phone}` : ''}`,
    o.delivery_method === 'olib_ketish' ? 'Olib ketish' : `Manzil: ${[o.city, o.address].filter(Boolean).join(', ') || '—'}`,
    ...lines,
    `Jami: ${som(total)} · To‘lov: ${String(o.payment_method || 'cash').toUpperCase()}`,
    `${SITE}/sotuvchi/buyurtmalar`,
  ].join('\n')
}

export default async function handler(req, res) {
  if (!requirePost(req, res)) return
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    if (!token) return send(res, 401, { ok: false, error: 'Kirish talab qilinadi' })
    const db = adminClient()
    const { data: auth } = await db.auth.getUser(token)
    if (!auth?.user) return send(res, 401, { ok: false, error: 'Sessiya yaroqsiz' })
    const { ids } = await readJson(req)
    const list = (Array.isArray(ids) ? ids : []).filter((x) => UUID.test(String(x))).slice(0, 20)
    if (!list.length) return send(res, 400, { ok: false, error: 'Buyurtma topilmadi' })
    if (!process.env.TELEGRAM_BOT_TOKEN) return send(res, 200, { ok: true, telegram: 'not_configured' })

    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
    const { data: orders } = await db.from('seller_orders').select('*, seller_order_items(*)')
      .in('id', list).eq('buyer_id', auth.user.id).gte('created_at', since)
    const out = []
    for (const o of orders || []) {
      if (o.tg_notified_at) { out.push({ id: o.id, telegram: 'already' }); continue }
      // Bir buyurtma ikki marta xabar bermasligi uchun avval qatorni egallaymiz
      const tracked = 'tg_notified_at' in o
      if (tracked) {
        const { data: claimed } = await db.from('seller_orders').update({ tg_notified_at: new Date().toISOString() })
          .eq('id', o.id).is('tg_notified_at', null).select('id')
        if (!claimed?.length) { out.push({ id: o.id, telegram: 'already' }); continue }
      }
      const release = () => tracked ? db.from('seller_orders').update({ tg_notified_at: null }).eq('id', o.id) : null
      const [{ data: prof }, { data: st }] = await Promise.all([
        db.from('profiles').select('telegram_id').eq('id', o.seller_id).maybeSingle(),
        db.from('seller_settings').select('*').eq('seller_id', o.seller_id).maybeSingle(),
      ])
      if (st?.notify && st.notify.yangi_buyurtma === false) { await release(); out.push({ id: o.id, telegram: 'off' }); continue }
      const chat = st?.tg_chat_id || prof?.telegram_id
      if (!chat) { await release(); out.push({ id: o.id, telegram: 'no_chat' }); continue }
      try {
        // Variant SKU o‘rniga o‘qiladigan nom (masalan «M · To‘q ko‘k»)
        const items = o.seller_order_items || []
        const pids = [...new Set(items.filter((i) => i.variant && i.product_id).map((i) => i.product_id))]
        if (pids.length) {
          const { data: prods } = await db.from('seller_products').select('id, variants').in('id', pids)
          for (const i of items) {
            const v = (prods || []).find((p) => p.id === i.product_id)?.variants?.find?.((x) => x?.sku === i.variant)
            if (v?.label) i.variant_label = v.label
          }
        }
        await sendTelegram(chat, orderText(o, items))
        out.push({ id: o.id, telegram: 'sent' })
      } catch (e) {
        await release()
        console.error('new-order notify', e?.message)
        out.push({ id: o.id, telegram: 'failed' })
      }
    }
    send(res, 200, { ok: true, results: out })
  } catch (e) {
    sendError(res, e, 'Xabar yuborilmadi')
  }
}
