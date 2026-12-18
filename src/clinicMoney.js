// Klinika pul hisobi — YAGONA manba (sof funksiyalar, store importi yo‘q; node testlari bevosita import qiladi).
//   Qarz   = rejalashtirilgan / hisoblangan summa − to‘langan summa (bemor bo‘yicha va umumiy).
//   Tushum = faqat haqiqatda qabul qilingan to‘lovlar yig‘indisi (qaytarilganlar hisobga olinmaydi).
// Ishlatiladi: To‘lovlar (kompyuter + telefon), Hisobotlar, Klinika, Bemorlar, bemor profili, Davolash rejalari.

const num = (v) => Number(v) || 0
const low = (s) => String(s || '').trim().toLowerCase()
export const isLivePayment = (r) => Boolean(r) && r.status !== 'Qaytarilgan'

/** '20.10.2026' | '2026-10-20' → '2026-10-20' */
export function payIso(date) {
  const s = String(date || '').trim()
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.slice(0, 10)
}

/** Reja summasi: bekor qilingan bosqichlarsiz (rejaData.totalOf bilan bir xil). */
export const planCharge = (plan) => (plan?.stages || []).reduce((s, x) => s + (x.status === 'bekor' ? 0 : num(x.price)), 0)

/** Tushum: qabul qilingan to‘lovlar yig‘indisi. */
export const incomeOf = (payments = []) => payments.filter(isLivePayment).reduce((s, r) => s + num(r.amount), 0)

const planOwner = (plan, p) => {
  const pid = plan?.patient?.id
  if (pid && p.id) return pid === p.id
  return Boolean(low(plan?.patient?.name)) && low(plan?.patient?.name) === low(p.name)
}
const payOwner = (row, p) => (row?.patientId ? row.patientId === p.id : Boolean(low(row?.name)) && low(row?.name) === low(p.name))

/**
 * Bitta bemor hisobi. plans / payments — barcha yozuvlar (bemorga tegishlilari shu yerda ajratiladi).
 * To‘langan = clinic_payments (asosiy) + eski p.paid qoldig‘i (clinic nusxalarisiz) + faqat rejaga yozilgan eski to‘lovlar.
 * Hech bir to‘lov ikki marta sanalmaydi.
 */
export function patientBalance(p, { plans = [], payments = [] } = {}) {
  if (!p) return { total: 0, paid: 0, debt: 0, plans: [], payments: [], planOnlyBy: [] }
  const myPlans = plans.filter((x) => planOwner(x, p))
  const myRows = payments.filter((r) => payOwner(r, p))
  const live = myRows.filter(isLivePayment)
  const clinicPaid = live.reduce((s, r) => s + num(r.amount), 0)

  // Eski bemor kartasidagi p.paid: clinic_payments nusxalari (clinic/receipt belgisi yoki id mos) ayiriladi
  const ids = new Set(myRows.map((r) => r.id).filter(Boolean))
  const mirror = (x) => Boolean(x && (x.clinic || x.receipt || (x.id && ids.has(x.id))))
  const mirrored = (p.payments || []).filter(mirror).reduce((s, x) => s + num(x.sum), 0)
  const legacyPaid = Math.max(0, num(p.paid) - mirrored)

  // Faqat rejaga yozilgan to‘lovlar (eski "To‘lov qo‘shish" reja sahifasida): plan.paid − shu rejaga bog‘langan clinic to‘lovlari.
  // Bog‘lanish: planId, yoki planId siz eski yozuv — reja to‘lovlari ro‘yxatida sana+summa bir xil.
  const free = live.filter((r) => !r.planId).map((r) => ({ iso: payIso(r.date), sum: num(r.amount), used: false }))
  let planOnly = 0
  const planOnlyBy = []
  for (const plan of myPlans) {
    let linked = live.filter((r) => r.planId === plan.id).reduce((s, r) => s + num(r.amount), 0)
    for (const e of plan.payments || []) {
      const hit = free.find((f) => !f.used && f.sum === num(e.sum) && f.iso === payIso(e.date))
      if (hit) { hit.used = true; linked += hit.sum }
    }
    const extra = Math.max(0, num(plan.paid) - linked)
    if (extra) planOnlyBy.push({ plan, sum: extra })
    planOnly += extra
  }

  const total = Math.max(num(p.total), myPlans.reduce((s, x) => s + planCharge(x), 0))
  const paid = clinicPaid + legacyPaid + planOnly
  return { total, paid, debt: Math.max(0, total - paid), plans: myPlans, payments: myRows, planOnlyBy }
}

/**
 * Umumiy hisob: har bir bemor qarzi + jami qarz + tushum.
 * Bemorlar ro‘yxatida yo‘q, lekin rejasi yoki to‘lovi bor bemorlar ham (ism/ID bo‘yicha) hisobga olinadi.
 */
export function debtSummary({ patients = [], plans = [], payments = [] } = {}) {
  const people = [...patients]
  const known = (x) => people.some((p) => (x.id && p.id ? p.id === x.id : low(p.name) === low(x.name)))
  for (const plan of plans) {
    const who = plan?.patient
    if (who && (who.id || who.name) && !known(who)) people.push({ id: who.id || '', name: who.name || '', phone: who.phone || '' })
  }
  const rows = people.map((p) => {
    const b = patientBalance(p, { plans, payments })
    return { id: p.id, name: p.name, phone: p.phone || '', total: b.total, paid: b.paid, debt: b.debt }
  })
  const debtors = rows.filter((r) => r.debt > 0).sort((a, b) => b.debt - a.debt)
  return {
    rows,
    byId: new Map(rows.filter((r) => r.id).map((r) => [r.id, r])),
    debtors,
    debt: debtors.reduce((s, r) => s + r.debt, 0),
    income: incomeOf(payments),
  }
}
