// Xaridor uchun buyurtma bosqichlari. DB holat modeli (0003): yangi → tasdiqlandi → tayyorlanmoqda → yetkazilmoqda → yetkazildi.
export const LIVE_STEPS = [
  ['yangi', 'Qabul qilindi'],
  ['tasdiqlandi', 'Tasdiqlandi'],
  ['tayyorlanmoqda', 'Tayyorlanmoqda'],
  ['yetkazilmoqda', 'Yo‘lda'],
  ['yetkazildi', 'Yetkazildi'],
]
const PICKUP_LABEL = { yetkazilmoqda: 'Tayyor', yetkazildi: 'Olib ketildi' }

/**
 * Haqiqiy (DB) buyurtma uchun bosqichlar: { key, label, state: 'done'|'current'|'todo', at: ISO|null }.
 * Vaqt faqat status_history dagi haqiqiy yozuvdan olinadi — taxminiy vaqt qo‘shilmaydi.
 */
export function liveTimeline({ dbStatus, mode, history = [], createdAt = null } = {}) {
  const hist = Object.fromEntries((history || []).filter((h) => h && h.status).map((h) => [h.status, h.at]))
  let stage = LIVE_STEPS.findIndex(([k]) => k === dbStatus)
  if (stage < 0) stage = 0
  // tasdiqlandi bosqichi o‘tkazib yuborilgan bo‘lsa ham (masalan, darhol tayyorlanmoqda) — u "bajarildi" deb ko‘rinadi
  return LIVE_STEPS.map(([key, label], i) => ({
    key,
    label: mode === 'pickup' && PICKUP_LABEL[key] ? PICKUP_LABEL[key] : label,
    state: i < stage || (dbStatus === 'yetkazildi' && i === stage) ? 'done' : i === stage ? 'current' : 'todo',
    at: i > stage ? null : (i === 0 ? (createdAt || hist.yangi || null) : (hist[key] || null)),
  }))
}
