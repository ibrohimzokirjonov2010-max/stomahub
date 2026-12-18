// Shifokor hisobotlari — sof hisob (Hisobotlar sahifasi ishlatadi, node testlari bevosita import qiladi).
import { debtSummary, isLivePayment } from './clinicMoney.js'
import { normStatus } from './visitStatus.js'
import { tashkentToday } from './tashkentDate.js'

const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek']
// To‘lov qatoridagi umumiy nomlar — bu xizmat nomi emas (reja yoki umumiy hisob)
const GENERIC = /^(davolash rejasi|umumiy hisob|davolash|boshqa|to‘lov|to'lov)$/i

export function isoOf(date) {
  const s = String(date || '')
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s.slice(0, 10)
}

// Sof sana arifmetikasi (UTC yarim tun) — vaqt zonasiga bog‘liq emas; bugungi sana tashkentToday() dan olinadi
export const shiftIso = (iso, days) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

const monthEnd = (iso) => {
  const [y, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** Oy / Yil — butun oy / yil (shu oyning keyingi kunlaridagi qabullar ham "Oy" hisobotiga kiradi). */
export function periodRange(period, today) {
  if (period === 'today') return [today, today]
  if (period === 'week') return [shiftIso(today, -6), today]
  if (period === 'month') return [`${today.slice(0, 7)}-01`, monthEnd(today)]
  if (period === 'year') return [`${today.slice(0, 4)}-01-01`, `${today.slice(0, 4)}-12-31`]
  return ['0000-00-00', '9999-12-31']
}

/** Qabuldagi xizmatlar: yangi `services` ro‘yxati yoki eski bitta `service` / `price`. */
export function servicesOfVisit(v) {
  if (Array.isArray(v?.services) && v.services.length) {
    return v.services.filter((s) => s && s.name).map((s) => ({ name: String(s.name).trim(), price: Number(s.price) || 0 }))
  }
  return String(v?.service || '').split(',').map((x) => x.trim()).filter(Boolean)
    .map((name, i, all) => ({ name, price: all.length === 1 ? Number(v.price) || 0 : 0 }))
}

/**
 * Xizmatlar reytingi — haqiqiy xizmat nomlari bo‘yicha:
 *   1) davrda yakunlangan qabullardagi xizmatlar; 2) qabulga bog‘lanmagan, davrda bajarilgan reja bosqichlari.
 * Hech biri bo‘lmasa — to‘lovdagi xizmat nomi (umumiy "Davolash rejasi" kabi nomlarsiz).
 */
export function topServices({ visits = [], plans = [], payments = [], inRange }) {
  const services = {}
  const add = (name, sum) => {
    const k = String(name || '').trim()
    if (!k) return
    services[k] = services[k] || { name: k, count: 0, sum: 0 }
    services[k].count += 1
    services[k].sum += Number(sum) || 0
  }
  const doneVisits = visits.filter((v) => v && inRange(v.date) && normStatus(v.status) === 'yakun')
  const doneIds = new Set(doneVisits.map((v) => v.id))
  doneVisits.forEach((v) => servicesOfVisit(v).forEach((s) => add(s.name, s.price)))
  plans.forEach((p) => (p?.stages || []).forEach((s) => {
    if (s.status !== 'bajarildi' || !s.date || !inRange(s.date)) return
    if ((s.doneVisitId && doneIds.has(s.doneVisitId)) || (s.visitId && doneIds.has(s.visitId))) return
    add(s.title, s.price)
  }))
  if (!Object.keys(services).length) {
    payments.filter((p) => isLivePayment(p) && inRange(p.date) && !GENERIC.test(String(p.service || '').trim())).forEach((p) => add(p.service, p.amount))
  }
  return Object.values(services).sort((a, b) => b.sum - a.sum || b.count - a.count).slice(0, 5)
}

/** Pure aggregation, unit-testable. */
export function buildReport({ payments = [], visits = [], patients = [], plans = [], period = 'month', today = tashkentToday() }) {
  const [from, to] = periodRange(period, today)
  const inRange = (d) => { const i = isoOf(d); return i >= from && i <= to }
  const live = payments.filter((p) => isLivePayment(p) && inRange(p.date))
  const revenue = live.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const byMethod = {}
  live.forEach((p) => { byMethod[p.method || 'Naqd'] = (byMethod[p.method || 'Naqd'] || 0) + (Number(p.amount) || 0) })
  const vis = visits.filter((v) => v && inRange(v.date))
  const done = vis.filter((v) => normStatus(v.status) === 'yakun').length
  const cancelled = vis.filter((v) => ['bekor', 'kelmadi'].includes(normStatus(v.status))).length
  // Qarz — yagona hisob (src/clinicMoney.js): reja/hisob summasi − to‘langan, davrdan qat’i nazar (joriy holat)
  const debts = debtSummary({ patients, plans, payments }).debtors.map(({ id, name, phone, debt }) => ({ id, name, phone, debt }))
  // Daily (<= 31 days) or monthly series
  const series = []
  const span = period === 'year' || period === 'all' ? 'month' : 'day'
  const bucket = {}
  live.forEach((p) => { const k = span === 'day' ? isoOf(p.date) : isoOf(p.date).slice(0, 7); bucket[k] = (bucket[k] || 0) + (Number(p.amount) || 0) })
  if (span === 'day') {
    for (let d = from; d <= to; d = shiftIso(d, 1)) series.push({ k: d, label: `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`, v: bucket[d] || 0 })
  } else {
    Object.keys(bucket).sort().forEach((k) => series.push({ k, label: `${MON[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`, v: bucket[k] }))
  }
  return {
    from, to, revenue, count: live.length, avg: live.length ? Math.round(revenue / live.length) : 0,
    methods: Object.entries(byMethod).map(([id, sum]) => ({ id, sum })).sort((a, b) => b.sum - a.sum),
    services: topServices({ visits, plans, payments, inRange }),
    appointments: vis.length, done, cancelled,
    debts, debtTotal: debts.reduce((s, d) => s + d.debt, 0),
    series,
  }
}
