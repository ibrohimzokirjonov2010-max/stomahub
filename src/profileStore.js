import { useSyncExternalStore } from 'react'
import { withGeo, parseGeo } from './components/MapPicker'
import { cancelMyOrder, fetchMyOrders } from './buyerApi'
import { supabase } from './supabaseClient'
import { currentUid, isDemoUser, onAccount, uploadAvatar } from './recordSync'
import { askLogin } from './loginPrompt'
import { looksLikeDemoName } from './demoPurge'
import { publicEmail } from './lib/techEmail'

const KEY = 'stomahub-profile'

export const ADDRESS_KINDS = [['home', 'Uy'], ['work', 'Klinika'], ['branch', 'Filial'], ['other', 'Boshqa']]

export function addr(id, kind, name, phone, district, street, extra = '', city = 'Toshkent', lat = null, lng = null) {
  const tag = ADDRESS_KINDS.find((k) => k[0] === kind)[1]
  const place = city === 'Toshkent' || district !== 'Markaz' ? `${district} tumani, ` : ''
  return { id, kind, tag, name, phone, city, district, street, extra, lat, lng, address: `${place}${street}${extra ? `, ${extra}` : ''}` }
}

export const COURSES = []

export const courseDone = (profile, c) => {
  const stored = profile.courseDone?.[c.id]
  if (profile.accountLive || currentUid()) return Math.min(c.lessons, stored ?? 0)
  return Math.min(c.lessons, stored ?? 0)
}

const EMPTY_ACCOUNT = {
  name: '',
  role: '',
  clinic: '',
  city: '',
  district: '',
  phone: '',
  email: '',
  avatar: '',
  license: '',
  experience: '',
  about: '',
  verified: false,
  lang: 'uz',
  plus: false,
  bonus: 0,
  loggedOut: false,
  ownerUid: '',
  notif: { email: true, sms: false, market: true, courses: true, promo: false },
  addresses: [],
  defaultAddr: '',
  cards: [],
  linkedWallets: [],
  defaultPay: '',
  clinicInfo: { name: '', address: '', hours: '', phone: '', website: '', photo: '' },
  certificates: [],
  favCourses: [],
  favProducts: [],
  favMasters: [],
  orders: [],
  readNotifs: [],
  courseDone: {},
  accountLive: false,
}

// Mehmon/chiqqan foydalanuvchi uchun bo‘sh profil — soxta ma’lumot yo‘q
const DEFAULT = { ...EMPTY_ACCOUNT }
export const SEED_ORDERS = []

const listeners = new Set()
let applyingRemote = false
let pushTimer = null
let hydratedUid = null

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    // Legacy caches have no owner — they may belong to a previous account on this device.
    if (v && !v.ownerUid) { localStorage.removeItem(KEY); return { ...DEFAULT, accountLive: false } }
    return v ? { ...DEFAULT, ...v, notif: { ...DEFAULT.notif, ...v.notif }, accountLive: false } : { ...DEFAULT, accountLive: false }
  } catch {
    return { ...DEFAULT, accountLive: false }
  }
}

let state = read()
// Faqat eski demo nusxasi (hisobga bog‘lanmagan) tozalanadi: haqiqiy foydalanuvchi ismi demo ismga mos kelsa ham o‘chirilmaydi.
if (!state.ownerUid && looksLikeDemoName(state.name)) {
  state = { ...state, name: '', avatar: state.avatar?.includes('avatar.jpg') ? '' : state.avatar }
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, avatar: '' })) } catch { /* ignore */ }
}

const FAV_KIND = { favProducts: 'product', favCourses: 'course', favMasters: 'master' }

function write(next, opts = {}) {
  if (!opts.remote && 'addresses' in next) localAddrEditAt = Date.now()
  state = { ...state, ...next }
  const cache = { ...state }
  delete cache.syncError
  // Mehmon/chiqqan holat brauzerga yozilmaydi — faqat kirgan hisob egasiga bog‘langan kesh
  if (state.ownerUid && !state.loggedOut) {
    try {
      localStorage.setItem(KEY, JSON.stringify(cache))
    } catch {
      try { localStorage.setItem(KEY, JSON.stringify({ ...cache, avatar: '' })) } catch { /* ignore */ }
    }
  } else {
    try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  }
  listeners.forEach((l) => l())
  if (!opts.remote && state.accountLive) schedulePush()
}

function schedulePush() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => { pushProfile().catch((error) => write({ syncError: error.message }, { remote: true })) }, 400)
}

