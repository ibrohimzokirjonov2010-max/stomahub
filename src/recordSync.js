import { useSyncExternalStore } from 'react'
import { supabase } from './supabaseClient'
import { DEMO_ORGANIZER_ID } from './hubSeed'
import { scrubBlobPayload } from './demoPurge'
import { mergeCatalogList } from './lib/mergeCatalogList'
import { merge3, same } from './lib/blobMerge'

const blobs = new Map()
const accountListeners = new Set()
const catalogListeners = new Set()
let uid = null
let pendingUid = undefined
let ready = false
let applying = false
let blobTimer = null
const dirty = new Set()
// 0087: har bir tur uchun server versiyasi va shu qurilma oxirgi ko'rgan holat (3-way merge asosi).
const versions = new Map()
const bases = new Map()
let versioned = true // baza 0087 siz bo'lsa — eski upsert
let flushChain = Promise.resolve()
let catalogVersion = 0
let syncError = ''

export function currentUid() {
  return uid
}

export function accountReady() {
  return ready
}

const readyListeners = new Set()
const emitReady = () => readyListeners.forEach((fn) => fn())
/** true once the signed-in user's blobs are pulled (or there is no backend / no user). */
export function useBlobsReady() {
  return useSyncExternalStore((fn) => {
    readyListeners.add(fn)
    return () => readyListeners.delete(fn)
  }, () => !supabase || ready || pendingUid === null)
}

export function getSyncError() {
  return syncError
}

export function onAccount(listener) {
  accountListeners.add(listener)
  if (pendingUid !== undefined) listener(pendingUid)
  return () => accountListeners.delete(listener)
}

// Katalog (catalog_items) birinchi marta yuklanib bo‘ldimi — "hozircha yo‘q" o‘rniga yuklanish ko‘rsatish uchun
let catalogLoaded = false
const markCatalogLoaded = () => {
  if (catalogLoaded) return
  catalogLoaded = true
  catalogListeners.forEach((listener) => listener())
}
export function useCatalogLoaded() {
  return useSyncExternalStore((listener) => {
    catalogListeners.add(listener)
    return () => catalogListeners.delete(listener)
  }, () => !supabase || catalogLoaded)
}

export function useCatalogVersion() {
  return useSyncExternalStore((listener) => {
    catalogListeners.add(listener)
    return () => catalogListeners.delete(listener)
  }, () => catalogVersion)
}

export function bindBlob(kind, api) {
  let seed = null
  if (api.seed !== undefined) {
    try {
      seed = structuredClone(typeof api.seed === 'function' ? api.seed() : api.seed)
    } catch {
      seed = typeof api.seed === 'function' ? api.seed() : api.seed
    }
  } else {
    try {
      seed = structuredClone(api.get())
    } catch {
      seed = api.get()
    }
  }
  blobs.set(kind, { ...api, seed })
}

export function touchBlob(kind) {
  if (applying || !ready || !uid || !blobs.has(kind)) return
  dirty.add(kind)
  clearTimeout(blobTimer)
  blobTimer = setTimeout(() => {
    flushBlobs()
      .then(() => setSaveError(''))
      .catch((error) => { syncError = error.message; setSaveError(error.message || 'Saqlab bo‘lmadi') })
  }, 400)
}

// Avtomatik saqlash (touchBlob) xatosi: UI kichik toast bilan ko‘rsatadi (useBlobSaveError).
let saveError = { msg: '', at: 0 }
const saveErrorListeners = new Set()
function setSaveError(msg) {
  if (!msg && !saveError.msg) return
  saveError = { msg, at: msg ? Date.now() : 0 }
  saveErrorListeners.forEach((fn) => fn())
}
export function useBlobSaveError() {
  return useSyncExternalStore((fn) => {
    saveErrorListeners.add(fn)
    return () => saveErrorListeners.delete(fn)
  }, () => saveError)
}
/** DEV-only: skrinshot uchun saqlash xatosini taqlid qiladi. */
export const __shotSaveError = import.meta.env.DEV ? (msg) => setSaveError(msg) : undefined

export async function saveBlob(kind, payload) {
  if (!supabase || !uid) return { ok: false }
  const { error } = await supabase.from('user_blobs').upsert({
    user_id: uid,
    kind,
    payload,
    updated_at: new Date().toISOString(),
  })
  if (error) {
    syncError = error.message
    return { ok: false, error: error.message }
  }
  return { ok: true }
}

export async function loadBlob(kind) {
  if (!supabase || !uid) return null
  const { data, error } = await supabase.from('user_blobs').select('payload').eq('user_id', uid).eq('kind', kind).maybeSingle()
  if (error) return null
  return data?.payload ?? null
}

