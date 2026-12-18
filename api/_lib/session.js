import { randomBytes } from 'node:crypto'
import { adminClient, anonClient } from './supabaseAdmin.js'

function roleOf(value, fallback = 'customer') {
  return value === 'organizer' ? 'organizer' : fallback
}

// Shu sanagacha server yaratgan (belgisi yo‘q) eski hisoblar ham qabul qilinadi va belgilab qo‘yiladi.
const LEGACY_BEFORE = Date.parse(process.env.AUTH_SERVER_FLAG_SINCE || '2026-12-19T00:00:00Z')

function serverOwned(user) {
  if (!user) return false
  if (user.app_metadata?.created_by === 'server') return true
  const created = Date.parse(user.created_at || '')
  return Boolean(user.email_confirmed_at) && Number.isFinite(created) && created < LEGACY_BEFORE
}

export async function issueSession({ email, name, phone, telegramId, role }) {
  const admin = adminClient()
  const metadata = {
    name: name || '',
    phone: phone || '',
    role: roleOf(role),
  }
  if (telegramId) metadata.telegram_id = String(telegramId)
  const created = await admin.auth.admin.createUser({
    email,
    password: randomBytes(24).toString('base64url'),
    email_confirm: true,
    user_metadata: metadata,
    app_metadata: { created_by: 'server' },
  })
  if (created.error && !/already|registered|exists/i.test(created.error.message || '')) throw created.error

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (link.error) throw link.error
  // Kimdir shu texnik email (p998…@phone / tg…@telegram) bilan oldindan parol orqali ro‘yxatdan o‘tgan bo‘lsa,
  // haqiqiy egasini o‘sha hisobga kiritmaymiz (aks holda hujumchi parol bilan kirib turaveradi).
  const linkUser = link.data?.user
  if (!serverOwned(linkUser)) {
    const err = new Error('Bu hisob bilan kirib bo‘lmadi. Qo‘llab-quvvatlash xizmatiga yozing.')
    err.status = 403
    throw err
  }
  if (linkUser.app_metadata?.created_by !== 'server') {
    await admin.auth.admin.updateUserById(linkUser.id, { app_metadata: { ...(linkUser.app_metadata || {}), created_by: 'server' } })
  }
  const tokenHash = link.data?.properties?.hashed_token
  const emailOtp = link.data?.properties?.email_otp
  const client = anonClient()
  let verified = tokenHash
    ? await client.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
    : { error: new Error('Sessiya tokeni kelmadi') }
  if (verified.error && emailOtp) {
    verified = await client.auth.verifyOtp({ email, token: emailOtp, type: 'email' })
  }
  if (verified.error || !verified.data?.session) throw verified.error || new Error('Sessiya ochilmadi')

  const userId = verified.data.session.user.id
  const { data: existing } = await admin.from('profiles').select('role,name,phone,telegram_id').eq('id', userId).maybeSingle()
  // Rol faqat yangi profil uchun tanlanadi — mavjud rol (sotuvchi, admin, tashkilotchi) kirishda o‘zgarmaydi
  const nextRole = existing?.role || roleOf(role)
  const { error: profileError } = await admin.from('profiles').upsert({
    id: userId,
    role: nextRole,
    name: name || existing?.name || '',
    phone: phone || existing?.phone || null,
    telegram_id: telegramId || existing?.telegram_id || null,
    email,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (profileError && !/schema cache|does not exist|PGRST205/i.test(profileError.message || '')) throw profileError

  return {
    access_token: verified.data.session.access_token,
    refresh_token: verified.data.session.refresh_token,
    user: { id: userId, email, role: nextRole },
  }
}
