export const som = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')} so‘m`
export const num = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')
const pad = (n) => String(n).padStart(2, '0')
export const dmy = (d) => { const x = new Date(d); if (Number.isNaN(+x)) return '—'; return `${pad(x.getDate())}.${pad(x.getMonth() + 1)}.${x.getFullYear()}` }
export const hm = (d) => { const x = new Date(d); if (Number.isNaN(+x)) return ''; return `${pad(x.getHours())}:${pad(x.getMinutes())}` }
export const dmyhm = (d) => { const t = hm(d); return t ? `${dmy(d)}, ${t}` : dmy(d) }
export const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
export const monthTitle = (d) => `${MONTHS_UZ[d.getMonth()]} ${d.getFullYear()}`
export const rangeLabel = (from, to) => `${dmy(from)} - ${dmy(to)}`
/** To‘liq mask: raqam hech qachon ochiq ko‘rinmaydi. */
// Admin panel: administrator telefon va emailni to‘liq ko‘radi (maskalash yo‘q).
export const maskPhone = (p) => fullPhone(p)
export const maskEmail = (e) => {
  if (!e) return '—'
  return String(e)
}

/** To‘lov usuli yorliqlari (uzcard/humo — eski buyurtmalar uchun). */
export const PAY_LABEL = {
  cash: 'Naqd',
  naqd: 'Naqd',
  uzcard: 'UZCARD',
  humo: 'HUMO',
  click: 'Click',
  payme: 'Payme',
  card: 'UZCARD',
}
export const payLabel = (m) => PAY_LABEL[String(m || 'cash').toLowerCase()] || String(m || '—')

export const ORDER_STATUS = {
  yangi: { label: 'Yangi', tone: 'teal' },
  tasdiqlandi: { label: 'Tasdiqlangan', tone: 'blue' },
  tayyorlanmoqda: { label: 'Tayyorlanmoqda', tone: 'orange' },
  yetkazilmoqda: { label: 'Yuborilgan', tone: 'blue' },
  yetkazildi: { label: 'Yetkazilgan', tone: 'teal' },
  bekor_qilindi: { label: 'Bekor qilingan', tone: 'gray' },
}

export function monthBounds(d = new Date()) {
  const from = new Date(d.getFullYear(), d.getMonth(), 1)
  const to = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
  return { from, to }
}

export function daysInMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

const CASH = new Set(['cash', 'naqd'])
export const isCash = (m) => CASH.has(String(m || '').toLowerCase())
export const DISPUTE_STATUS = { open: 'Nizo ochiq', resolved_release: 'Hal qilindi — sotuvchiga', resolved_refund: 'Hal qilindi — qaytarildi' }
export const REFUND_METHOD = { payme: 'Payme kabineti', click: 'Click qaytarish', manual: 'Qo‘lda qaytarildi' }
export const PAYMENT_STATUS = {
  pending: 'Kutilmoqda', paid: 'To‘landi', held: 'Escrowda', released: 'Sotuvchiga o‘tkazildi', refund_pending: 'Qaytarish kutilmoqda',
  refunded: 'Qaytarildi', failed: 'Muvaffaqiyatsiz', cancelled: 'Bekor qilindi', unpaid: 'To‘lanmagan', wait: 'Kutilmoqda',
}
/** Naqd buyurtma yetkazilgan bo‘lsa, pul olingan (qaytarish/bekor holatlaridan tashqari). */
export const cashCollected = (ps, method, orderStatus) => isCash(method)
  && (['paid', 'released'].includes(String(ps || '')) || (orderStatus === 'yetkazildi' && !['refunded', 'refund_pending', 'failed'].includes(String(ps || ''))))
/** Uzbek label for an order's payment state; cash is never escrow. Delivered cash = paid. */
export const payStatusLabel = (ps, method, orderStatus) => {
  if (isCash(method)) {
    if (cashCollected(ps, method, orderStatus)) return 'To‘landi (naqd)'
    if (ps === 'refunded') return 'Qaytarildi'
    return ps === 'failed' || orderStatus === 'bekor_qilindi' ? 'Bekor qilindi' : 'Kutilmoqda (naqd)'
  }
  return PAYMENT_STATUS[String(ps || '').toLowerCase()] || (ps ? String(ps) : '—')
}
const PS_TONE = { held: 'blue', paid: 'blue', released: 'teal', refund_pending: 'orange', refunded: 'gray', failed: 'gray', pending: 'gray' }
export const payStatusTone = (ps, method, orderStatus) => {
  if (isCash(method)) return cashCollected(ps, method, orderStatus) ? 'teal' : 'gray'
  return PS_TONE[ps] || 'gray'
}

