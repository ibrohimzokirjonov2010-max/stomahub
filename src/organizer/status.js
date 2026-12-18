// Tashkilotchi kabineti: holat va sonlarning YAGONA qoidalari. Ishtirokchilar, To‘lovlar,
// QR Check-in, Chiptalar, Seminarlar, Promo-kodlar va Bosh panel shu funksiyalardan foydalanadi.
// (Sof funksiyalar — node testlari to‘g‘ridan-to‘g‘ri import qiladi.)
import { MONTHS_UZ } from '../lib/dateUz.js'

// ---- ishtirokchi ----------------------------------------------------------------------
export const PAY_LABEL = {
  paid: 'To‘lov qilingan',
  wait: 'To‘lov kutilmoqda',
  unpaid: 'To‘lov qilinmagan',
  cancel: 'Bekor qilingan',
  refund: 'Qaytarilgan',
}
/** Joy egallagan (sotilgan) ishtirokchi: bekor qilinmagan va pul qaytarilmagan. */
export const isLiveParticipant = (p) => ['paid', 'wait', 'unpaid'].includes(p?.pay || 'paid')
/** Ishtirokchi holati (to‘lov bo‘yicha) — barcha bo‘limlarda bir xil yorliq. */
export const participantStatus = (p) => {
  const key = PAY_LABEL[p?.pay] ? p.pay : 'paid'
  return { key, label: PAY_LABEL[key], live: isLiveParticipant(p) }
}
/** QR Check-in qatori: kelgan → «Kirish qildi»; kelmagan faol ishtirokchi → «Kutilmoqda»;
 *  bekor qilingan / qaytarilgan → o‘sha to‘lov holati (hech qachon «Bekor qilingan» deb taxmin qilinmaydi). */
export function checkinStatus(p) {
  if (p?.arrived) return { key: 'arrived', label: 'Kirish qildi', ok: true }
  const st = participantStatus(p)
  return st.live ? { key: 'waiting', label: 'Kutilmoqda', ok: false, wait: true } : { key: st.key, label: st.label, ok: false }
}

// ---- sotilgan chiptalar -------------------------------------------------------------------
const norm = (v) => String(v || '').trim().toLowerCase()
/** Seminar bo‘yicha sotilgan joylar = faol ishtirokchilar soni. */
export const soldCount = (seminarId, participants = []) => participants.filter((p) => p.seminarId === seminarId && isLiveParticipant(p)).length
/** Chipta turlari bo‘yicha sotilgan (nomi bo‘yicha, katta-kichik harf farqsiz). */
export function ticketSales(tickets = [], people = []) {
  return tickets.map((t) => {
    const sold = people.filter((p) => (p.ticketId != null && String(p.ticketId) === String(t.id)) || norm(p.ticket) === norm(t.name)).length
    const total = Number(t.seats || t.total) || 0
    return { ...t, sold, left: Math.max(0, total - sold) }
  })
}

// ---- seminar holati -----------------------------------------------------------------------
export const SEMINAR_LABEL = { qoralama: 'Qoralama', bekor: 'Bekor qilingan', yakunlangan: 'Yakunlangan', jarayonda: 'Jarayonda', rejalashtirilgan: 'Rejalashtirilgan' }
/** Saqlangan holat + sana bo‘yicha amaldagi holat (tugash sanasi o‘tgan → «Yakunlangan»). */
export function seminarStatus(stored, past) {
  const status = stored === 'faol' ? 'rejalashtirilgan' : stored
  return past && !['bekor', 'qoralama'].includes(status) ? 'yakunlangan' : status
}
export const seminarStatusLabel = (status) => SEMINAR_LABEL[status] || SEMINAR_LABEL.rejalashtirilgan

// ---- daromad --------------------------------------------------------------------------------
/** Umumiy tushum: muvaffaqiyatli (state = ok) to‘lovlar summasi. Telefon va kompyuterda bir xil. */
export const grossRevenue = (payments = []) => payments.reduce((n, p) => n + (p.state === 'ok' ? Number(p.sum) || 0 : 0), 0)