export function flushProfile() {
  clearTimeout(pushTimer)
  return pushProfile()
}

async function pushProfile() {
  const uid = currentUid()
  if (!supabase || !uid) return
  // Profil DBdan yuklanmagan bo‘lsa, bo‘sh lokal maydonlar bilan haqiqiy profilni ustidan yozmaymiz.
  if (hydratedUid !== uid && !isDemoUser()) { await syncChildren(uid); return }
  let avatar = state.avatar || ''
  if (avatar.startsWith('data:')) {
    avatar = await uploadAvatar(avatar)
    write({ avatar }, { remote: true })
  }
  const phone = normalizePhone(state.phone)
  const prefs = {
    defaultPay: state.defaultPay,
    defaultAddr: state.defaultAddr,
    readNotifs: state.readNotifs,
    customer_seeded: true,
  }
  const patch = {
    name: state.name,
    full_name: state.name,
    specialty: state.role,
    clinic: state.clinic,
    city: state.city,
    district: state.district,
    lang: state.lang,
    license: state.license || '',
    experience_years: Number(state.experience) || 0,
    about: state.about || '',
    avatar_url: avatar.startsWith('http') ? avatar.split('?')[0] : '',
    notif: state.notif || {},
    prefs,
    updated_at: new Date().toISOString(),
  }
  // Bo‘sh email yuborilmaydi: telefon/Telegram hisobidagi ichki manzil bazada qolsin
  if (String(state.email || '').trim()) patch.email = String(state.email).trim()
  if (phone && (isDemoUser() || phone !== normalizePhone(DEFAULT.phone))) patch.phone = phone
  const stripV2 = (obj) => {
    const next = { ...obj }
    delete next.license
    delete next.experience_years
    delete next.about
    return next
  }
  const { data: existing, error: readError } = await supabase.from('profiles').select('id').eq('id', uid).maybeSingle()
  if (readError) throw readError
  let error
  const tryWrite = async (body, mode) => {
    if (mode === 'insert') return supabase.from('profiles').insert({ id: uid, role: 'customer', ...body })
    return supabase.from('profiles').update(body).eq('id', uid)
  }
  if (!existing) {
    ;({ error } = await tryWrite(patch, 'insert'))
    if (error && /license|experience_years|about|schema cache|column/i.test(error.message || '')) {
      ;({ error } = await tryWrite(stripV2(patch), 'insert'))
    }
    if (error && /duplicate|unique/i.test(error.message || '') && patch.phone) {
      delete patch.phone
      ;({ error } = await tryWrite(stripV2(patch), 'insert'))
    }
  } else {
    ;({ error } = await tryWrite(patch, 'update'))
    if (error && /license|experience_years|about|schema cache|column/i.test(error.message || '')) {
      ;({ error } = await tryWrite(stripV2(patch), 'update'))
    }
    if (error && /duplicate|unique/i.test(error.message || '') && patch.phone) {
      delete patch.phone
      ;({ error } = await tryWrite(stripV2(patch), 'update'))
    }
  }
  if (error) throw error
  await syncChildren(uid)
}

function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('998') && digits.length === 12) return `+${digits}`
  if (digits.length === 9) return `+998${digits}`
  return null
}

function localPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.startsWith('998') && digits.length === 12) return digits.slice(3)
  if (digits.length === 9) return digits
  return ''
}

