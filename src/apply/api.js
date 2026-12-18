// Role applications (seller now, organizer later). Table: seller_applications, bucket: role-docs (private).
import { supabase, friendlySupabaseError } from '../supabaseClient'
import { getSession, refreshSession } from '../sessionStore'
import { appEffectiveStatus } from '../admin/format'

export const DOCS_BUCKET = 'role-docs'
const uid = () => getSession().user?.id
const fail = (e) => {
  if (!e) return ''
  const m = friendlySupabaseError(e)
  return /seller_applications|role-docs|Bucket not found|admin_review_application/i.test(m + (e.message || ''))
    ? 'Ariza tizimi hali yoqilmagan (0025 migratsiyasi qo‘llanmagan).' : m
}

/** The user's latest application of this kind (or null). */
export async function myApplication(kind = 'seller') {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const { data, error } = await supabase.from('seller_applications').select('*')
    .eq('user_id', uid()).eq('kind', kind).order('created_at', { ascending: false }).limit(1)
  if (error) return { ok: false, error: fail(error) }
  return { ok: true, data: data?.[0] || null }
}

/** Upload one document to {uid}/{batch}/{key}-{ts}.{ext}. Returns doc meta stored in the application. */
export async function uploadDoc(file, key, label, batch) {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${uid()}/${batch}/${key}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(DOCS_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) return { ok: false, error: fail(error) }
  return { ok: true, doc: { key, label, path, name: file.name, type: file.type, size: file.size } }
}

export async function removeDocs(paths) {
  if (supabase && paths.length) await supabase.storage.from(DOCS_BUCKET).remove(paths)
}

/** Signed URLs for a docs array (owner or admin, via storage RLS). */
export async function signDocs(docs = []) {
  if (!supabase || !docs.length) return docs
  const { data } = await supabase.storage.from(DOCS_BUCKET).createSignedUrls(docs.map((d) => d.path), 60 * 30)
  return docs.map((d, i) => ({ ...d, url: data?.[i]?.signedUrl || '' }))
}

/** Insert application (pending) and flip profile status via request_*_role. */
export async function submitApplication(config, values, docs) {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const row = { user_id: uid(), kind: config.kind, ...config.toRow(values), docs }
  const { data, error } = await supabase.from('seller_applications').insert(row).select('*').single()
  if (error) return { ok: false, error: /one_pending|duplicate/i.test(error.message) ? 'Sizda ko‘rib chiqilayotgan ariza bor' : fail(error) }
  const r = await supabase.rpc(config.requestRpc, config.requestArgs(values))
  if (r.error) return { ok: false, error: fail(r.error), data }
  await refreshSession()
  return { ok: true, data }
}

// ---- admin ----
// Ariza 'pending' bo‘lib qolgan, lekin sotuvchi/tashkilotchi profili allaqachon tasdiqlangan/rad etilgan
// bo‘lishi mumkin (masalan, Sotuvchilar sahifasidan ko‘rib chiqilgan). Holat profil bilan birga hisoblanadi:
// status = haqiqiy holat, app_status = arizadagi yozuv.
const APPLICANT = '*, applicant:profiles!seller_applications_user_id_fkey(seller_status, org_status, blocked)'
export async function adminListApplications(kind = 'seller', status = '') {
  const statuses = !status ? null : status === 'pending' ? ['pending'] : [status, 'pending']
  const run = (sel) => {
    let q = supabase.from('seller_applications').select(sel).eq('kind', kind).order('created_at', { ascending: false }).limit(200)
    return statuses ? q.in('status', statuses) : q
  }
  let { data, error } = await run(APPLICANT)
  if (error) ({ data, error } = await run('*')) // profil bog‘lanishi o‘qilmasa — avvalgidek
  if (error) return { ok: false, error: fail(error), data: [] }
  let list = data || []
  // profiles RLS admin'ga boshqa profilni bermasa, applicant bo'sh keladi — holatni admin RPC'dan olamiz
  const missing = [...new Set(list.filter((r) => r.status === 'pending' && !r.applicant).map((r) => r.user_id).filter(Boolean))]
  if (missing.length) {
    const st = await supabase.rpc('admin_applicant_status', { p_ids: missing })
    if (!st.error && Array.isArray(st.data)) {
      const by = new Map(st.data.map((p) => [p.user_id, p]))
      list = list.map((r) => (r.applicant || !by.has(r.user_id) ? r : { ...r, applicant: by.get(r.user_id) }))
    }
  }
  const rows = list.map((r) => ({ ...r, app_status: r.status, status: appEffectiveStatus(r) }))
  const want = status === 'rejected' ? ['rejected', 'blocked'] : status ? [status] : null
  return { ok: true, data: want ? rows.filter((r) => want.includes(r.status)) : rows }
}

