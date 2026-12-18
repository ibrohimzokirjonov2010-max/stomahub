// Umumiy klinika sozlamalari (ish vaqti, tushlik, dam olish kunlari, kreslolar, xodimlar).
// Manba: customer_clinic (asosiy maydonlar) + user_blobs 'clinic_board'.settings (tushlik, dam olish, xodimlar).
import { useSyncExternalStore } from 'react'
import { supabase } from './supabaseClient'
import { loadBlob, onAccount } from './recordSync'
import { tashkentToday } from './tashkentDate'
import { freeSlotsAt, isDayOff, tashkentMinutesNow } from './clinicHours.js'

export const DEFAULT_CLINIC = {
  open: '09:00', close: '18:00', chair_count: 0, lunch_start: '13:00', lunch_end: '14:00', lunch: true, days_off: [6], staff: [],
}
export const STAFF_ROLES = ['Shifokor', 'Assistent', 'Administrator', 'Gigiyenist', 'Texnik']

let state = { ...DEFAULT_CLINIC }
let loaded = false
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

export function setClinicSettings(next) {
  state = { ...DEFAULT_CLINIC, ...state, ...next }
  loaded = true
  emit()
}

onAccount(async (uid) => {
  if (!uid || !supabase) { state = { ...DEFAULT_CLINIC }; loaded = !uid; emit(); return }
  const [clinic, board] = await Promise.all([
    supabase.from('customer_clinic').select('*').eq('user_id', uid).maybeSingle().then((r) => r.data).catch(() => null),
    loadBlob('clinic_board'),
  ])
  const s = board?.settings || {}
  const hours = String(clinic?.hours || '').match(/(\d{1,2}:\d{2})\s*[–\-—]\s*(\d{1,2}:\d{2})/)
  state = {
    ...DEFAULT_CLINIC,
    ...s,
    open: clinic?.open_time || hours?.[1] || s.open || DEFAULT_CLINIC.open,
    close: clinic?.close_time || hours?.[2] || s.close || DEFAULT_CLINIC.close,
    chair_count: Number(clinic?.chair_count ?? s.chair_count) || 0,
  }
  loaded = true
  emit()
})

export function useClinicSettings() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => state)
}
export const clinicLoaded = () => loaded

export { toMin, toHHMM, weekdayOf, slotIssue, nextFreeSlot } from './clinicHours.js'

export const getClinicSettings = () => state

export function chairNames(settings) {
  const n = Math.max(0, Math.min(12, Number(settings?.chair_count) || 0))
  return Array.from({ length: n }, (_, i) => `Kreslo ${i + 1}`)
}

/**
 * Bo‘sh slotlar: ish vaqti ichida, tushlikdan tashqari, dam olish kunida emas, bugun o‘tgan vaqt emas,
 * band slotlar bilan kesishmaydi. busy: [{start:'10:00', dur:30}]
 */
export function freeSlots(settings, iso, { dur = 30, step = 30, busy = [] } = {}) {
  return freeSlotsAt(settings, iso, { dur, step, busy, today: tashkentToday(), nowMin: tashkentMinutesNow() })
}

export const dayOffReason = (settings, iso) => (isDayOff(settings, iso) ? 'Bu kun — klinikada dam olish kuni.' : '')