async function syncChildren(uid) {
  // Hydrate hali tugamagan/xato bo‘lsa: DBni bo‘sh lokal holat bilan o‘chirib yubormaslik uchun
  // faqat qo‘shish (upsert) qilamiz, o‘chirish yo‘q. Avval bu yerda jim `return` bo‘lardi —
  // natijada "Manzil qo‘shildi" deyilardi-yu, hech narsa saqlanmasdi.
  if (hydratedUid !== uid) {
    const addresses = state.addresses || []
    if (addresses.length) {
      const { error } = await supabase.from('customer_addresses').upsert(addresses.map((row, index) => ({
        id: `${uid}:${row.id}`, user_id: uid, payload: row, sort_at: index,
      })))
      if (error) throw error
    }
    retryHydrate(uid)
    return
  }

  const addresses = state.addresses || []
  const addrIds = new Set(addresses.map((row) => `${uid}:${row.id}`))
  const { data: existingAddrs, error: addrReadErr } = await supabase
    .from('customer_addresses').select('id').eq('user_id', uid)
  if (addrReadErr) throw addrReadErr
  const orphanAddrs = (existingAddrs || []).map((r) => r.id).filter((id) => !addrIds.has(id))
  if (orphanAddrs.length) {
    const { error } = await supabase.from('customer_addresses').delete().in('id', orphanAddrs)
    if (error) throw error
  }
  if (addresses.length) {
    const { error } = await supabase.from('customer_addresses').upsert(addresses.map((row, index) => ({
      id: `${uid}:${row.id}`,
      user_id: uid,
      payload: row,
      sort_at: index,
    })))
    if (error) throw error
  }

  const cards = state.cards || []
  const cardIds = new Set(cards.map((card) => `${uid}:${card.id}`))
  const { data: existingCards, error: cardReadErr } = await supabase
    .from('customer_cards').select('id').eq('user_id', uid)
  if (cardReadErr) throw cardReadErr
  const orphanCards = (existingCards || []).map((r) => r.id).filter((id) => !cardIds.has(id))
  if (orphanCards.length) {
    const { error } = await supabase.from('customer_cards').delete().in('id', orphanCards)
    if (error) throw error
  }
  if (cards.length) {
    const rows = cards.map((card) => ({
      id: `${uid}:${card.id}`,
      user_id: uid,
      brand: card.brand || '',
      last4: String(card.last4 || '').slice(-4),
      exp: card.exp || '',
      bank: card.bank || '',
      is_default: !!card.isDefault,
    }))
    let { error } = await supabase.from('customer_cards').upsert(rows)
    if (error && /is_default|schema cache|column/i.test(error.message || '')) {
      ;({ error } = await supabase.from('customer_cards').upsert(rows.map(({ is_default, ...r }) => r)))
    }
    if (error) throw error
  }

  {
    const wallets = state.linkedWallets || []
    const walletIds = new Set(wallets.map((w) => `${uid}:${w.id}`))
    const existing = await supabase.from('customer_wallets').select('id').eq('user_id', uid)
    if (existing.error && !/does not exist|schema cache|relation/i.test(existing.error.message || '')) throw existing.error
    if (!existing.error) {
      const orphans = (existing.data || []).map((r) => r.id).filter((id) => !walletIds.has(id))
      if (orphans.length) {
        const { error } = await supabase.from('customer_wallets').delete().in('id', orphans)
        if (error) throw error
      }
      if (wallets.length) {
        const { error } = await supabase.from('customer_wallets').upsert(wallets.map((w) => ({
          id: `${uid}:${w.id}`,
          user_id: uid,
          provider: w.provider,
          label: w.label || '',
          phone: w.phone || '',
          is_default: !!w.isDefault,
        })))
        if (error && !/does not exist|schema cache|relation/i.test(error.message || '')) throw error
      }
    }
  }

  const clinic = state.clinicInfo || {}
  let photo = clinic.photo || ''
  if (photo.startsWith('data:')) {
    photo = await uploadClinicPhoto(photo)
    write({ clinicInfo: { ...clinic, photo } }, { remote: true })
  }
  const clinicRow = {
    user_id: uid,
    name: clinic.name || state.clinic || '',
    address: withGeo(parseGeo(clinic.address || '').text, clinic),
    hours: clinic.hours || '',
    phone: clinic.phone || '',
    website: clinic.website || '',
    photo_url: photo.startsWith('http') ? photo.split('?')[0] : '',
    updated_at: new Date().toISOString(),
  }
  const { error: clinicErr } = await supabase.from('customer_clinic').upsert(clinicRow)
  if (clinicErr && !/does not exist|schema cache/i.test(clinicErr.message || '')) throw clinicErr

  const favs = [
    ...(state.favProducts || []).map((id) => ({ kind: 'product', item_id: String(id) })),
    ...(state.favCourses || []).map((id) => ({ kind: 'course', item_id: String(id) })),
    ...(state.favMasters || []).map((id) => ({ kind: 'master', item_id: String(id) })),
  ]
  const favKey = (row) => `${row.kind}:${row.item_id}`
  const keepFav = new Set(favs.map(favKey))
  const { data: existingFavs, error: favReadErr } = await supabase
    .from('customer_favorites').select('kind,item_id').eq('user_id', uid)
  if (favReadErr) throw favReadErr
  const orphans = (existingFavs || []).filter((row) => !keepFav.has(`${row.kind}:${row.item_id}`))
  for (const row of orphans) {
    const { error } = await supabase.from('customer_favorites').delete()
      .eq('user_id', uid).eq('kind', row.kind).eq('item_id', row.item_id)
    if (error) throw error
  }
  const haveFav = new Set((existingFavs || []).map((row) => `${row.kind}:${row.item_id}`))
  const toInsert = favs.filter((row) => !haveFav.has(favKey(row)))
  if (toInsert.length) {
    const { error } = await supabase.from('customer_favorites').upsert(
      toInsert.map((row) => ({ ...row, user_id: uid })),
      { onConflict: 'user_id,kind,item_id' },
    )
    if (error) throw error
  }

  const progress = Object.entries(state.courseDone || {})
  if (progress.length) {
    const { error } = await supabase.from('customer_course_progress').upsert(progress.map(([course_id, done]) => ({
      user_id: uid,
      course_id,
      done: Number(done) || 0,
    })))
    if (error) throw error
  }
}

