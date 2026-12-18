// POST /api/tryon (rewrite → /api/image-search?tryon=1)
// Shifokor o'z rasmini yuklaydi va forma unga "kiydiriladi".
//
// Maxfiylik:
//  - Rasm faqat shu so'rov davomida xotirada turadi. Bizning bazamiz yoki storage'ga yozilmaydi,
//    logga chiqarilmaydi. Javob qaytgach, o'chib ketadi.
//  - Kalit (TRYON_API_KEY) faqat serverda. Mijozga hech qachon yuborilmaydi.
//
// Provayder: fal.ai orqali FASHN Virtual Try-On v1.6 (natija uchun ~$0.075).
// TRYON_API_KEY qo'yilmaguncha 503 { code: 'not_configured' } qaytadi va hech narsa sarflanmaydi.
import { clientIp, readJson, requirePost, send } from './http.js'
import { requireUser } from './auth.js'

const ENDPOINT = process.env.TRYON_ENDPOINT || 'https://fal.run/fal-ai/fashn/tryon/v1.6'
const MAX_BYTES = 2 * 1024 * 1024
const DAILY_LIMIT = Number(process.env.TRYON_DAILY_LIMIT || 10)

// Har bir foydalanuvchi uchun kunlik cheklov (issiq instansiya ichida)
const usage = new Map()
function overLimit(key) {
  const day = new Date().toISOString().slice(0, 10)
  const cur = usage.get(key)
  const n = cur?.day === day ? cur.n + 1 : 1
  usage.set(key, { day, n })
  if (usage.size > 5000) for (const [k, v] of usage) if (v.day !== day) usage.delete(k)
  return n > DAILY_LIMIT
}

function garmentUrl(raw, req) {
  const s = String(raw || '').trim()
  if (!s || s.length > 2000) return null
  if (s.startsWith('/') && !s.startsWith('//')) {
    const origin = process.env.PUBLIC_SITE_URL || `https://${req.headers.host}`
    return origin.replace(/\/$/, '') + s
  }
  try {
    const u = new URL(s)
    return u.protocol === 'https:' ? u.toString() : null
  } catch { return null }
}

export async function handleTryon(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!requirePost(req, res)) return
  let user
  try { user = await requireUser(req) } catch (e) { return send(res, 401, { ok: false, error: e.message, code: 'auth' }) }
  const key = process.env.TRYON_API_KEY
  if (!key) return send(res, 503, { ok: false, code: 'not_configured', error: 'Kiyib ko‘rish tez orada ishga tushadi' })
  if (overLimit(`u:${user.id}`) || overLimit(`ip:${clientIp(req) || 'unknown'}`)) {
    return send(res, 429, { ok: false, code: 'limit', error: 'Bugungi urinishlar tugadi. Ertaga qayta urinib ko‘ring.' })
  }

  let body
  try { body = await readJson(req) } catch { return send(res, 400, { ok: false, error: 'Noto‘g‘ri so‘rov' }) }
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.person || ''))
  if (!m) return send(res, 400, { ok: false, error: 'Rasm formati noto‘g‘ri (JPEG, PNG yoki WEBP)' })
  const size = Math.floor(m[2].length * 0.75)
  if (size < 5000) return send(res, 400, { ok: false, error: 'Rasm juda kichik' })
  if (size > MAX_BYTES) return send(res, 413, { ok: false, error: 'Rasm juda katta (2 MB dan oshmasin)' })
  const garment = garmentUrl(body?.garment, req)
  if (!garment) return send(res, 400, { ok: false, error: 'Forma rasmi topilmadi' })

  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_image: body.person,
        garment_image: garment,
        category: 'auto',
        mode: 'balanced',
        output_format: 'jpeg',
      }),
      signal: AbortSignal.timeout(55_000),
    })
    const data = await r.json().catch(() => ({}))
    const image = data?.images?.[0]?.url || data?.image?.url
    if (!r.ok || !image) {
      // Provayder xatosini logga yozamiz (rasm yoki kalitsiz), shunda Vercel logida sababi ko'rinadi.
      const detail = String(data?.detail?.[0]?.msg || data?.detail || data?.error || data?.message || '').slice(0, 300)
      console.error('tryon provider', r.status, detail)
      if (r.status === 401 || r.status === 403) {
        // Kalit noto'g'ri, bekor qilingan yoki hisobda mablag' tugagan: foydalanuvchi aybi emas.
        return send(res, 503, { ok: false, code: 'provider_unavailable', error: 'Kiyib ko‘rish vaqtincha ishlamayapti. Keyinroq urinib ko‘ring.' })
      }
      return send(res, 502, { ok: false, error: 'Rasmni tayyorlab bo‘lmadi. Boshqa rasm bilan urinib ko‘ring.' })
    }
    return send(res, 200, { ok: true, image })
  } catch (e) {
    console.error('tryon', e?.name)
    return send(res, 504, { ok: false, error: 'Javob kechikdi. Qayta urinib ko‘ring.' })
  }
}
