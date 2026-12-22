// Komissiya qoidalarini yuklash va React hooklar. Sof hisob-kitob: ./commissionCore.js
import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../supabaseClient'
import { pickRate } from './commissionCore'

export { LEGACY_RATE, rateOf, feeOf, pctText, pickRate } from './commissionCore'

// ---- qoidalarni yuklash (bir marta, hamma komponentlar uchun) -------------------------------
let rules = null
let loading = null
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

export function loadCommissionRules(force = false) {
  if (!supabase) return Promise.resolve([])
  if (loading && !force) return loading
  loading = supabase.from('commission_rules').select('*').order('priority', { ascending: false })
    .then(({ data, error }) => {
      rules = error ? [] : data || []
      emit()
      return rules
    })
    .catch(() => { rules = []; emit(); return rules })
  return loading
}

export function setCommissionRulesCache(next) {
  rules = Array.isArray(next) ? next : []
  emit()
}

export function useCommissionRules() {
  useEffect(() => { if (rules === null) loadCommissionRules() }, [])
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => rules)
}

/** Hozir yangi buyurtma/to'lovga qo'llanadigan foiz (qoidalar yuklanguncha — eski 12%). */
export function useCommissionRate(scope, category = '') {
  const list = useCommissionRules()
  return pickRate(list || [], scope, category)
}