/** Dashboard: haqiqiy to‘lov usullari (by_method yoki so‘nggi buyurtmalardan). Hammasi naqd bo‘lsa — "Naqd". */
export function payMethodsText(byMethod = [], recent = []) {
  const src = (Array.isArray(byMethod) && byMethod.length ? byMethod.filter((m) => Number(m.count ?? 1) > 0).map((m) => m.method) : (recent || []).map((o) => o?.payment_method))
    .filter((m) => m && String(m).toLowerCase() !== 'boshqa')
  const labels = [...new Set(src.map((m) => payLabel(m)))]
  if (!labels.length) return 'To‘lovlar hali yo‘q'
  if (labels.length === 1 && labels[0] === 'Naqd') return 'Naqd'
  return labels.join(' / ')
}

/** Grafik o‘qi: 4 ta teng qadam, qadam "chiroyli" son (1/2/2,5/5 × 10^n). */
export function niceScale(max, steps = 4) {
  const m = Math.max(0, Number(max) || 0)
  if (m <= 0) return { top: steps, step: 1 }
  const raw = m / steps
  const p = 10 ** Math.floor(Math.log10(raw))
  const n = raw / p
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
  return { top: step * steps, step }
}
const dec = (n, d = 2) => { const r = Number(n.toFixed(d)); return String(r).replace('.', ',') }
/** O‘q yorlig‘i: kasr kerak bo‘lsa saqlanadi ("1,5 mln"), shuning uchun qadamlar bir xil chiqmaydi. */
export const axisSom = (v) => {
  const x = Math.abs(Number(v) || 0)
  if (x >= 1e9) return `${dec(v / 1e9)} mlrd`
  if (x >= 1e6) return `${dec(v / 1e6)} mln`
  if (x >= 1e4) return `${dec(v / 1e3, 1)} ming`
  return dec(v, 0)
}

/** Ariza holati: ariza 'pending' bo‘lsa ham, profil allaqachon tasdiqlangan/rad etilgan/bloklangan bo‘lishi mumkin. */
export function appEffectiveStatus(app) {
  const st = app?.app_status || app?.status
  if (st !== 'pending') return st
  const p = Array.isArray(app?.applicant) ? app.applicant[0] : app?.applicant
  if (!p) return 'pending'
  const ps = app.kind === 'organizer' ? p.org_status : p.seller_status
  if (p.blocked || ps === 'blocked') return 'blocked'
  if (ps === 'approved' || ps === 'rejected') return ps
  return 'pending'
}

/** Tasdiqlashdan oldin hujjatlar haqida izoh (bloklamaydi, faqat ogohlantiradi). */
export const docsNote = (n) => {
  const c = Math.max(0, Number(n) || 0)
  return c ? `Yuklangan hujjatlar: ${c} ta.` : 'Hujjat yuklanmagan — tasdiqlashdan oldin ma’lumotlarni tekshiring.'
}
export const PRODUCT_STATUS = {
  review: { label: 'Tekshiruvda', tone: 'amber' }, active: { label: 'Faol', tone: 'teal' },
  rejected: { label: 'Rad etilgan', tone: 'red' }, draft: { label: 'Qoralama', tone: 'gray' },
  hidden: { label: 'Yashirilgan', tone: 'gray' }, archived: { label: 'Arxivlangan', tone: 'gray' },
  inactive: { label: 'Faolsiz', tone: 'gray' },
}
export const ACCOUNT_STATUS = {
  none: 'Ro‘yxatdan o‘tmagan', registered: 'Ro‘yxatdan o‘tgan', pending: 'Kutilmoqda', approved: 'Tasdiqlangan',
  rejected: 'Rad etilgan', blocked: 'Bloklangan',
}
/** Full phone for admin detail views (lists stay masked). */
export const fullPhone = (p) => {
  const d = String(p || '').replace(/\D/g, '')
  if (!d) return '—'
  if (String(p).includes('*')) return String(p)
  const n = d.length === 9 ? `998${d}` : d
  return n.length === 12 ? `+${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8, 10)} ${n.slice(10)}` : `+${n}`
}

const BUSINESS_ROLES = ['seller', 'organizer', 'clinic']
/** Foydalanuvchining ko‘rsatiladigan roli: admin -> Admin; sotuvchi/tashkilotchi/klinika bo‘lsa — faqat ular;
 *  aks holda profil turi (shifokor/talaba/boshqa). Sotuvchi "Shifokor" deb ko‘rinmaydi. */
export function primaryRoles(r) {
  const roles = Array.isArray(r?.roles) ? r.roles.filter(Boolean) : []
  if (roles.includes('admin') || r?.role === 'admin') return ['admin']
  const biz = roles.filter((x) => BUSINESS_ROLES.includes(x))
  if (biz.length) return biz
  if (['seller', 'organizer'].includes(r?.role)) return [r.role]
  if (roles.length) return roles
  const t = String(r?.user_type || '')
  return [t === 'talaba' ? 'talaba' : t === 'boshqa' ? 'boshqa' : 'shifokor']
}