// ---- promo-kodlar --------------------------------------------------------------------------
const MON3 = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
// iyun / iyul birinchi uch harfi bir xil — avval to‘liq nomning 4 harfi (0085 dagi promo_label_iso bilan bir xil)
const monthIdx = (w) => {
  const s = norm(w).replace(/[ʻ'’‘]/g, '')
  const full = s.length >= 4 ? MONTHS_UZ.findIndex((m) => s.startsWith(m.slice(0, 4))) : -1
  return full >= 0 ? full : MON3.findIndex((m, k) => s.startsWith(m) || s.startsWith(MONTHS_UZ[k].slice(0, 3)))
}
const pad = (n) => String(n).padStart(2, '0')
/** Promo sanasi yorlig‘i ("24-noy 2026", "24-noy", "2026-11-24") → ISO yoki ''. */
export function promoLabelIso(label, fallbackYear) {
  const s = String(label || '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const m = /^(\d{1,2})-([^\s,]+)[\s,]*(\d{4})?$/.exec(s)
  if (!m) return ''
  const mi = monthIdx(m[2])
  const y = Number(m[3] || fallbackYear)
  if (mi < 0 || !y) return ''
  return `${y}-${pad(mi + 1)}-${pad(Number(m[1]))}`
}
/** Promo muddati: { from, to } ISO (noma’lum bo‘lsa ''). Yilsiz boshlanish sanasi tugash yilidan olinadi. */
export function promoRange(p) {
  const to = promoLabelIso(p?.to)
  let from = promoLabelIso(p?.from, to ? Number(to.slice(0, 4)) : undefined)
  const fromHasYear = /\d{4}/.test(String(p?.from || ''))
  if (from && to && !fromHasYear && from > to) from = `${Number(from.slice(0, 4)) - 1}${from.slice(4)}`
  return { from, to }
}
export const PROMO_STATUS = { faol: 'Faol', yakun: 'Muddati o‘tgan', reja: 'Rejalashtirilgan', nofaol: 'Nofaol' }
/** Amaldagi promo holati: o‘chirilgan → nofaol; tugash sanasi o‘tgan → yakun («Muddati o‘tgan»);
 *  boshlanish sanasi hali kelmagan → reja; aks holda saqlangan holat. */
export function promoStatus(p, today) {
  if (p?.status === 'nofaol') return 'nofaol'
  const { from, to } = promoRange(p)
  if (to && today && to < today) return 'yakun'
  if (from && today && from > today && p?.status === 'faol') return 'reja'
  return PROMO_STATUS[p?.status] ? p.status : 'faol'
}
/** Ilova uslubidagi o‘zbekcha sana: «24-noyabr, 2026». */
export const uzDate = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d}-${MONTHS_UZ[m - 1]}, ${y}` }
/** Promo amal qilish muddati matni. */
export function promoPeriodText(p) {
  const { from, to } = promoRange(p)
  if (from && to) return `${uzDate(from)} – ${uzDate(to)}`
  if (to) return `${uzDate(to)} gacha`
  if (from) return `${uzDate(from)} dan`
  return 'Muddatsiz'
}
/** Promo saqlanadigan yorliq (yil bilan, keyin aniq o‘qiladi): "24-noy 2026". */
export const promoLabel = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d}-${MON3[m - 1]} ${y}` }
/** Chegirma summasi: hech qachon chipta narxidan oshmaydi. */
export function promoDiscount(kind, value, price) {
  const amount = Math.max(0, Number(price) || 0)
  const v = Math.max(0, Number(value) || 0)
  const raw = kind === 'summa' ? v : Math.round((amount * Math.min(v, 100)) / 100)
  return Math.min(raw, amount)
}
/** Saqlashdagi tekshiruv uchun: tanlangan seminarning eng qimmat faol chiptasi narxi (0 = noma’lum). */
export const maxTicketPrice = (seminar) => (seminar?.tickets || []).filter((t) => t.active !== false).reduce((m, t) => Math.max(m, Number(t.price) || 0), 0)
