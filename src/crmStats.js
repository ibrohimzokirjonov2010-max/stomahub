import { useMemo } from 'react'
import { useClinicPayments } from './tolovData'
import { useVisits } from './uchrashuvData'
import { useBemorlar } from './bemorData'
import { usePlans } from './rejaData'
import { tashkentToday } from './tashkentDate'
import { debtSummary, incomeOf, isLivePayment } from './clinicMoney'

export { tashkentToday }

// '20.10.2026' yoki '2026-10-20' -> '2026-10-20'
function isoOf(date) {
  const s = String(date || '')
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s.slice(0, 10)
}

// Barcha CRM ko‘rsatkichlari shu bitta funksiyadan hisoblanadi (Klinika, To‘lovlar, Uchrashuvlar, Bosh sahifa).
// Tushum — faqat qabul qilingan to‘lovlar; qarz — src/clinicMoney.js (reja/hisob summasi − to‘langan).
export function computeCrmStats({ payments = [], visits = [], patients = [], plans = [], today = tashkentToday() } = {}) {
  const month = today.slice(0, 7)
  const live = payments.filter(isLivePayment)
  const todayVisits = visits.filter((v) => isoOf(v.date) === today)
  const debts = debtSummary({ patients, plans, payments })
  return {
    today,
    revenueTotal: incomeOf(live),
    revenueMonth: incomeOf(live.filter((r) => isoOf(r.date).slice(0, 7) === month)),
    paymentsCount: live.length,
    todayAppointments: todayVisits.length,
    todayVisits,
    debtTotal: debts.debt,
    debtors: debts.debtors.length,
  }
}

export function useCrmStats() {
  const payments = useClinicPayments()
  const visits = useVisits()
  const patients = useBemorlar()
  const plans = usePlans()
  return useMemo(() => computeCrmStats({ payments, visits, patients, plans }), [payments, visits, patients, plans])
}

/** Bemorlar qarzi (yagona hisob) — Map(id → { total, paid, debt }) va umumiy summa. */
export function useDebtSummary() {
  const payments = useClinicPayments()
  const patients = useBemorlar()
  const plans = usePlans()
  return useMemo(() => debtSummary({ patients, plans, payments }), [payments, patients, plans])
}

export function mln(n) {
  const v = (Number(n) || 0) / 1e6
  return `${v.toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace(/\u00a0/g, ' ')} mln`
}

/** Bemorlar ro‘yxati, har biriga yagona hisobdagi qarz (debt) qo‘yilgan — saqlangan eski p.debt o‘rniga. */
export function useBemorlarWithDebt() {
  const patients = useBemorlar()
  const debts = useDebtSummary()
  return useMemo(() => patients.map((p) => {
    const debt = debts.byId.get(p.id)?.debt || 0
    return debt === p.debt ? p : { ...p, debt }
  }), [patients, debts])
}
