import { useSyncExternalStore } from 'react'
import { supabase } from './supabaseClient'

const ROLE_KEY = 'stomahub-auth-role'

// Tekshirilgan sessiya shu brauzer oynasi (sessionStorage) uchun eslab qolinadi: sahifa qayta
// yuklanganda «Hisob tekshirilmoqda…» to‘liq ekrani qayta chiqmaydi — kesh darhol ishlatiladi,
// fonda refreshSession() baribir tekshiradi (sessiya tugagan bo‘lsa — anon). Faqat Supabase
// tokenidagi foydalanuvchi bilan bir xil bo‘lsa ishlatiladi; chiqishda tozalanadi.
const CACHE_KEY = 'stomahub:session-cache'
function tokenUserId() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k && /^sb-.*-auth-token$/.test(k)) return JSON.parse(localStorage.getItem(k) || 'null')?.user?.id || ''
    }
  } catch { /* private mode / SSR */ }
  return ''
}
function cachedSession() {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null')
    const id = tokenUserId()
    if (c?.user?.id && id && c.user.id === id) return { status: 'authed', user: c.user, profile: c.profile || null, error: '' }
  } catch { /* ignore */ }
  return null
}
function rememberSession(next) {
  try {
    if (next.status === 'authed' && next.user) sessionStorage.setItem(CACHE_KEY, JSON.stringify({ user: { id: next.user.id, email: next.user.email, phone: next.user.phone, user_metadata: next.user.user_metadata || {} }, profile: next.profile }))
    else if (next.status === 'anon') sessionStorage.removeItem(CACHE_KEY)
  } catch { /* ignore */ }
}

let state = cachedSession() || { status: 'loading', user: null, profile: null, error: '' }
const listeners = new Set()

let shotLock = false
function commit(next) {
  if (shotLock && next.__shot !== true) return
  state = next
  if (next.__shot !== true) rememberSession(next)
  listeners.forEach((listener) => listener())
}

/** DEV-only (skrinshotlar): soxta sessiya; haqiqiy auth uni almashtirmaydi. Prod build’da null. */
export const __shotSession = import.meta.env?.DEV
  ? (profile) => { shotLock = true; commit({ __shot: true, status: 'authed', user: { id: profile.id, email: 'shot@stomahub.uz' }, profile, error: '' }) }
  : null

export function isPlaceholderName(n) {
  return /^(test|e2e|demo|sinov)\b/i.test(String(n || '').trim())
}

/** Birinchi haqiqiy (test/placeholder bo‘lmagan) ismni qaytaradi; hammasi placeholder bo‘lsa birinchisini. */
/** YAGONA ism ustuvorligi (SQL public.display_name bilan bir xil): name → full_name → email handle. */
export function profileName(p, email) {
  return String(p?.name || '').trim() || String(p?.full_name || '').trim() || String(email ?? p?.email ?? '').split('@')[0].trim()
}

export function pickDisplayName(...names) {
  const list = names.map((n) => String(n || '').trim()).filter(Boolean)
  return list.find((n) => !isPlaceholderName(n)) || list[0] || ''
}

export function getSession() {
  return state
}

export function useSession() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getSession)
}

export function intendedRole() {
  try {
    return localStorage.getItem(ROLE_KEY) === 'organizer' ? 'organizer' : 'customer'
  } catch {
    return 'customer'
  }
}

export function setIntendedRole(role) {
  try {
    localStorage.setItem(ROLE_KEY, role === 'organizer' || role === 'seller' ? role : 'customer')
  } catch {
    /* ignore private mode */
  }
}

// Joriy kabinetga qarab rol: /sotuvchi → seller, /tashkilotchi → organizer, mijoz kabineti → customer.
export function roleForPath(path = '') {
  if (/^\/sotuvchi(\/|$)/.test(path)) return 'seller'
  if (/^\/tashkilotchi(\/|$)/.test(path)) return 'organizer'
  if (/^\/(klinika|profil|buyurtma|marketplace|savatcha)(\/|$)/.test(path)) return 'customer'
  return ''
}

