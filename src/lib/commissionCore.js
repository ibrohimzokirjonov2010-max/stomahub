// Komissiya — yagona manba: bazadagi public.commission_rules (0087).
// Har bir buyurtma (seller_orders.commission_rate) va seminar to'lovi (payments.commission_rate)
// yaratilgan paytdagi foizni o'zida saqlaydi. Ilova foizni o'ylab topmaydi: yozuvdagisini o'qiydi,
// yangi yozuv uchun esa qoidalardan oladi. 0087 qo'llanmagan bazada eski 12% ishlatiladi.

/** 0087 dan oldingi bazada hamma joyda ishlatilgan foiz. */
export const LEGACY_RATE = 0.12

const valid = (r) => Number.isFinite(r) && r >= 0 && r <= 0.5

/** Yozuvda saqlangan foiz (seller_orders, payments, seller_order_items yoki ilova obyektlari). */
export function rateOf(row, fallback = LEGACY_RATE) {
  const raw = row?.commission_rate ?? row?.commissionRate
  if (raw === null || raw === undefined || raw === '') return fallback
  const r = Number(raw)
  return valid(r) ? r : fallback
}

export const feeOf = (amount, rate) => Math.round((Number(amount) || 0) * rate)

/** 0.12 → "12%", 0.075 → "7,5%" */
export function pctText(rate) {
  const v = Math.round(Number(rate) * 1000) / 10
  return `${String(v).replace('.', ',')}%`
}

const norm = (s) => String(s ?? '').trim().toLowerCase()

/**
 * Bazadagi commission_rate_for() bilan bir xil tanlov: faol, muddati to'g'ri, kategoriyasi mos;
 * eng yuqori ustuvorlik, keyin kategoriyali qoida umumiysidan ustun, keyin eng so'nggi tahrir.
 */
export function pickRate(rules, scope, category = '', at = new Date()) {
  const t = at instanceof Date ? at.getTime() : Date.parse(at)
  const cat = norm(category)
  const hits = (rules || []).filter((r) => r && r.active !== false && r.scope === scope
    && (!r.starts_at || Date.parse(r.starts_at) <= t)
    && (!r.ends_at || Date.parse(r.ends_at) > t)
    && (!norm(r.category) || norm(r.category) === cat)
    && valid(Number(r.rate)))
  hits.sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0)
    || (norm(b.category) ? 1 : 0) - (norm(a.category) ? 1 : 0)
    || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
  return hits.length ? Number(hits[0].rate) : LEGACY_RATE
}