const cloneJson = (v) => {
  try { return structuredClone(v) } catch { return JSON.parse(JSON.stringify(v ?? null)) }
}

function remember(kind, payload, version) {
  bases.set(kind, cloneJson(payload))
  if (version !== undefined && version !== null) versions.set(kind, Number(version))
}

const missingRpc = (error) => /save_user_blob|PGRST202|42883|could not find the function/i.test(`${error?.code || ''} ${error?.message || ''}`)

function applyLocal(kind, payload) {
  const api = blobs.get(kind)
  if (!api) return
  applying = true
  try { api.set(payload) } finally { applying = false }
}

async function plainUpsert(kind, payload) {
  const { error } = await supabase.from('user_blobs').upsert({
    user_id: uid,
    kind,
    payload,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  remember(kind, payload)
}

// Versiya bilan saqlash. Boshqa qurilma oldinroq saqlagan bo'lsa, server o'z holatini qaytaradi:
// ikkala o'zgarish birlashtiriladi (src/lib/blobMerge.js) va qayta yuboriladi. Hech kimniki yo'qolmaydi.
async function saveKind(kind) {
  const api = blobs.get(kind)
  if (!api) return
  const owner = uid
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const mine = cloneJson(api.get())
    if (!versioned) return plainUpsert(kind, mine)
    const { data, error } = await supabase.rpc('save_user_blob', {
      p_kind: kind,
      p_payload: mine,
      p_base_version: versions.get(kind) ?? 0,
    })
    if (uid !== owner) return // hisob almashdi — eski hisob ma'lumotini yangi hisobga yozmaymiz
    if (error) {
      if (missingRpc(error)) { versioned = false; return plainUpsert(kind, mine) }
      throw error
    }
    if (data?.ok) { remember(kind, mine, data.version); return }
    if (!data?.conflict) throw new Error(data?.error || 'Saqlab bo‘lmadi')
    const theirs = data.payload
    let merged = merge3(bases.has(kind) ? bases.get(kind) : undefined, mine, theirs)
    // so'rov ketayotganda foydalanuvchi yana o'zgartirgan bo'lsa — o'sha o'zgarishlar ham saqlanadi
    const now = api.get()
    if (!same(now, mine)) merged = merge3(mine, now, merged)
    remember(kind, theirs, data.version)
    applyLocal(kind, merged)
  }
  throw new Error('Ma’lumot boshqa qurilmada tez-tez o‘zgaryapti — birozdan keyin qayta urinib ko‘ring')
}

function flushBlobs() {
  const run = async () => {
    if (!supabase || !uid) return
    const kinds = [...dirty]
    dirty.clear()
    const results = await Promise.allSettled(kinds.map((kind) => saveKind(kind)))
    const failed = results.map((r, i) => (r.status === 'rejected' ? kinds[i] : null)).filter(Boolean)
    if (failed.length) {
      failed.forEach((kind) => dirty.add(kind)) // keyingi o'zgarishda qayta urinadi
      throw results.find((r) => r.status === 'rejected').reason
    }
  }
  flushChain = flushChain.then(run, run)
  return flushChain
}

function resetBlobs() {
  versions.clear()
  bases.clear()
  dirty.clear()
  applying = true
  blobs.forEach((api) => {
    if (typeof api.empty === 'function') api.set(api.empty())
    else if (Array.isArray(api.seed)) api.set([])
    else if (api.seed != null) {
      try { api.set(structuredClone(api.seed)) } catch { api.set(api.seed) }
    }
  })
  applying = false
}

async function pullBlobs() {
  if (!supabase || !uid) return
  let { data, error } = await supabase.from('user_blobs').select('kind,payload,version').eq('user_id', uid)
  // version ustuni (0087) hali bo'lmasa — usiz
  if (error && /version/i.test(error.message || '')) {
    versioned = false
    ;({ data, error } = await supabase.from('user_blobs').select('kind,payload').eq('user_id', uid))
  }
  if (error) {
    syncError = error.message
    return
  }
  const found = new Map((data || []).map((row) => [row.kind, row.payload]))
  versions.clear()
  bases.clear()
  ;(data || []).forEach((row) => remember(row.kind, row.payload, row.version ?? undefined))
  const demo = isDemoUser()
  applying = true
  const scrubbedKinds = []
  for (const [kind, api] of blobs) {
    if (found.has(kind)) {
      let payload = found.get(kind)
      if (!demo) {
        const cleaned = scrubBlobPayload(kind, payload)
        if (JSON.stringify(cleaned) !== JSON.stringify(payload)) {
          payload = cleaned
          scrubbedKinds.push(kind)
        }
      }
      api.set(payload)
    } else if (demo && api.seed != null) {
      try { api.set(structuredClone(api.seed)) } catch { api.set(api.seed) }
    } else if (!demo && typeof api.empty === 'function') api.set(api.empty())
  }
  applying = false
  if (!demo && scrubbedKinds.length) {
    scrubbedKinds.forEach((kind) => dirty.add(kind))
    await flushBlobs().catch((error) => { syncError = error.message })
  }
  const missing = [...blobs.keys()].filter((kind) => !found.has(kind))
  if (demo && missing.length) {
    missing.forEach((kind) => dirty.add(kind))
    await flushBlobs().catch((error) => { syncError = error.message })
  }
}

// Boshqa qurilmada o'zgargan turlarni yangilash (ilovaga qaytilganda). Saqlanmagan o'zgarish bo'lsa,
// tegmaymiz — u saqlanganda versiya tekshiruvi ikkalasini birlashtiradi.
async function refreshBlobs() {
  if (!supabase || !uid || !ready || !versioned || dirty.size) return
  const owner = uid
  const { data, error } = await supabase.from('user_blobs').select('kind,payload,version').eq('user_id', uid)
  if (error || uid !== owner || dirty.size) return
  for (const row of data || []) {
    if (!blobs.has(row.kind) || versions.get(row.kind) === Number(row.version)) continue
    const payload = isDemoUser() ? row.payload : scrubBlobPayload(row.kind, row.payload)
    remember(row.kind, row.payload, row.version)
    applyLocal(row.kind, payload)
  }
}

function setUid(next) {
  uid = next
  pendingUid = next
  ready = false
  accountListeners.forEach((listener) => listener(uid))
  emitReady()
}

async function bootAccount(nextUid) {
  syncError = ''
  if (!nextUid) {
    ready = false
    setUid(null)
    resetBlobs()
    return
  }
  setUid(nextUid)
  await pullBlobs()
  ready = true
  emitReady()
}

const targets = []

export function registerCatalog(kind, list) {
  targets.push({ kind, list })
}

// job: 248 ta egasiz demo vakansiya, deal: soxta reyting/sotuvli demo aksiyalar, channel: o‘ylab topilgan obunachi sonli demo kanallar.
// surplus: egasiz demo ‘Ortiqcha’ e’lonlari (Filtek, Straumann…) — haqiqiy emas.
// QA2: uniform (Forma), master (Ustalar), device (Jihoz), doctor (Mutaxassislar), ad (E’lonlar) — egasiz seed qatorlar
// soxta reyting/sharh/ish soni bilan va sotuvchisiz (savatga tushsa buyurtmani hech kim olmaydi) — ko‘rsatilmaydi.
const SEED_KINDS = new Set(['course', 'certificate', 'book', 'job', 'deal', 'channel', 'surplus', 'uniform', 'master', 'device', 'doctor', 'ad'])
// kind:id of rows that have a real owner (seller/organizer). Ratings/discounts are only trusted on these.
const ownedRows = new Set()
export const isOwned = (kind, id) => ownedRows.has(`${kind}:${id}`)
// kind:id of rows owned by the CURRENT user (egasining boshqaruv tugmalari faqat shunda).
const mineRows = new Set()
export const isMine = (kind, id) => mineRows.has(`${kind}:${id}`)

/** Dev-only: skrinshot uchun katalog qatorlari (production bundle’da yo‘q). */
export const __shotCatalog = import.meta.env.DEV ? (rows) => {
  const grouped = new Map()
  rows.forEach((row) => {
    if (row.owner_id) ownedRows.add(`${row.kind}:${row.id}`)
    if (!grouped.has(row.kind)) grouped.set(row.kind, [])
    grouped.get(row.kind).push(row.payload)
  })
  targets.forEach(({ kind, list }) => { if (grouped.has(kind)) list.splice(0, list.length, ...grouped.get(kind)) })
  catalogVersion += 1
  catalogListeners.forEach((listener) => listener())
} : undefined

export async function loadCatalog() {
  try { await loadCatalogRows() } finally { markCatalogLoaded() }
}

async function loadCatalogRows() {
  if (!supabase) return
  ownedRows.clear()
  mineRows.clear()
  let { data, error } = await supabase.from('catalog_items').select('kind,id,payload,sort_at,owner_id,hidden,status,is_demo').limit(5000)
  // is_demo ustuni (0063) hali bo‘lmasa — usiz
  if (error && /is_demo/i.test(error.message || '')) {
    ;({ data, error } = await supabase.from('catalog_items').select('kind,id,payload,sort_at,owner_id,hidden,status').limit(5000))
  }
  // status ustuni migratsiyadan oldin bo‘lmasa — eski select
  if (error && /status/i.test(error.message || '')) {
    ;({ data, error } = await supabase.from('catalog_items').select('kind,id,payload,sort_at,owner_id,hidden').limit(5000))
  }
  // Real-data: successful fetch (even empty) replaces seed arrays so UI shows empty, not mocks.
  if (error) {
    syncError = error.message
    return
  }
  const today = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })()
  const grouped = new Map()
  ;(data || []).forEach((r0) => {
    // 0063 «Namuna» (is_demo) qatorlari endi ko‘rsatilmaydi — o‘rniga 0075 sinov ma’lumoti (egasi bor qatorlar).
    if (r0?.is_demo) return
    let row = r0?.payload?.isDemo ? { ...r0, payload: (({ isDemo, ...rest }) => rest)(r0.payload) } : r0 // eslint-disable-line no-unused-vars
    // Ownerless seed rows (demo courses/certificates/books) are not real content.
    if (!row.owner_id && SEED_KINDS.has(row.kind)) return
    const isOwner = Boolean(uid && row.owner_id === uid)
    if (row.kind === 'ad') {
      const status = row.status || row.payload?.status || 'active'
      const payload = { ...row.payload, status }
      // sold/closed: faqat egaga; muddati o‘tgan: faqat egaga
      if (status !== 'active' && !isOwner) return
      if (payload.expires && String(payload.expires) < today && !isOwner) return
      if (row.hidden) {
        if (!isOwner) return
        row = { ...row, payload: { ...payload, _pending: true } }
      } else {
        row = { ...row, payload }
      }
    } else if (row.kind === 'job') {
      // Vakansiyalar (0069): yopilgan/yashirilgan — faqat egasiga
      const status = row.status || row.payload?.status || 'active'
      if ((status !== 'active' || row.hidden) && !isOwner) return
      row = { ...row, payload: { ...row.payload, status, ownerId: row.owner_id, ...(row.hidden ? { _pending: true } : {}) } }
    } else if (row.hidden) {
      // Yashirin (moderatsiyadagi/admin yashirgan) yozuvlar faqat egasiga, «moderatsiyada» belgisi bilan ko‘rinadi
      if (!isOwner) return
      row = { ...row, payload: { ...row.payload, _pending: true } }
    }
    if (row.owner_id) ownedRows.add(`${row.kind}:${row.id}`)
    if (isOwner) mineRows.add(`${row.kind}:${row.id}`)
    if (!grouped.has(row.kind)) grouped.set(row.kind, [])
    grouped.get(row.kind).push(row)
  })
  let changed = false
  targets.forEach(({ kind, list }) => {
    if (!Array.isArray(list)) return
    const rows = grouped.get(kind) || []
    rows.sort((a, b) => (a.sort_at || 0) - (b.sort_at || 0))
    // catalog_items bo‘sh bo‘lsa ham stomahub-curated qatorlarni o‘chirma (masalan, Foydali kanallar).
    const next = mergeCatalogList(list, rows.map((row) => row.payload))
    // id bir xil bo‘lsa ham tahrirlangan yozuv yangilanishi kerak (masalan, vakansiya matni/holati)
    const same = list.length === next.length && list.every((item, i) => item?.id === next[i]?.id && JSON.stringify(item) === JSON.stringify(next[i]))
    if (same && list.length === next.length) return
    list.splice(0, list.length, ...next)
    changed = true
  })
  if (changed) {
    catalogVersion += 1
    catalogListeners.forEach((listener) => listener())
  }
}

export function isDemoUser() {
  return uid === DEMO_ORGANIZER_ID
}

function boot() {
  loadCatalog()
  if (!supabase) return
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshBlobs().catch(() => {})
    })
  }
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
      bootAccount(session?.user?.id || null)
    }
  })
}

boot()

export async function uploadAvatar(dataUrl) {
  if (!supabase || !uid || !String(dataUrl).startsWith('data:')) return dataUrl
  const [meta, b64] = String(dataUrl).split(',')
  const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/jpeg'
  const binary = atob(b64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  const ext = mime.includes('png') ? 'png' : 'jpg'
  const path = `${uid}/avatar.${ext}`
  const { error } = await supabase.storage.from('avatars').upload(path, bytes, { contentType: mime, upsert: true })
  if (error) throw error
  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  return `${data.publicUrl}?v=${Date.now()}`
}