export async function adminReviewApplication(id, approve, reason = '') {
  const { data, error } = await supabase.rpc('admin_review_application', { p_id: id, p_approve: approve, p_reason: reason })
  if (error) return { ok: false, error: fail(error) }
  // best-effort Telegram notice (only if the applicant logged in via Telegram and the bot token is set)
  try {
    const token = (await supabase.auth.getSession()).data.session?.access_token
    if (token) await fetch('/api/notify/role-review', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ id }) })
  } catch { /* ignore */ }
  return { ok: true, data }
}

/** Stage 1: short registration -> seller_status 'registered' (cabinet: Sozlamalar only). */
export async function registerSeller(v, addressWithGeo) {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const { data, error } = await supabase.rpc('register_seller', {
    p_owner_name: v.owner_name.trim(), p_shop_name: v.shop_name.trim(), p_address: addressWithGeo,
    p_phone: v.phone, p_telegram: v.telegram.trim(), p_instagram: v.instagram.trim(), p_logo_url: v.logo_url || '',
  })
  if (error) return { ok: false, error: /register_seller/.test(error.message || '') ? 'Ro‘yxatdan o‘tish hali yoqilmagan (0025 migratsiyasi qo‘llanmagan).' : fail(error) }
  await refreshSession()
  return { ok: true, data }
}

/** Own profile + seller_settings, used to prefill both stages. */
export async function loadPrefill() {
  if (!supabase || !uid()) return { profile: {}, settings: {} }
  const [p, s] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', uid()).maybeSingle(),
    supabase.from('seller_settings').select('*').eq('seller_id', uid()).maybeSingle(),
  ])
  return { profile: p.data || {}, settings: s.data || {} }
}

/** Organizer stage 1 -> org_status 'registered' (cabinet: Sozlamalar only). Needs 0026. */
export async function registerOrganizer(v, addressWithGeo) {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const { data, error } = await supabase.rpc('register_organizer', {
    p_owner_name: v.owner_name.trim(), p_org_name: v.org_name.trim(), p_address: addressWithGeo,
    p_phone: v.phone, p_telegram: v.telegram.trim(), p_instagram: v.instagram.trim(), p_logo_url: v.logo_url || '',
  })
  if (error) return { ok: false, error: /register_organizer|schema cache/.test(error.message || '') ? 'Ro‘yxatdan o‘tish hali yoqilmagan (0026 migratsiyasi qo‘llanmagan).' : fail(error) }
  await refreshSession()
  return { ok: true, data }
}

/** Own profile + organizer_settings, used to prefill organizer stages and Sozlamalar. */
export async function loadOrgPrefill() {
  if (!supabase || !uid()) return { profile: {}, settings: {} }
  const [p, s] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', uid()).maybeSingle(),
    supabase.from('organizer_settings').select('*').eq('organizer_id', uid()).maybeSingle(),
  ])
  return { profile: p.data || {}, settings: s.data || {} }
}

/** Save organizer profile fields (0026 columns). Allowed for registered organizers too. */
export async function saveOrgProfile(fields) {
  if (!supabase || !uid()) return { ok: false, error: 'Avval kiring' }
  const { error } = await supabase.from('organizer_settings').upsert({ organizer_id: uid(), ...fields, updated_at: new Date().toISOString() })
  return error ? { ok: false, error: /column|schema cache/.test(error.message || '') ? 'Qo‘shimcha maydonlar 0026 migratsiyasidan keyin saqlanadi.' : fail(error) } : { ok: true }
}
