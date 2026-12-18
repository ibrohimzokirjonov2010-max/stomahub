import { timingSafeEqual } from 'node:crypto'
import { adminClient } from '../_lib/supabaseAdmin.js'
import { readJson, send } from '../_lib/http.js'
import { normalizePhone } from '../_lib/phone.js'
import { sendTelegram } from '../_lib/telegram.js'

const CONTACT_KEYBOARD = {
  reply_markup: {
    keyboard: [[{ text: 'Telefon raqamni ulashish', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
}

function sameSecret(a, b) {
  const x = Buffer.from(String(a || ''))
  const y = Buffer.from(String(b || ''))
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    send(res, 200, { ok: true })
    return
  }
  // Maxfiy kalitsiz webhook ochiq bo‘lib qolmasin: soxta "kontakt" yuborib birovning raqamini o‘ziga ulash mumkin edi.
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!secret) {
    send(res, 503, { ok: false })
    return
  }
  if (!sameSecret(req.headers['x-telegram-bot-api-secret-token'], secret)) {
    send(res, 401, { ok: false })
    return
  }
  try {
    const update = await readJson(req)
    const message = update.message || update.edited_message
    if (!message?.chat?.id) {
      send(res, 200, { ok: true })
      return
    }
    const text = String(message.text || '')
    if (text.startsWith('/start')) {
      await sendTelegram(
        message.chat.id,
        'StomaHub botiga xush kelibsiz. Telefon orqali kirish kodi shu yerga keladi. Raqamingizni ulash uchun pastdagi tugmani bosing.',
        CONTACT_KEYBOARD,
      )
      send(res, 200, { ok: true })
      return
    }
    if (message.contact?.phone_number) {
      // Faqat o‘z kontaktini ulash mumkin: Telegram boshqa odamning kontakt kartasini ham yuborishga ruxsat beradi.
      const senderId = message.from?.id
      if (!senderId || !message.contact.user_id || String(message.contact.user_id) !== String(senderId)) {
        await sendTelegram(message.chat.id, 'Faqat o‘zingizning raqamingizni pastdagi tugma orqali ulashing.', CONTACT_KEYBOARD)
        send(res, 200, { ok: true })
        return
      }
      const phone = normalizePhone(message.contact.phone_number)
      if (!phone) {
        await sendTelegram(message.chat.id, 'Bu telefon raqami qo‘llab-quvvatlanmaydi. +998 raqamini yuboring.')
        send(res, 200, { ok: true })
        return
      }
      const name = [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ')
      const admin = adminClient()
      // Raqam boshqa Telegram hisobiga ulangan bo‘lsa, ustidan yozilmaydi
      const prev = await admin.from('telegram_contacts').select('telegram_id').eq('phone', phone).maybeSingle()
      if (prev.error) throw prev.error
      if (prev.data?.telegram_id && String(prev.data.telegram_id) !== String(senderId)) {
        await sendTelegram(message.chat.id, 'Bu raqam boshqa Telegram hisobiga ulangan. Yordam uchun qo‘llab-quvvatlash xizmatiga yozing.')
        send(res, 200, { ok: true })
        return
      }
      const saved = await admin.from('telegram_contacts').upsert({
        phone,
        telegram_id: senderId,
        chat_id: message.chat.id,
        name,
        linked_at: new Date().toISOString(),
      })
      if (saved.error) throw saved.error
      await sendTelegram(message.chat.id, `Raqam ulandi: ${phone}. Endi StomaHub’da shu raqam bilan kod so‘rashingiz mumkin.`)
    }
    send(res, 200, { ok: true })
  } catch (error) {
    // Telegram 5xx javobda yangilanishni qayta-qayta yuboradi — xatoni log qilib, 200 qaytaramiz
    console.error('telegram webhook', error)
    send(res, 200, { ok: false })
  }
}
