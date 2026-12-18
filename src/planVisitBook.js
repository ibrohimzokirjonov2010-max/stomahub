// Yangi reja uchun birinchi qabulni kalendarga avtomatik yozish (eng yaqin bo‘sh vaqt, o‘tgan sana emas).
import { chairNames, getClinicSettings, nextFreeSlot } from './clinicSettings'
import { setVisits } from './uchrashuvData'
import { patchPlan } from './rejaData'
import { tashkentToday } from './tashkentDate'
import { tashkentMinutesNow } from './clinicHours'
import { planCalendarVisit, planVisitRow } from './planVisits'

/**
 * plan saqlangandan keyin chaqiriladi. Bemor profili bo‘lmasa yoki bo‘sh vaqt topilmasa — hech narsa qilmaydi.
 * Qaytaradi: yaratilgan qabul yoki null.
 */
export function bookFirstPlanVisit(plan) {
  const stage = (plan?.stages || []).find((s) => s.status !== 'bajarildi' && s.status !== 'bekor')
  if (!plan?.patient?.id || !stage) return null
  const settings = getClinicSettings()
  const room = chairNames(settings)[0] || 'Kreslo 1'
  const today = tashkentToday()
  let made = null
  setVisits((list) => {
    const slot = nextFreeSlot(settings, list, plan.start || today, { room, today, nowMin: tashkentMinutesNow() })
    if (!slot) return list
    made = planCalendarVisit(plan, stage, { id: `n${Date.now()}`, date: slot.date, start: slot.start, room })
    return [...list, made]
  })
  if (made) patchPlan(plan.id, (p) => ({ visits: [...(p.visits || []), planVisitRow(made, stage)] }))
  return made
}
