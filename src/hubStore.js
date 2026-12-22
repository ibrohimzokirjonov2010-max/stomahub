import { fixCaps } from './lib/displayText'
import { useSyncExternalStore } from 'react'
import { FACES, IMG } from './organizer/data'
import { seminars as CATALOG } from './seminarsData'
import { friendlySupabaseError, supabase } from './supabaseClient'
import { tashkentClock, tashkentDate } from './time'
import { tashkentToday } from './tashkentDate'
import { isPast, isTestSeminar } from './organizer/reconcile'
import { promoDiscount } from './organizer/status'
import { dayCount } from './programDays'
import { feeOf, rateOf } from './lib/commissionCore'
import {
  checkPromoRemote, pullHub, pushCancel, pushCert, pushCertRows, pushDeleteSeminar, pushVisibility, pushCheckIn, pushConfirm, pushConfirmPayment, pushDuplicate, pushMessage,
  pushParticipant, pushPromo, pushRefund, pushRemoveParticipant, pushRequisite, pushSeminar,
  pushSettingsBundle, pushSpeaker, pushTickets, pushWithdraw, remoteRegister, subscribeHub,
} from './hubRemote'

/** To'lovning komissiyasi — to'lovda saqlangan foiz bo'yicha (0087), bo'lmasa eski foiz. */
export const paymentFee = (p) => feeOf(p?.sum, rateOf(p))

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const MON_CODE = ['YAN', 'FEV', 'MAR', 'APR', 'MAY', 'IYN', 'IYL', 'AVG', 'SEN', 'OKT', 'NOY', 'DEK']
const WEEK = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']
const TOPIC_CAT = {
  Implantologiya: 'impl', Endodontiya: 'endo', Ortodontiya: 'orto', Estetika: 'estet',
  Jarrohlik: 'surg', Bolalar: 'other', Parodontologiya: 'paro',
}
const listeners = new Set()

