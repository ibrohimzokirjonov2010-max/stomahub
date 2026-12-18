// Klinika ish vaqti qoidalari — sof funksiyalar (clinicSettings, qabul formalari, kalendar, node testlari).
// settings: { open: '09:00', close: '18:00', lunch: true, lunch_start: '13:00', lunch_end: '14:00', days_off: [6] }
// days_off: 0=Dushanba … 6=Yakshanba.

export const toMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
export const toHHMM = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
/** 0=Dushanba … 6=Yakshanba */
export const weekdayOf = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7

export const addDaysIso = (iso, days) => {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Tashkent vaqti bo‘yicha hozirgi daqiqa (0…1439). */
export function tashkentMinutesNow(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
  return toMin(p)
}

export const isDayOff = (settings, iso) => Boolean(iso) && (settings?.days_off || []).includes(weekdayOf(iso))

/**
 * Bu vaqtga qabul yozib bo‘lmasa — sababi (qisqa, o‘zbekcha), bo‘lsa — ''.
 * today / nowMin berilsa, o‘tgan vaqt ham tekshiriladi.
 */
export function slotIssue(settings, iso, hhmm, { dur = 30, today = '', nowMin = -1 } = {}) {
  if (!iso || !hhmm) return 'Sana va vaqtni tanlang'
  if (isDayOff(settings, iso)) return 'Dam olish kuni'
  if (today && iso < today) return 'O‘tgan sana'
  const t = toMin(hhmm)
  if (today && iso === today && nowMin >= 0 && t <= nowMin) return 'Bu vaqt o‘tib ketgan'
  const open = toMin(settings?.open || '09:00')
  const close = toMin(settings?.close || '18:00')
  if (t < open || t + dur > close) return `Ish vaqtidan tashqari (${settings?.open || '09:00'}–${settings?.close || '18:00'})`
  if (settings?.lunch) {
    const ls = toMin(settings.lunch_start)
    const le = toMin(settings.lunch_end)
    if (t < le && t + dur > ls) return `Tushlik vaqti (${settings.lunch_start}–${settings.lunch_end})`
  }
  return ''
}

const overlaps = (t, dur, busy) => busy.some((b) => { const s = toMin(b.start); return t < s + (Number(b.dur) || 30) && t + dur > s })

/** Bo‘sh slotlar (ish vaqti, tushlik, dam olish, o‘tgan vaqt va band slotlar hisobga olinadi). */
export function freeSlotsAt(settings, iso, { dur = 30, step = 30, busy = [], today = '', nowMin = -1 } = {}) {
  if (!iso || isDayOff(settings, iso)) return []
  if (today && iso < today) return []
  const out = []
  for (let t = toMin(settings?.open || '09:00'); t + dur <= toMin(settings?.close || '18:00'); t += step) {
    const hhmm = toHHMM(t)
    if (slotIssue(settings, iso, hhmm, { dur, today, nowMin })) continue
    if (overlaps(t, dur, busy)) continue
    out.push(hhmm)
  }
  return out
}

/**
 * Avtomatik qabul uchun eng yaqin bo‘sh vaqt: fromIso (o‘tgan bo‘lsa — bugun) dan boshlab, maxDays ichida.
 * visits — barcha qabullar; room berilsa faqat shu kreslo bandligi. Topilmasa null.
 */
export function nextFreeSlot(settings, visits = [], fromIso, { dur = 30, room = '', today, nowMin = -1, maxDays = 60 } = {}) {
  let iso = !fromIso || (today && fromIso < today) ? today : fromIso
  for (let i = 0; i < maxDays; i += 1, iso = addDaysIso(iso, 1)) {
    const busy = visits.filter((v) => v && v.date === iso && (!room || !v.room || v.room === room) && v.status !== 'bekor' && v.status !== 'kelmadi')
    const slots = freeSlotsAt(settings, iso, { dur, busy, today, nowMin })
    if (slots.length) return { date: iso, start: slots[0] }
  }
  return null
}

/**
 * Kun jadvali qatorlari (Klinika bosh sahifasi): ish vaqti ichida har `step` daqiqada, tushlikka to‘g‘ri
 * kelmaydiganlari + shu kunning haqiqiy qabul vaqtlari. Dam olish kunida — faqat qabullar vaqti.
 */
export function daySlots(settings, iso, extraStarts = [], { step = 60, dur = 30 } = {}) {
  const set = new Set()
  if (!isDayOff(settings, iso)) {
    for (let t = toMin(settings?.open || '09:00'); t + dur <= toMin(settings?.close || '18:00'); t += step) {
      const hhmm = toHHMM(t)
      if (!slotIssue(settings, iso, hhmm, { dur })) set.add(hhmm)
    }
  }
  for (const s of extraStarts) if (s) set.add(toHHMM(toMin(s)))
  return [...set].sort((a, b) => toMin(a) - toMin(b))
}
