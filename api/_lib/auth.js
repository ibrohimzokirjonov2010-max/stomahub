import { anonClient } from './supabaseAdmin.js'

/** Authorization: Bearer <Supabase access token> → foydalanuvchi. Yo‘q yoki yaroqsiz bo‘lsa 401. */
export async function requireUser(req) {
  const token = String(req.headers.authorization || req.headers.Authorization || '').replace(/^Bearer\s+/i, '').trim()
  const fail = (msg) => Object.assign(new Error(msg), { status: 401 })
  if (!token) throw fail('Avval hisobingizga kiring')
  const { data, error } = await anonClient().auth.getUser(token)
  if (error || !data?.user) throw fail('Sessiya yaroqsiz. Qayta kiring')
  return data.user
}