export async function refreshSession() {
  if (!supabase) {
    commit({ status: 'anon', user: null, profile: null, error: 'Supabase sozlanmagan' })
    return state
  }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.user) {
    commit({ status: 'anon', user: null, profile: null, error: '' })
    return state
  }
  // seller_type (0065) va full_name bo‘lmasa — ularsiz qayta o‘qiymiz (migratsiya qo‘llanmagan baza)
  let cols = ['id', 'role', 'seller_status', 'org_status', 'shop_name', 'name', 'full_name', 'phone', 'telegram_id', 'email', 'specialty', 'avatar_url', 'city', 'clinic', 'seller_type']
  let { data, error } = await supabase.from('profiles').select(cols.join(',')).eq('id', session.user.id).maybeSingle()
  for (const col of ['seller_type', 'full_name']) {
    if (error && new RegExp(col, 'i').test(error.message || '')) {
      cols = cols.filter((c) => c !== col)
      ;({ data, error } = await supabase.from('profiles').select(cols.join(',')).eq('id', session.user.id).maybeSingle())
    }
  }
  // Profildagi nom test/placeholder bo‘lsa (masalan 'Test Stomatolog'), Google/akkaunt metadatasidagi haqiqiy ismni ko‘rsatamiz (DB o‘zgartirilmaydi)
  const meta = session.user.user_metadata || {}
  const metaName = String(meta.name || meta.full_name || '').trim()
  const stored = String(data?.name || data?.full_name || '').trim()
  const shown = (!stored || isPlaceholderName(stored)) && metaName ? metaName : stored
  const metaAvatar = String(meta.avatar_url || meta.picture || '').trim()
  const profile = data ? { ...data, full_name: shown, name: (!data.name || isPlaceholderName(data.name)) && metaName ? metaName : data.name, avatar_url: data.avatar_url || metaAvatar } : null
  commit({
    status: 'authed',
    user: session.user,
    profile,
    error: error ? error.message : '',
  })
  return state
}

// Chiqishda saqlanib qoladigan, shaxsiy bo‘lmagan kalitlar (UI sozlamalari, mehmon savati, reklama sessiyasi)
const KEEP_ON_SIGNOUT = new Set(['stomahub:guest-cart', 'stomahub:dismissed-notes', 'sh_ad_sid'])

/** Umumiy kompyuterda keyingi odam ko‘rmasligi uchun barcha foydalanuvchiga oid kesh/qoralamalarni o‘chiradi. */
export function clearUserStorage() {
  try {
    const keys = []
    for (let i = 0; i < localStorage.length; i += 1) keys.push(localStorage.key(i))
    keys.forEach((key) => {
      if (!key || KEEP_ON_SIGNOUT.has(key)) return
      if (/^stomahub[-:_]/i.test(key) || /^sb-.*-auth-token/.test(key)) localStorage.removeItem(key)
    })
  } catch { /* ignore private mode */ }
  try { sessionStorage.clear() } catch { /* ignore */ }
}

export async function signOut() {
  if (supabase) {
    try { await supabase.auth.signOut() } catch { /* tarmoq xatosi bo‘lsa ham lokal ma’lumot tozalanadi */ }
  }
  clearUserStorage()
  commit({ status: 'anon', user: null, profile: null, error: '' })
  // profileStore / seminarStore xotiradagi holatini ham tozalaydi (import aylanmasisiz)
  try { window.dispatchEvent(new Event('stomahub-signed-out')) } catch { /* SSR */ }
}

function cleanRole(role) {
  return role === 'organizer' || role === 'seller' ? role : 'customer'
}