function isoFromLabel(label) {
  const m = String(label || '').toLowerCase().match(/(\d{1,2})-([a-zʻ'’]+)\s+(\d{4})/)
  if (!m) return '2026-11-24'
  const idx = MONTHS.findIndex((name) => name.startsWith(m[2].slice(0, 3)))
  return `${m[3]}-${String((idx >= 0 ? idx : 10) + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`
}

export function uzLong(iso) {
  if (!iso || !iso.includes('-')) return iso || ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${d}-${MONTHS[(m || 1) - 1]} ${y}`
}

function cityOf(place, address, fallback = 'Toshkent') {
  const blob = `${place || ''} ${address || ''}`
  return ['Toshkent', 'Samarqand', 'Buxoro', 'Andijon', 'Farg‘ona', 'Namangan', 'Nukus'].find((c) => blob.includes(c)) || fallback
}

const EMPTY = {
  v: 1,
  seminars: [],
  catalog: [],
  participants: [],
  payments: [],
  promos: [],
  certs: [],
  withdrawals: [],
  requisites: [],
  activity: [],
  reviews: [],
  speakers: [],
  settings: { name: '', email: '', notes: true, city: 'Toshkent' },
  marketing: { push: true, email: true, telegram: false, budget: '' },
  qrSound: true,
  messages: [],
  myRegistrations: [],
  loading: true,
  ready: false,
  error: '',
}

export function newestSeminar(list) {
  const rows = list || []
  if (!rows.length) return null
  return rows.reduce((best, s) => ((Number(s.updatedAt) || 0) > (Number(best.updatedAt) || 0) ? s : best))
}

let state = { ...EMPTY }
let epoch = 0
let refreshTimer = null
let stopListen = () => {}

function commit(next) {
  state = next
  listeners.forEach((l) => l())
}

function publishMine(rows) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('stomahub-registrations', { detail: rows || [] }))
}

function scheduleRefresh() {
  const seen = epoch
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(async () => {
    try {
      const next = await pullHub()
      if (seen !== epoch) return
      commit({ ...next, loading: false, ready: true, error: '' })
      publishMine(next.myRegistrations)
    } catch (error) {
      if (seen !== epoch) return
      commit({ ...state, loading: false, ready: true, error: friendlySupabaseError(error) })
    }
  }, 250)
}

function remote(task) {
  const seen = epoch
  Promise.resolve().then(task).then(() => {
    if (seen === epoch) scheduleRefresh()
  }).catch((error) => {
    commit({ ...state, error: friendlySupabaseError(error) })
    scheduleRefresh()
  })
}

export function retryHub() {
  return hydrate()
}

let hydratedFor = null
async function hydrate() {
  const seen = epoch
  // Bir xil foydalanuvchi uchun qayta yuklash fonda bo‘ladi — kabinet qayta "yuklanmoqda" holatiga tushmaydi
  const { data } = await supabase.auth.getSession().catch(() => ({ data: {} }))
  const who = data?.session?.user?.id || 'anon'
  const silent = state.ready && hydratedFor === who
  if (!silent) commit({ ...(hydratedFor && hydratedFor !== who ? EMPTY : state), loading: true, ready: hydratedFor === who && state.ready, error: '' })
  hydratedFor = who
  try {
    const next = await pullHub()
    if (seen !== epoch) return
    commit({ ...next, loading: false, ready: true, error: '' })
    publishMine(next.myRegistrations)
  } catch (error) {
    if (seen !== epoch) return
    commit({ ...state, loading: false, ready: true, error: friendlySupabaseError(error) })
  }
}

function boot() {
  if (!supabase) {
    commit({ ...EMPTY, loading: false, ready: true, error: 'Supabase sozlanmagan. VITE_SUPABASE_URL va VITE_SUPABASE_ANON_KEY ni kiriting.' })
    return
  }
  const listen = () => {
    stopListen()
    stopListen = subscribeHub(() => scheduleRefresh())
  }
  listen()
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
      listen()
      hydrate()
    }
  })
}
boot()

function patch(fn) {
  epoch += 1
  commit(fn(state))
}

function rememberSettings() {
  const snap = getHub()
  remote(() => pushSettingsBundle({ settings: snap.settings, marketing: snap.marketing, qrSound: snap.qrSound }))
}

const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function getHub() { return state }
export function useHub() {
  return useSyncExternalStore(subscribe, getHub)
}

function nowLabel() {
  return tashkentClock()
}

function pushActivity(list, item) {
  return [{ ...item, time: item.time || nowLabel() }, ...list].slice(0, 24)
}

/** Wizard formasidan seminar yozuvi (sof funksiya — saqlamaydi). Ko‘rib chiqish bosqichi ham ishlatadi. */
export function seminarRecordFromForm(form, { publish, existing } = {}) {
  const name = String(form.name || '').trim()
  const tickets = form.tickets || []
  const nextId = existing?.id || `${name.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 36) || 'seminar'}-${Math.random().toString(36).slice(2, 6)}`
  const status = publish ? (existing && existing.status !== 'qoralama' ? existing.status : 'rejalashtirilgan') : 'qoralama'
  const seats = tickets.reduce((n, t) => n + (Number(t.seats || t.total) || 0), 0) || existing?.seats || 0
  const sold = existing?.sold || 0
  const mappedTickets = tickets.map((t) => {
    const total = Number(t.seats || t.total) || 0
    const soldN = t.sold || 0
    return {
      id: t.id, name: t.name, price: Number(t.price) || 0, seats: total, total, sold: soldN,
      left: Math.max(0, total - soldN), active: t.active !== false, perks: t.perks || [], icon: t.icon || 'gem', note: t.note || '',
      earlyPrice: Number(t.earlyPrice) || 0, earlyUntil: t.earlyUntil || '',
    }
  })
  const speakerName = form.speakers?.[0]?.name || existing?.speaker || 'Ma’ruzachi'
  const record = {
    ...(existing || {}),
    id: nextId,
    title: name,
    speaker: speakerName,
    date: uzLong(form.start),
    city: cityOf(form.place, form.address, existing?.city),
    format: /onlayn|online/i.test(form.format || '') && /gibrid|offline|oflayn/i.test(form.format || '') ? 'Gibrid' : /onlayn|online/i.test(form.format || '') ? 'Onlayn' : 'Oflayn',
    formatDetail: form.format || 'Offline (joyida)',
    days: `${dayCount(form.start, form.end || form.start)} kunlik seminar`,
    sold,
    seats: Math.max(seats, sold),
    revenue: existing?.revenue || 0,
    status,
    published: !!publish,
    badge: status === 'qoralama' ? 'Qoralama' : status === 'bekor' ? 'Bekor qilingan' : status === 'yakunlangan' ? 'Yakunlangan' : status === 'jarayonda' ? 'Jarayonda' : 'Rejalashtirilgan',
    image: String(form.cover || '').startsWith('data:') ? (existing?.image || form.cover) : (form.cover || existing?.image || IMG.teeth),
    cover: form.cover || existing?.cover || IMG.teeth,
    topic: form.topic || existing?.topic || 'Boshqa',
    about: form.about,
    category: form.category,
    tags: form.tags || [],
    start: form.start,
    startTime: form.startTime || '10:00',
    end: form.end || form.start,
    endTime: form.endTime || '18:00',
    place: form.place,
    address: form.address || '',
    lat: form.lat ?? null, lng: form.lng ?? null,
    placeImg: form.placeImg || '',
    tickets: mappedTickets,
    speakers: form.speakers || [],
    template: form.template || 'teal',
    wizardPromos: form.promos || [],
    form: { ...form, tickets, speakers: form.speakers || [], promos: form.promos || [] },
    held: existing?.held || false,
    checked: existing?.checked || 0,
    updatedAt: Date.now(),
  }
  return record
}

export function saveSeminar(form, { publish, id } = {}) {
  const name = String(form.name || '').trim()
  if (name.length < 3) return { ok: false, error: 'Seminar nomini kiriting' }
  if (String(form.about || '').trim().length < 10) return { ok: false, error: 'Qisqa tavsif kamida 10 belgi bo‘lsin' }
  if (!form.start) return { ok: false, error: 'Sana kiriting' }
  if (!String(form.place || '').trim()) return { ok: false, error: 'Joyni kiriting' }
  const tickets = form.tickets || []
  if (publish && !tickets.length) return { ok: false, error: 'Kamida bitta chipta turi kerak' }

  const existing = id ? state.seminars.find((s) => s.id === id) : null
  const record = seminarRecordFromForm(form, { publish, existing })
  const nextId = record.id
  const promos = [...state.promos]
  ;(form.promos || []).filter((p) => p.on !== false && p.code).forEach((p) => {
    const code = String(p.code).toUpperCase()
    const pct = Number(String(p.off || p.value || '').replace(/[^\d]/g, '')) || 0
    const kind = /so‘m|som|sum/i.test(String(p.off || '')) || p.kind === 'summa' ? 'summa' : 'foiz'
    const row = {
      id: p.id || `pr-${code}`,
      code,
      name: p.note || code,
      kind,
      value: pct,
      used: promos.find((x) => x.code === code && (x.seminar === nextId || x.seminar === 'all'))?.used || 0,
      limit: Number(p.limit) || 100,
      from: p.from || 'bugun',
      to: p.to || p.note || 'ochiq',
      status: p.on === false ? 'nofaol' : 'faol',
      seminar: nextId,
    }
    const i = promos.findIndex((x) => x.code === code && (x.seminar === nextId || x.seminar === 'all'))
    if (i >= 0) promos[i] = { ...promos[i], ...row, id: promos[i].id }
    else promos.unshift(row)
  })
  patch((s) => ({
    ...s,
    seminars: existing ? s.seminars.map((x) => (x.id === nextId ? record : x)) : [record, ...s.seminars],
    promos,
    activity: pushActivity(s.activity, {
      icon: 'cal',
      title: publish ? 'Seminar moderatsiyaga yuborildi' : 'Qoralama saqlandi',
      text: name,
    }),
  }))
  const snap = getHub()
  remote(() => pushSeminar(snap.seminars.find((item) => item.id === nextId), snap.promos.filter((item) => item.seminar === nextId), { isNew: !existing }))
  return { ok: true, id: nextId }
}

export function cancelSeminar(id, reason) {
  patch((s) => {
    let drop = 0
    const payments = s.payments.map((p) => {
      if (p.seminarId !== id || p.state !== 'ok') return p
      drop += Number(p.sum) || 0
      return { ...p, state: 'refund' }
    })
    return {
      ...s,
      payments,
      seminars: s.seminars.map((x) => (x.id === id ? {
        ...x,
        status: 'bekor',
        published: true,
        badge: 'Bekor qilingan',
        cancelReason: reason || '',
        revenue: Math.max(0, (x.revenue || 0) - drop),
      } : x)),
      activity: pushActivity(s.activity, { icon: 'cal', title: 'Seminar bekor qilindi', text: s.seminars.find((x) => x.id === id)?.title || id }),
    }
  })
  remote(() => pushCancel(id, reason))
}

export function setSeminarVisible(id, visible) {
  patch((s) => ({
    ...s,
    seminars: s.seminars.map((x) => (x.id === id ? { ...x, published: !!visible } : x)),
    activity: pushActivity(s.activity, { icon: 'cal', title: visible ? 'Seminar ko‘rsatildi' : 'Seminar yashirildi', text: s.seminars.find((x) => x.id === id)?.title || id }),
  }))
  remote(() => pushVisibility(id, !!visible))
}

export function deleteSeminar(id) {
  const sem = state.seminars.find((x) => x.id === id)
  if (!sem) return { ok: false, error: 'Seminar topilmadi' }
  const people = state.participants.filter((p) => p.seminarId === id).length
  if ((sem.sold || 0) > 0 || people > 0) return { ok: false, error: 'Ro‘yxatdan o‘tganlar bor — o‘chirish o‘rniga bekor qiling' }
  patch((s) => ({
    ...s,
    seminars: s.seminars.filter((x) => x.id !== id),
    promos: s.promos.filter((p) => p.seminar !== id),
    activity: pushActivity(s.activity, { icon: 'cal', title: 'Seminar o‘chirildi', text: sem.title }),
  }))
  remote(() => pushDeleteSeminar(id))
  return { ok: true }
}

export function duplicateSeminar(id) {
  const src = state.seminars.find((s) => s.id === id)
  if (!src) return null
  const copyId = `${src.id}-nusxa-${Math.random().toString(36).slice(2, 5)}`
  const copy = {
    ...src,
    id: copyId,
    title: `${src.title} (nusxa)`,
    status: 'qoralama',
    published: false,
    badge: 'Qoralama',
    sold: 0,
    revenue: 0,
    checked: 0,
    held: false,
    updatedAt: Date.now(),
    form: src.form ? { ...src.form, name: `${src.title} (nusxa)` } : undefined,
    tickets: (src.tickets || []).map((t) => ({ ...t, id: `${t.id}-c`, sold: 0, left: t.seats || t.total })),
  }
  patch((s) => ({ ...s, seminars: [copy, ...s.seminars] }))
  remote(() => pushDuplicate(copy))
  return copyId
}

// "Oldingi seminardan nusxa olish": barcha maydonlar, dastur, chiptalar, ma’ruzachilar ko‘chiriladi;
// sana va joy tozalanadi. Natija — yangi (saqlanmagan) forma; saqlansa qoralama bo‘ladi.
export function seminarFormCopy(id) {
  const src = state.seminars.find((s) => s.id === id)
  if (!src) return null
  const base = src.form || {
    name: src.title, about: src.about || '', topic: src.topic, format: src.formatDetail, category: src.category,
    tags: src.tags || [], cover: src.cover || src.image, thumbs: [], tickets: src.tickets || [], speakers: src.speakers || [],
    template: src.template || 'teal', promos: [],
  }
  const stamp = Math.random().toString(36).slice(2, 6)
  return {
    ...base,
    name: `${base.name || src.title} (nusxa)`,
    start: '', end: '', startTime: base.startTime || '10:00', endTime: base.endTime || '18:00',
    place: '', address: '', lat: null, lng: null, placeImg: '', city: '',
    tickets: (base.tickets || []).map((t) => ({ ...t, id: `${t.id}-${stamp}`, sold: 0, earlyUntil: '', earlyPrice: t.earlyPrice || '' })),
    speakers: (base.speakers || []).map((sp) => ({ ...sp })),
    program: (base.program || []).map((r) => ({ ...r })),
    promos: [],
  }
}

export function confirmHeld(id) {
  const real = id === 'implant' ? 'implant-nov' : id
  patch((s) => ({
    ...s,
    seminars: s.seminars.map((x) => (x.id === real ? { ...x, status: 'yakunlangan', held: true, published: true, badge: 'Yakunlangan' } : x)),
    activity: pushActivity(s.activity, { icon: 'award', title: 'Seminar o‘tkazilgani tasdiqlandi', text: s.seminars.find((x) => x.id === real)?.title || real }),
  }))
  remote(() => pushConfirm(real))
}

export function addParticipant(row) {
  const id = row.id || Date.now()
  const person = { arrived: false, pay: 'paid', code: `QR-${id}`, avatar: FACES[id % FACES.length], ...row, id }
  patch((s) => ({
    ...s,
    participants: [person, ...s.participants],
    seminars: bumpSeminar(s.seminars, person.seminarId, { sold: person.pay === 'cancel' ? 0 : 1 }),
    activity: pushActivity(s.activity, { icon: 'user', title: `${person.name} qo‘shildi`, text: 'Ishtirokchi' }),
  }))
  remote(() => pushParticipant(person))
  return person
}

export function removeParticipant(id) {
  patch((s) => {
    const p = s.participants.find((x) => x.id === id)
    return {
      ...s,
      participants: s.participants.filter((x) => x.id !== id),
      seminars: p ? bumpSeminar(s.seminars, p.seminarId, { sold: -1 }) : s.seminars,
    }
  })
  remote(() => pushRemoveParticipant(id))
}

function bumpSeminar(list, id, { sold = 0, revenue = 0, checked = 0 } = {}) {
  return list.map((s) => {
    if (s.id !== id) return s
    const nextSold = Math.max(0, (s.sold || 0) + sold)
    const tickets = (s.tickets || []).map((t, i) => (i === 0 ? { ...t, sold: Math.max(0, (t.sold || 0) + sold), left: Math.max(0, (t.seats || t.total || 0) - Math.max(0, (t.sold || 0) + sold)) } : t))
    return { ...s, sold: nextSold, seats: Math.max(s.seats || 0, nextSold), revenue: Math.max(0, (s.revenue || 0) + revenue), checked: Math.max(0, (s.checked || 0) + checked), tickets }
  })
}

/** Tashkilotchi naqd/o‘tkazma to‘lovni qabul qildi: "Kutilmoqda" → "To‘langan" (server RPC orqali). */
export function confirmPayment(id) {
  const person = state.participants.find((p) => p.id === id)
  if (!person || person.pay !== 'wait') return null
  patch((s) => ({
    ...s,
    participants: s.participants.map((p) => (p.id === id ? { ...p, pay: 'paid' } : p)),
    payments: s.payments.map((p) => (p.participantId === id && p.state === 'wait' ? { ...p, state: 'ok' } : p)),
    activity: pushActivity(s.activity, { icon: 'wallet', title: `${person.name} — to‘lov tasdiqlandi`, text: s.seminars.find((x) => x.id === person.seminarId)?.title || '' }),
  }))
  remote(() => pushConfirmPayment(id))
  return { ...person, pay: 'paid' }
}

export function checkIn(id) {
  const person = state.participants.find((p) => p.id === id)
  if (!person) return null
  if (person.arrived) return person
  patch((s) => ({
    ...s,
    participants: s.participants.map((p) => (p.id === id ? { ...p, arrived: true } : p)),
    seminars: bumpSeminar(s.seminars, person.seminarId, { checked: 1 }),
    activity: pushActivity(s.activity, { icon: 'qr', title: `${person.name} — Keldi`, text: s.seminars.find((x) => x.id === person.seminarId)?.title || '' }),
  }))
  remote(() => pushCheckIn(id))
  return { ...person, arrived: true }
}

function matchPerson(pool, text) {
  const q = String(text || '').trim().toLowerCase()
  if (q.length < 2) return null
  const byCode = pool.find((p) => p.code && q.includes(String(p.code).toLowerCase()))
  if (byCode) return byCode
  const pay = state.payments.find((p) => (p.id && q.includes(String(p.id).toLowerCase())) || (p.code && q.includes(String(p.code).toLowerCase())))
  if (pay) {
    const person = pool.find((p) => p.id === pay.participantId || (p.code && p.code === pay.code) || (p.seminarId === pay.seminarId && p.phone === pay.phone && p.name === pay.who))
    if (person) return person
  }
  if (q.length >= 3) return pool.find((p) => `${p.name} ${p.phone} ${p.email} ${p.code || ''}`.toLowerCase().includes(q)) || null
  return null
}

export function checkInPayload(seminarId, raw) {
  const text = String(raw || '').trim()
  if (text.length < 2) return { ok: false, error: 'Ism yoki kod kiriting' }
  const mine = state.participants.filter((p) => !seminarId || p.seminarId === seminarId)
  const sem = seminarId ? state.seminars.find((s) => s.id === seminarId) : null
  if (sem?.start) {
    const today = tashkentToday()
    const end = sem.end && sem.end > sem.start ? sem.end : sem.start
    if (today < sem.start) return { ok: false, error: `Check-in seminar kuni (${sem.start}) ochiladi` }
    if (today > end) return { ok: false, error: 'Seminar yakunlangan — check-in yopilgan' }
  }
  const hit = matchPerson(mine, text)
  if (hit) {
    if (hit.pay === 'cancel') return { ok: false, error: `${hit.name}: ro‘yxatdan o‘tish bekor qilingan` }
    if (hit.arrived) return { ok: true, person: hit, already: true }
    return { ok: true, person: checkIn(hit.id) }
  }
  if (seminarId) {
    const other = matchPerson(state.participants.filter((p) => p.seminarId !== seminarId), text)
    if (other && ((other.code && text.toLowerCase().includes(String(other.code).toLowerCase())) || state.payments.some((p) => p.participantId === other.id && text.toLowerCase().includes(String(p.id).toLowerCase())))) {
      return { ok: false, error: 'Bu chipta boshqa seminar uchun' }
    }
  }
  return { ok: false, error: 'Ishtirokchi topilmadi' }
}

export function checkInQuery(seminarId, query) {
  const res = checkInPayload(seminarId, query)
  return res.ok ? res.person : null
}

// 0045: ommaviy sahifalar uchun — avval mahalliy (tashkilotchi o‘z kodlari / demo), keyin server check_promo
export async function checkPromo(code, seminarId, amount, ticketId = '') {
  const c = String(code || '').trim().toUpperCase()
  if (!c) return { ok: false, error: 'Promokodni kiriting' }
  if (!(Number(amount) > 0)) return { ok: false, error: 'Bepul chiptaga promokod qo‘llanmaydi' }
  const local = quotePromo(c, seminarId, amount)
  if (local.ok || !supabase) return local
  const res = await checkPromoRemote(c, seminarId, amount, ticketId)
  if (!res) return local
  if (!res.ok) return { ok: false, error: res.error || 'Promokod topilmadi yoki muddati o‘tgan' }
  const discount = Number(res.discount) || 0
  // 0060 dan oldingi server summa chegirmani narx bilan cheklab yuborardi — mijoz tomonida ham rad etamiz
  if (res.kind === 'summa' && Number(res.value) > Number(amount)) return { ok: false, error: 'Promokod chegirmasi chipta narxidan katta' }
  if (res.kind === 'foiz' && (Number(res.value) <= 0 || Number(res.value) > 100)) return { ok: false, error: 'Promokod noto‘g‘ri sozlangan' }
  return { ok: true, discount: Math.min(discount, Number(amount)), kind: res.kind, value: Number(res.value) || 0 }
}

/** Promokod qiymati qoidalari (tashkilotchi formasi va mijoz tekshiruvi uchun bir xil). */
export function promoValueError(kind, value, maxPrice = 0) {
  const v = Number(value)
  if (!(v > 0)) return kind === 'summa' ? 'Chegirma summasi 0 dan katta bo‘lsin' : 'Chegirma foizi 1–100 oralig‘ida bo‘lsin'
  if (kind !== 'summa' && v > 100) return 'Chegirma foizi 100% dan oshmasin'
  if (kind === 'summa' && maxPrice > 0 && v > maxPrice) return `Chegirma chipta narxidan (${maxPrice.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} so‘m) katta bo‘lmasin`
  return ''
}

export function quotePromo(code, seminarId, amount) {
  if (!state.ready) return { ok: false, error: 'Ma’lumotlar yuklanmoqda' }
  const c = String(code || '').trim().toUpperCase()
  if (!c) return { ok: false, error: 'Promokodni kiriting' }
  const same = state.promos.filter((x) => x.code.toUpperCase() === c)
  const live = same.filter((x) => x.status === 'faol')
  const p = live.find((x) => !x.seminar || x.seminar === 'all' || x.seminar === seminarId)
  if (!p) {
    if (!same.length || !live.length) return { ok: false, error: 'Promokod topilmadi yoki muddati o‘tgan' }
    if (live.some((x) => x.seminar && x.seminar !== 'all' && x.seminar !== seminarId)) return { ok: false, error: 'Promokod bu seminar uchun emas' }
    return { ok: false, error: 'Promokod limiti tugagan' }
  }
  if (Number(p.limit) && Number(p.used) >= Number(p.limit)) return { ok: false, error: 'Promokod limiti tugagan' }
  const bad = promoValueError(p.kind, p.value, Number(amount) || 0)
  if (bad) return { ok: false, error: p.kind === 'summa' ? 'Promokod chegirmasi chipta narxidan katta' : 'Promokod noto‘g‘ri sozlangan' }
  // chegirma hech qachon chipta narxidan oshmaydi (server register_sale ham rad etadi)
  const discount = promoDiscount(p.kind, p.value, amount)
  return { ok: true, discount, promo: p, kind: p.kind, value: Number(p.value) || 0 }
}

function touchSeminar(list, seminar) {
  if (!seminar?.id) return list
  return list.map((item) => (item.id === seminar.id ? {
    ...item,
    sold: seminar.sold,
    revenue: Number(seminar.revenue) || 0,
    checked: seminar.checked,
    seats: seminar.seats,
    tickets: (item.tickets || []).map((ticket) => {
      const hit = seminar.ticketId ? String(ticket.id) === String(seminar.ticketId) : ticket.name === seminar.ticketName
      const sold = hit ? (ticket.sold || 0) + 1 : ticket.sold
      return hit ? { ...ticket, sold, left: Math.max(0, (ticket.seats || ticket.total || 0) - sold) } : ticket
    }),
  } : item))
}

export async function registerSale(input) {
  const pool = [...(state.catalog || []), ...state.seminars]
  const sem = pool.find((item) => item.id === input.seminarId)
  if (sem?.status === 'bekor') return { ok: false, error: 'Seminar bekor qilingan' }
  if (sem?.regClosed || sem?.past) return { ok: false, error: 'Seminar yakunlangan — ro‘yxat yopiq' }
  if (!supabase) return { ok: false, error: state.error || 'Supabase sozlanmagan' }
  // Ro‘yxat faqat kirgan foydalanuvchi uchun (server ham 0070 bilan talab qiladi)
  const { data: auth } = await supabase.auth.getSession()
  if (!auth?.session?.user) return { ok: false, error: 'Seminarga yozilish uchun hisobingizga kiring', needLogin: true }
  const res = await remoteRegister(input)
  if (!res.ok) return res
  const person = res.person
  const payment = res.payment
    ? { ...res.payment, code: res.payment.code || person?.code || '', participantId: res.payment.participantId ?? person?.id }
    : null
  patch((s) => ({
    ...s,
    participants: person ? [person, ...s.participants.filter((item) => item.id !== person.id)] : s.participants,
    payments: payment ? [payment, ...s.payments.filter((item) => item.id !== payment.id)] : s.payments,
    seminars: touchSeminar(s.seminars, { ...res.seminar, ticketName: person?.ticket, ticketId: input.ticketId }),
    catalog: touchSeminar(s.catalog || [], { ...res.seminar, ticketName: person?.ticket, ticketId: input.ticketId }),
    promos: res.promoId ? s.promos.map((item) => (String(item.id) === String(res.promoId) ? { ...item, used: (item.used || 0) + 1 } : item)) : s.promos,
    activity: pushActivity(s.activity, { icon: 'pay', title: res.pending ? 'Yangi ro‘yxat (to‘lov kutilmoqda)' : 'Ro‘yxatdan o‘tdi', text: `${person?.name || ''} — ${(res.paid || 0).toLocaleString('ru-RU')} so‘m` }),
  }))
  scheduleRefresh()
  return { ok: true, paid: res.paid, gross: res.gross, discount: res.discount, person, payment, pending: res.pending }
}

export function refundPayment(id) {
  patch((s) => {
    const pay = s.payments.find((p) => p.id === id)
    if (!pay || pay.state === 'refund') return s
    return {
      ...s,
      payments: s.payments.map((p) => (p.id === id ? { ...p, state: 'refund' } : p)),
      seminars: bumpSeminar(s.seminars, pay.seminarId, { revenue: -(pay.sum || 0) }),
      activity: pushActivity(s.activity, { icon: 'pay', title: 'To‘lov qaytarildi', text: pay.who }),
    }
  })
  remote(() => pushRefund(id))
}

export function saveTickets(seminarId, tickets) {
  patch((s) => ({
    ...s,
    seminars: s.seminars.map((x) => {
      if (x.id !== seminarId) return x
      const seats = tickets.reduce((n, t) => n + (Number(t.seats || t.total) || 0), 0)
      return { ...x, tickets, seats: Math.max(seats, x.sold || 0), form: x.form ? { ...x.form, tickets } : x.form }
    }),
  }))
  remote(() => pushTickets(seminarId, tickets))
}

// Saqlash natijasi qaytariladi: muvaffaqiyat xabari faqat server tasdiqlagandan keyin ko‘rsatiladi,
// xato bo‘lsa lokal o‘zgarish bekor qilinadi (avval ham xato, ham "saqlandi" chiqardi).
export async function upsertPromo(row) {
  const before = state.promos
  patch((s) => {
    const i = s.promos.findIndex((p) => p.id === row.id)
    const promos = i >= 0 ? s.promos.map((p) => (p.id === row.id ? { ...p, ...row } : p)) : [row, ...s.promos]
    return { ...s, promos }
  })
  try {
    await pushPromo(getHub().promos.find((item) => item.id === row.id) || row)
    scheduleRefresh()
    return { ok: true }
  } catch (error) {
    patch((s) => ({ ...s, promos: before }))
    return { ok: false, error: friendlySupabaseError(error) }
  }
}

export async function withdraw(amount, requisite) {
  const w = walletOf(state)
  const n = Number(amount) || 0
  if (n < 1000) return { ok: false, error: 'Kamida 1 000 so‘m kiriting' }
  if (n > w.available) return { ok: false, error: 'Yechib olish mumkin bo‘lgan summadan oshmasin' }
  const saved = state.requisites.find((item) => String(item.id) === String(requisite))
  if (!saved) return { ok: false, error: 'Avval rekvizit qo‘shing' }
  const res = await pushWithdraw(n, saved.label || saved.detail || requisite)
  if (!res?.ok) return res || { ok: false, error: 'So‘rov yuborilmadi' }
  const row = { id: res.id || `w-${Date.now()}`, amount: n, card: saved.label || requisite, date: tashkentDate(), method: 'card' }
  patch((s) => ({
    ...s,
    withdrawals: [row, ...s.withdrawals],
    activity: pushActivity(s.activity, { icon: 'pay', title: 'Pul yechish so‘rovi', text: `${n.toLocaleString('ru-RU')} so‘m` }),
  }))
  scheduleRefresh()
  return { ok: true }
}

export function addRequisite(item) {
  patch((s) => ({ ...s, requisites: [...s.requisites, item] }))
  remote(() => pushRequisite(item))
}

/** Kelganligi tasdiqlangan (check-in) ishtirokchilar uchun sertifikat yozuvlarini yaratadi. */
export function generateCerts() {
  const have = new Set(state.certs.map((c) => `${c.seminarId}|${String(c.name || '').trim().toLowerCase()}`))
  const rows = []
  for (const p of state.participants) {
    if (!p.arrived || p.pay === 'cancel') continue
    const key = `${p.seminarId}|${String(p.name || '').trim().toLowerCase()}`
    if (have.has(key)) continue
    have.add(key)
    const sem = state.seminars.find((s) => s.id === p.seminarId)
    rows.push({ id: `cert-${p.id}`, name: p.name, clinic: p.clinic || '', seminar: sem?.title || '', seminarId: p.seminarId, avatar: p.avatar || '', state: 'none', code: '', date: '' })
  }
  if (!rows.length) return 0
  patch((s) => ({ ...s, certs: [...s.certs, ...rows] }))
  remote(() => pushCertRows(rows))
  return rows.length
}

/** Seminar boshlanish vaqti (Asia/Tashkent, UTC+5) — ms; sana yo‘q bo‘lsa null. */
export function seminarStartMs(sem) {
  const d = String(sem?.start || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null
  const t = /^\d{1,2}:\d{2}$/.test(String(sem?.startTime || '')) ? String(sem.startTime).padStart(5, '0') : '00:00'
  const ms = Date.parse(`${d}T${t}:00+05:00`)
  return Number.isFinite(ms) ? ms : null
}

/** Sertifikatni hozir berib bo‘lmasa sababini qaytaradi (seminar hali boshlanmagan) — QA2 #3. Server: 0049 trigger. */
export function certIssueBlock(id, now = Date.now()) {
  const c = state.certs.find((x) => x.id === id)
  if (!c) return ''
  const sem = state.seminars.find((x) => x.id === c.seminarId)
  const at = seminarStartMs(sem)
  if (at != null && now < at) return `Sertifikat seminar boshlangandan keyin beriladi (${uzLong(String(sem.start).slice(0, 10))}, ${sem.startTime || '00:00'})`
  return ''
}

export function issueCert(id) {
  if (certIssueBlock(id)) return null
  const code = `STH-2026-${String(id).padStart(4, '0')}`
  const date = uzLong(tashkentToday())
  patch((s) => ({
    ...s,
    certs: s.certs.map((c) => (c.id === id ? { ...c, state: 'done', code, date } : c)),
  }))
  remote(() => pushCert(id, code, date))
  return code
}

export function saveSettings(next) {
  patch((s) => ({ ...s, settings: { ...s.settings, ...next } }))
  rememberSettings()
}

export function saveMarketing(next) {
  patch((s) => ({ ...s, marketing: { ...s.marketing, ...next } }))
  rememberSettings()
}

export function addSpeaker(row) {
  patch((s) => ({ ...s, speakers: [...s.speakers, row] }))
  remote(() => pushSpeaker(row))
}

export function setQrSound(on) {
  patch((s) => ({ ...s, qrSound: on }))
  rememberSettings()
}

export function addMessage(text) {
  patch((s) => ({ ...s, messages: [...s.messages, { id: Date.now(), text, at: nowLabel() }] }))
  remote(() => pushMessage(text))
}

// Naqd to‘lov: pulni ishtirokchi tashkilotchiga to‘g‘ridan-to‘g‘ri beradi — platformada ushlab turilmaydi.
// Tashkilotchi platformaga faqat komissiya qarzdor.
export const isCashPayment = (p) => /naqd|cash/i.test(String(p?.method || ''))
// 0087: pul tashkilotchining o'zida (to'g'ridan-to'g'ri to'langan va u tasdiqlagan). Bunday to'lovdan
// platformaga faqat komissiya qarzi bo'ladi, yechib olinadigan balans bo'lmaydi.
export const isOrganizerSettled = (p) => p?.settledVia === 'organizer' || isCashPayment(p)

export function walletOf(s = state) {
  let cash = 0
  let cashDebt = 0
  let hold = 0
  let ready = 0
  let gross = 0
  let feeTotal = 0
  const paymentRows = []
  for (const p of s.payments) {
    if (p.state === 'wait') continue
    const sem = s.seminars.find((x) => x.id === p.seminarId)
    const sum = Number(p.sum) || 0
    const fee = p.state === 'ok' ? paymentFee(p) : 0
    const net = p.state === 'ok' ? sum - fee : 0
    if (p.state === 'ok') {
      gross += sum
      feeTotal += fee
    }
    let bucket = 'refund'
    if (p.state === 'ok' && isOrganizerSettled(p)) {
      cash += sum
      cashDebt += fee
      paymentRows.push({
        id: p.id, date: p.when, seminar: p.seminar, seminarId: p.seminarId, sum, fee, net, state: 'cash', who: p.who,
      })
      continue
    }
    // Pul faqat seminar o‘tkazilgani tasdiqlangach chiqariladi (avtomatik "Yakunlangan" holat pulni ochmaydi)
    if (p.state === 'ok' && (sem?.held || (sem?.dbStatus || sem?.status) === 'yakunlangan')) {
      bucket = 'paid'
      ready += net
    } else if (p.state === 'ok') {
      bucket = 'hold'
      hold += net
    }
    paymentRows.push({
      id: p.id, date: p.when, seminar: p.seminar, seminarId: p.seminarId, sum, fee, net, state: bucket, who: p.who,
    })
  }
  let transferred = 0
  const outs = s.withdrawals.map((w) => {
    transferred += w.amount
    ready -= w.amount
    return { id: w.id, date: w.date, seminar: `Pul yechish · **** ${w.card}`, seminarId: '', sum: w.amount, fee: 0, net: w.amount, state: 'paid', who: 'Yechish' }
  })
  return {
    hold,
    cash,
    cashDebt,
    available: Math.max(0, ready),
    transferred,
    gross,
    fee: feeTotal,
    net: Math.max(0, gross - feeTotal),
    rows: [...outs, ...paymentRows].slice(0, 80),
  }
}

export function moneyOf(s = state) {
  const w = walletOf(s)
  return {
    gross: w.gross,
    fee: w.fee,
    net: w.net,
    seminars: s.seminars.length,
    participants: s.participants.length,
  }
}

function daysBetween(a, b) {
  if (!a) return 1
  const d = Math.round((new Date(`${b || a}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000) + 1
  return Number.isFinite(d) && d > 0 ? d : 1
}

function spanHours(a = '10:00', b = '18:00', days = 1) {
  const toMin = (t) => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
  const diff = (toMin(b) - toMin(a)) * Math.max(1, days)
  return diff > 0 ? `${Math.round(diff / 6) / 10} soat${days > 1 ? ` (${days} kun)` : ''}` : ''
}

const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => String(x || '').trim()).filter(Boolean)