async function uploadClinicPhoto(dataUrl) {
  const uid = currentUid()
  if (!supabase || !uid || !String(dataUrl).startsWith('data:')) return dataUrl
  const [meta, b64] = String(dataUrl).split(',')
  const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/jpeg'
  const binary = atob(b64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  const ext = mime.includes('png') ? 'png' : 'jpg'
  const path = `${uid}/clinic.${ext}`
  const { error } = await supabase.storage.from('clinic').upload(path, bytes, { contentType: mime, upsert: true })
  if (error) throw error
  const { data } = supabase.storage.from('clinic').getPublicUrl(path)
  return `${data.publicUrl}?v=${Date.now()}`
}

let hydrateRetryAt = 0
function retryHydrate(uid) {
  if (Date.now() - hydrateRetryAt < 5000) return
  hydrateRetryAt = Date.now()
  hydrateProfile(uid, { keepLocal: true }).catch(() => {})
}

async function hydrateProfile(nextUid, opts = {}) {
  const startedAt = Date.now()
  if (!supabase || !nextUid) {
    hydratedUid = null
    applyingRemote = true
    localStorage.removeItem(KEY)
    state = { ...DEFAULT, accountLive: false, loggedOut: true }
    applyingRemote = false
    listeners.forEach((l) => l())
    return
  }
  // Account switch (or first hydrate in this tab): never show another user's cached data.
  if (!opts.keepLocal && !isDemoUser() && (state.ownerUid !== nextUid || hydratedUid !== nextUid)) {
    applyingRemote = true
    try { localStorage.removeItem(KEY) } catch { /* ignore */ }
    state = { ...EMPTY_ACCOUNT, ownerUid: nextUid }
    applyingRemote = false
    listeners.forEach((l) => l())
  }

  const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', nextUid).maybeSingle()
  if (error) {
    write({ syncError: error.message, accountLive: false }, { remote: true })
    return
  }

  // Always load children from DB first — never invent empty arrays over real rows.
  const [addresses, cards, favs, progress, clinicRes, walletsRes, certsRes] = await Promise.all([
    supabase.from('customer_addresses').select('payload,sort_at').eq('user_id', nextUid).order('sort_at'),
    supabase.from('customer_cards').select('*').eq('user_id', nextUid),
    supabase.from('customer_favorites').select('kind,item_id').eq('user_id', nextUid),
    supabase.from('customer_course_progress').select('course_id,done').eq('user_id', nextUid),
    supabase.from('customer_clinic').select('*').eq('user_id', nextUid).maybeSingle(),
    supabase.from('customer_wallets').select('*').eq('user_id', nextUid),
    supabase.from('customer_certificates').select('*').eq('user_id', nextUid).order('created_at', { ascending: false }),
  ])
  const softFail = (res) => res?.error && !/does not exist|schema cache|relation/i.test(res.error.message || '')
  const failed = [addresses, cards, favs, progress].find((res) => res.error)
  if (failed) {
    write({ syncError: failed.error.message, accountLive: true, loggedOut: false }, { remote: true })
    return
  }
  if (softFail(clinicRes) || softFail(walletsRes) || softFail(certsRes)) {
    const err = [clinicRes, walletsRes, certsRes].find(softFail)
    write({ syncError: err.error.message, accountLive: true, loggedOut: false }, { remote: true })
    return
  }

  // Seminar sertifikatlari: soat/CME/format seminar ma’lumotidan (0053 ustunlari bo‘lmasa ham)
  const semIds = [...new Set((certsRes?.data || []).map((c) => String(c.course_id || '')).filter((id) => id.startsWith('seminar:')).map((id) => id.slice(8)))]
  const semRes = semIds.length
    ? await supabase.from('seminars').select('id,format,form,place,city,speaker').in('id', semIds).then((r) => r, () => ({ data: [] }))
    : { data: [] }
  const semById = new Map((semRes?.data || []).map((r) => [String(r.id), r]))
  const prefs = { ...(profile?.prefs || {}) }
  if (!prefs.customer_seeded) {
    prefs.customer_seeded = true
    // Mark seeded only — do not wipe children or push empty local state.
    await supabase.from('profiles').update({
      prefs,
      updated_at: new Date().toISOString(),
    }).eq('id', nextUid)
  }

  const courseDone = {}
  ;(progress.data || []).forEach((row) => { courseDone[row.course_id] = row.done })
  const clinicRow = clinicRes?.data

  // Demo organizer first-run: if no children yet, allow push of local demo seed once.
  if (isDemoUser() && !(addresses.data || []).length && !(cards.data || []).length) {
    write({ accountLive: true, loggedOut: false, syncError: '' }, { remote: true })
    hydratedUid = nextUid
    await pushProfile()
    return
  }

  write({
    accountLive: true,
    loggedOut: false,
    syncError: '',
    ownerUid: nextUid,
    name: String(profile?.name || '').trim() || String(profile?.full_name || '').trim(),
    role: profile?.specialty || '',
    clinic: profile?.clinic || clinicRow?.name || '',
    city: profile?.city || '',
    district: profile?.district || '',
    phone: localPhone(profile?.phone),
    email: publicEmail(profile?.email),
    avatar: profile?.avatar_url || '',
    license: profile?.license || '',
    experience: profile?.experience_years ? String(profile.experience_years) : '',
    about: profile?.about || '',
    verified: !!(profile?.verified || profile?.doctor_verified || profile?.license_status === 'approved'),
    lang: profile?.lang || 'uz',
    plus: !!profile?.plus,
    bonus: profile?.bonus || 0,
    notif: { ...DEFAULT.notif, ...(profile?.notif || {}) },
    addresses: mergeAddresses((addresses.data || []).map((row) => row.payload), startedAt),
    cards: (cards.data || []).map((card) => ({
      id: String(card.id).split(':').pop(),
      brand: card.brand,
      last4: card.last4,
      exp: card.exp,
      bank: card.bank,
      isDefault: !!card.is_default,
    })),
    linkedWallets: (walletsRes?.data || []).map((w) => ({
      id: String(w.id).split(':').pop(),
      provider: w.provider,
      label: w.label || '',
      phone: w.phone || '',
      isDefault: !!w.is_default,
    })),
    clinicInfo: {
      name: clinicRow?.name || profile?.clinic || '',
      address: parseGeo(clinicRow?.address || '').text, lat: parseGeo(clinicRow?.address || '').lat, lng: parseGeo(clinicRow?.address || '').lng,
      hours: clinicRow?.hours || '',
      phone: clinicRow?.phone || '',
      website: clinicRow?.website || '',
      photo: clinicRow?.photo_url || '',
    },
    certificates: (certsRes?.data || []).map((c) => mapCertificate(c, semById)),
    defaultAddr: prefs.defaultAddr || '',
    defaultPay: prefs.defaultPay || '',
    favProducts: (favs.data || []).filter((row) => row.kind === 'product').map((row) => row.item_id),
    favCourses: (favs.data || []).filter((row) => row.kind === 'course').map((row) => row.item_id),
    favMasters: (favs.data || []).filter((row) => row.kind === 'master').map((row) => row.item_id),
    readNotifs: prefs.readNotifs || [],
    courseDone,
  }, { remote: true })
  hydratedUid = nextUid
  if (localAddrEditAt >= startedAt) schedulePush()
}

// Hydrate davomida foydalanuvchi qo‘shgan manzil DBdan kelgan eski ro‘yxat bilan yo‘qolmasin.
let localAddrEditAt = 0
function mergeAddresses(remote, startedAt) {
  if (localAddrEditAt < startedAt) return remote
  const local = state.addresses || []
  const ids = new Set(remote.map((a) => a.id))
  return [...remote.map((a) => local.find((x) => x.id === a.id) || a), ...local.filter((a) => !ids.has(a.id))]
}

async function refreshOrders() {
  const uid = currentUid()
  if (!supabase || !uid) return
  write({ ordersStatus: 'loading', ordersError: '' }, { remote: true })
  try {
    const orders = await fetchMyOrders(uid)
    write({ orders, ordersStatus: 'ready' }, { remote: true })
  } catch (e) {
    write({ ordersStatus: 'error', ordersError: e.message || 'Buyurtmalar yuklanmadi' }, { remote: true })
  }
}

onAccount((id) => { hydrateProfile(id).then(() => { if (id) refreshOrders() }) })

const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useProfile = () => useSyncExternalStore(subscribe, () => state)
export const allOrders = (s) => s.orders || []

export const profileStore = {
  get: () => state,
  update: (patch) => write(patch),
  refreshOrders,
  // Faqat "yangi" holatdagi buyurtmani server orqali bekor qiladi
  cancelOrder: async (id, reason = '') => {
    const order = state.orders.find((o) => o.id === id || o.dbId === id)
    if (!order?.dbId) throw new Error('Buyurtma topilmadi')
    await cancelMyOrder(order.dbId, reason)
    await refreshOrders()
  },
  toggleFav: (key, id) => {
    // Sevimlilar hisobga bog‘lanadi: mehmon avval kiradi
    if (!currentUid() && !isDemoUser()) { askLogin(); return null }
    const sid = String(id)
    const list = (state[key] || []).map(String)
    const removing = list.includes(sid)
    write({ [key]: removing ? list.filter((x) => x !== sid) : [...list, sid] })
    // Darhol DBga yozamiz (to‘liq profil push’iga bog‘liq emas — u boshqa sabab bilan yiqilsa ham sevimli saqlanadi).
    const uid = currentUid()
    const kind = FAV_KIND[key]
    if (supabase && uid && kind) {
      const q = removing
        ? supabase.from('customer_favorites').delete().eq('user_id', uid).eq('kind', kind).eq('item_id', sid)
        : supabase.from('customer_favorites').upsert({ user_id: uid, kind, item_id: sid }, { onConflict: 'user_id,kind,item_id' })
      Promise.resolve(q).then((r) => { if (r?.error) write({ syncError: r.error.message }, { remote: true }) }, () => {})
    }
    return !removing
  },
  setCourseDone: (id, n) => write({ courseDone: { ...state.courseDone, [id]: n } }),
}

// Real learning stats from the user's Supabase progress + certificates.
function mapCertificate(c, semById = new Map()) {
  const sem = semById.get(String(c.course_id || '').replace(/^seminar:/, '')) || null
  const f = sem?.form || {}
  return {
    id: c.id,
    courseId: c.course_id,
    title: c.title,
    issuedAt: c.issued_at,
    fileUrl: c.file_url || '',
    kind: c.kind || (String(c.course_id || '').startsWith('seminar:') ? 'seminar' : ''),
    hours: Number(c.hours) || Number(f.cmeHours) || 0,
    cme: Number(c.cme) || Number(f.cmePoints) || 0,
    format: c.format || sem?.format || f.format || '',
    place: c.place || sem?.place || sem?.city || '',
    speaker: c.speaker || sem?.speaker || '',
    holderName: c.holder_name || '',
    scorePct: Number(c.score_pct) || 0,
    code: c.code || '',
  }
}

export async function reloadCertificates() {
  const uid = currentUid()
  if (!supabase || !uid) return
  const { data, error } = await supabase.from('customer_certificates').select('*').eq('user_id', uid).order('created_at', { ascending: false })
  if (error || !data) return
  write({ certificates: data.map((row) => mapCertificate(row)) }, { remote: true })
}

export const learningStats = (profile, catalog = []) => {
  const done = profile?.courseDone || {}
  let hours = 0, completed = 0, current = 0
  Object.entries(done).forEach(([id, n]) => {
    if (!(n > 0)) return
    const c = catalog.find((x) => String(x.id) === String(id)) || COURSES.find((x) => String(x.id) === String(id))
    const lessons = Number(c?.lessons) || 0
    const total = Number(c?.hours) || parseFloat(String(c?.duration || '').replace(',', '.')) || 0
    if (lessons && total) hours += (Math.min(n, lessons) / lessons) * total
    if (lessons && n >= lessons) completed += 1
    else current += 1
  })
  const certificates = (profile?.certificates || []).length
  return { hours: Math.round(hours), completed, certificates, current, any: hours > 0 || completed + current + certificates > 0 }
}

/** Wipe every per-user cache on this device (logout / account switch). */
export function clearLocalUserData() {
  hydratedUid = null
  clearTimeout(pushTimer)
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  try { sessionStorage.clear() } catch { /* ignore */ }
  state = { ...DEFAULT, accountLive: false, loggedOut: true }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') window.addEventListener('stomahub-signed-out', () => clearLocalUserData())