export async function ensureProfile({ role, name, fullName, phone, specialty, email, forceRole = false } = {}) {
  if (!supabase) return { ok: false, error: 'Supabase sozlanmagan' }
  if (!state.user) await refreshSession()
  if (!state.user) return { ok: false, error: 'Avval kiring' }
  const uid = state.user.id
  const meta = state.user.user_metadata || {}
  const chosen = role === 'organizer' || role === 'customer' || role === 'seller' ? role : (meta.role === 'organizer' ? 'organizer' : 'customer')
  const { data: existing, error: readError } = await supabase.from('profiles').select('id,role').eq('id', uid).maybeSingle()
  if (readError) return { ok: false, error: readError.message }
  const displayName = (name || fullName || meta.name || meta.full_name || '').trim()
  const patch = {
    name: displayName || undefined,
    full_name: displayName || undefined,
    email: email || state.user.email || undefined,
    specialty: specialty || meta.specialty || undefined,
    updated_at: new Date().toISOString(),
  }
  if (phone) patch.phone = phone
  Object.keys(patch).forEach((key) => { if (patch[key] == null || patch[key] === '') delete patch[key] })
  if (!existing) {
    const row = {
      id: uid,
      role: cleanRole(chosen),
      name: displayName || '',
      full_name: displayName || '',
      email: email || state.user.email || '',
      specialty: specialty || meta.specialty || '',
      phone: phone || meta.phone || null,
      updated_at: new Date().toISOString(),
    }
    let { error } = await supabase.from('profiles').insert(row)
    if (error && /full_name/i.test(error.message || '')) {
      const { full_name: _drop, ...rest } = row
      ;({ error } = await supabase.from('profiles').insert(rest))
    }
    if (error && /duplicate|unique/i.test(error.message || '') && row.phone) {
      row.phone = null
      const retry = { ...row }
      delete retry.full_name
      ;({ error } = await supabase.from('profiles').insert(retry))
    }
    if (error && error.code !== '23505') return { ok: false, error: error.message }
  } else {
    // a seller account is never silently demoted by a customer/organizer login form
    const nextRole = cleanRole(chosen)
    const canChangeRole = forceRole && existing.role !== 'seller'
    const rolePatch = (canChangeRole && existing.role !== nextRole) ? { role: nextRole } : {}
    const body = { ...patch, ...rolePatch }
    if (Object.keys(body).length) {
      let { error } = await supabase.from('profiles').update(body).eq('id', uid)
      // full_name column may be absent until migration 0017 — retry without it
      if (error && /full_name/i.test(error.message || '')) {
        const { full_name: _drop, ...rest } = body
        ;({ error } = await supabase.from('profiles').update(rest).eq('id', uid))
      }
      if (error) return { ok: false, error: error.message }
    }
  }
  await refreshSession()
  return { ok: true, profile: state.profile }
}

// Tashkilotchi bo'lish: /tashkilotchi-bolish (register_organizer) -> tasdiqlash arizasi (0026).

/** Kabinetga kirish huquqi: admin yoki tasdiqlangan sotuvchi / tashkilotchi. */
export function canUseSeller(profile) {
  return profile?.role === 'admin' || (profile?.role === 'seller' && profile?.seller_status === 'approved')
}
/** Ro'yxatdan o'tgan (hali tasdiqlanmagan) sotuvchi ham kabinetga kiradi, lekin faqat Sozlamalar ishlaydi. */
export const SELLER_MEMBER_STATUSES = ['registered', 'pending', 'rejected', 'approved']
export function canEnterSeller(profile) {
  return profile?.role === 'admin' || (profile?.role === 'seller' && SELLER_MEMBER_STATUSES.includes(profile?.seller_status))
}
/** Ro'yxatdan o'tgan tashkilotchi: kabinetga kiradi, lekin faqat Sozlamalar ishlaydi (0026). */
export const ORG_MEMBER_STATUSES = ['registered', 'pending', 'rejected', 'approved']
export function canEnterOrganizer(profile) {
  return profile?.role === 'admin' || (profile?.role === 'organizer' && ORG_MEMBER_STATUSES.includes(profile?.org_status))
}
export function canUseOrganizer(profile) {
  return profile?.role === 'admin' || (profile?.role === 'organizer' && profile?.org_status === 'approved')
}

function boot() {
  if (!supabase) {
    commit({ status: 'anon', user: null, profile: null, error: 'Supabase sozlanmagan' })
    return
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      setTimeout(refreshSession, 0) // never call auth APIs inside the auth callback (supabase-js lock deadlock)
    }
  })
  refreshSession()
}

boot()