/** Early bird: belgilangan sanagacha (Toshkent, shu kun ham) arzon narx, keyin asosiy narx. */
export function earlyActive(t, today = tashkentToday()) {
  return !!(Number(t?.earlyPrice) > 0 && t?.earlyUntil && today <= t.earlyUntil)
}
export function currentPrice(t, today = tashkentToday()) {
  return earlyActive(t, today) ? Number(t.earlyPrice) : Number(t?.price) || 0
}

export function toPublic(s) {
  const [y, m, d] = (s.start || isoFromLabel(s.date)).split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  // Bepul (0 so‘m) chiptalar ham haqiqiy chipta — eng arzon real narx ko‘rsatiladi ("Bepul" agar 0)
  const active = (s.tickets || []).filter((t) => t.active !== false && t.name)
  const price = active.length ? Math.min(...active.map((t) => currentPrice(t))) : 0
  const seats = (s.tickets || []).reduce((n, t) => n + (Number(t.seats || t.total) || 0), 0) || s.seats || 30
  const sold = s.sold || 0
  const cat = TOPIC_CAT[s.topic] || 'other'
  const online = /onlayn|online/i.test(s.format || '') && !/gibrid|oflayn|offline/i.test(s.format || '')
  const hybrid = /gibrid/i.test(s.format || '') || (/onlayn|online/i.test(s.formatDetail || '') && /offline|oflayn/i.test(s.formatDetail || ''))
  return {
    id: s.id,
    cat,
    startIso: s.start || '',
    endIso: s.end && s.end > s.start ? s.end : (s.start || ''),
    day: String(d || 1).padStart(2, '0'),
    mon: MON_CODE[(m || 1) - 1],
    weekday: WEEK[date.getDay()],
    monthKey: `${y}-${String(m || 1).padStart(2, '0')}`,
    title: s.title,
    text: String(s.about || s.days || '').slice(0, 140),
    // To‘liq tavsif (mobil sahifa uchun — so‘z o‘rtasida kesilmaydi)
    aboutFull: String(s.about || '').trim(),
    city: fixCaps(s.city),
    place: fixCaps(s.place || s.city),
    time: `${s.startTime || '10:00'} – ${s.endTime || '18:00'}`,
    // Ko‘p kunlik seminar: kunlik soat × kunlar soni (oldin doim bir kun hisoblanardi)
    hours: Number(s.form?.hours) ? `${Number(s.form.hours)} soat` : spanHours(s.startTime, s.endTime, daysBetween(s.start, s.end)),
    dayCount: daysBetween(s.start, s.end),
    bring: listOf(s.form?.bring ? String(s.form.bring).split(/[\n,;]+/) : []),
    noSpeaker: !(s.speakers || []).some((sp) => sp?.name),
    speaker: {
      name: s.speakers?.[0]?.name || s.speaker,
      role: s.speakers?.[0]?.role || s.topic,
      avatar: s.speakers?.[0]?.avatar || FACES[0],
      years: s.speakers?.[0]?.years || '', clinic: s.speakers?.[0]?.clinic || '', certs: s.speakers?.[0]?.certs || '', degree: s.speakers?.[0]?.degree || '',
      bio: String(s.speakers?.[0]?.bio || '').trim(),
      userId: s.speakers?.[0]?.userId || s.speakers?.[0]?.user_id || '',
      doctorId: s.speakers?.[0]?.doctorId || s.speakers?.[0]?.doctor_id || s.speakers?.[0]?.mutaxassisId || '',
      profileId: s.speakers?.[0]?.profileId || s.speakers?.[0]?.profile_id || '',
    },
    cme: Number(s.form?.cmePoints) || 0,
    left: Math.max(0, seats - sold),
    seats,
    price,
    hasTickets: active.length > 0,
    organizerId: s.organizerId || s.organizer_id || '',
    tickets: active.map((t) => ({
      id: t.id, name: t.name, price: currentPrice(t), basePrice: Number(t.price) || 0, earlyPrice: Number(t.earlyPrice) || 0, earlyUntil: t.earlyUntil || '', earlyActive: earlyActive(t), seats: Number(t.seats || t.total) || 0, left: t.left, perks: t.perks || [],
    })),
    format: online ? 'Online' : hybrid ? 'Offline + jonli efir' : 'Offline',
    kind: s.category || '',
    image: s.cover && !String(s.cover).startsWith('data:') ? s.cover : (s.image || IMG.teeth),
    status: s.status,
    cancelled: s.status === 'bekor',
    // Faqat tashkilotchi kiritgan dastur / o‘rganiladigan mavzular (bo‘lmasa bo‘sh — sahifada bo‘lim yashiriladi)
    program: Array.isArray(s.program) ? s.program : Array.isArray(s.form?.program) ? s.form.program : [],
    learnList: Array.isArray(s.learn) ? s.learn : listOf(s.form?.learn),
    audience: listOf(s.form?.audience),
    includesList: listOf(s.form?.includes),
    practice: s.form?.practice || null,
    refundPolicy: String(s.form?.refundPolicy || '').trim(),
    liveSurgery: s.form?.liveSurgery?.on ? s.form.liveSurgery : null,
    cmeHours: Number(s.form?.cmeHours) || 0,
    cmePoints: Number(s.form?.cmePoints) || 0,
    orgName: s.form?.orgName || '',
    // Sahifadagi qo‘shimcha bloklar — faqat tashkilotchi kiritgan ma’lumot
    speakers: (s.speakers || []).filter((sp) => sp?.name).map((sp) => ({
      name: sp.name, role: sp.role || '', bio: String(sp.bio || '').trim(), avatar: sp.avatar && !/\/images\/avatar\.jpg$/.test(sp.avatar) ? sp.avatar : '',
      years: sp.years || '', clinic: sp.clinic || '', certs: sp.certs || '', degree: sp.degree || '',
      userId: sp.userId || sp.user_id || '',
      doctorId: sp.doctorId || sp.doctor_id || sp.mutaxassisId || '',
      profileId: sp.profileId || sp.profile_id || '',
    })),
    gallery: (s.gallery ?? s.form?.gallery ?? []).filter((x) => x && !/^(data|blob):/.test(x)),
    faq: (s.faq ?? s.form?.faq ?? []).filter((r) => r?.q && r?.a),
    venueNotes: listOf(s.venueNotes ?? s.form?.venueNotes),
    address: String(s.address || s.form?.address || '').trim(),
    placeImg: s.placeImg && !/^(data|blob):/.test(s.placeImg) ? s.placeImg : '',
    online,
    contactPhone: String(s.contactPhone ?? s.form?.contactPhone ?? '').trim(),
    contactTelegram: String(s.contactTelegram ?? s.form?.contactTelegram ?? '').trim(),
    // Holat har doim tugash sanasidan (Toshkent vaqti) hisoblanadi — DB status eskirgan bo‘lishi mumkin
    startIso: s.start || '',
    endIso: s.end || s.start || '',
    past: isPast(s),
    regClosed: !!(s.regClosed || s.past || isPast(s) || s.status === 'bekor' || s.status === 'yakunlangan'),
    organizer: true,
  }
}

/** Yaqinlashayotganlar (eng yaqini birinchi), keyin yakunlanganlar (eng yangisi birinchi). */
export const bySeminarDate = (a, b) => (a.past !== b.past ? (a.past ? 1 : -1) : (a.past ? -1 : 1) * String(a.startIso).localeCompare(String(b.startIso)))

export function publicRecords(s = state) {
  const source = Array.isArray(s.catalog) ? s.catalog : s.seminars
  const extra = source.filter((x) => x.published && x.status !== 'qoralama' && !isTestSeminar(x)).map(toPublic).sort(bySeminarDate)
  // Real-data mode: once hub hydrated from Supabase, never merge sample seminarsData seeds.
  if (s.ready || s.catalog?.length || s.seminars?.length) return extra
  return CATALOG.map((x) => ({ ...x }))
}

export function publicRecord(id, s = state) {
  return publicRecords(s).find((x) => x.id === id) || null
}

export function downloadText(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(a.href)
}

export function resetHub() {
  epoch += 1
  return hydrate()
}
