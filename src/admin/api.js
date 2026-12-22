import { friendlyError } from '../lib/friendlyError'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabaseClient'
import { monthBounds } from './format'
import { shotRpc } from './shotFixtures'

function iso(d) {
  return new Date(d).toISOString()
}

export function isMissingFn(e) {
  const msg = e?.message || String(e || '')
  return e?.code === 'PGRST202' || e?.code === '42883' || /Could not find the function|function .* does not exist/i.test(msg)
}

async function rpc(name, args = {}) {
  if (typeof window !== 'undefined' && (window.__ADMIN_SHOT__ || (import.meta.env.DEV && window.location.pathname.startsWith('/admin-shot')))) {
    // screenshot runs may inject real (read-only queried) payloads: key = rpc name or name:kind/tab
    const real = window.__ADMIN_SHOT_REAL__
    const k = [`${name}:${args.p_kind || args.p_tab || args.p_type || ''}`, name].find((x) => real && real[x] != null)
    if (k) return real[k]
    const fix = shotRpc(name, args)
    if (fix != null) return fix
  }
  if (!supabase) throw new Error('Supabase sozlanmagan')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

export async function fetchDashboard(from, to) {
  return rpc('admin_dashboard', { p_from: iso(from), p_to: iso(to) })
}
export async function fetchSellerApplication(id) {
  return rpc('admin_seller_application', { p_id: id })
}
export async function reviewSeller(id, action, reason = '') {
  return rpc('admin_review_seller', { p_id: id, p_action: action, p_reason: reason })
}
export async function adminQueue() {
  return rpc('admin_review_queue')
}
export async function adminReview(id, approve, reason = '') {
  return rpc('admin_review_product', { p_id: id, p_approve: approve, p_reason: reason })
}

export const listUsers = (a) => rpc('admin_users_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const userDetail = (id) => rpc('admin_user_detail', { p_id: id })
export const userBlock = (id, block, reason = '') => rpc('admin_user_block', { p_id: id, p_block: block, p_reason: reason })

export const listSellers = (a) => rpc('admin_sellers_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })

export const listOrganizers = (a) => rpc('admin_organizers_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const organizerDetail = (id) => rpc('admin_organizer_detail', { p_id: id })
export const reviewOrganizer = (id, action, reason = '') => rpc('admin_review_organizer', { p_id: id, p_action: action, p_reason: reason })

export const listCampaigns = (a) => rpc('admin_campaigns_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const campaignDetail = (id) => rpc('admin_campaign_detail', { p_id: id })
export const reviewCampaign = (id, action, reason = '') => rpc('admin_review_campaign', { p_id: id, p_action: action, p_reason: reason })
export const listAdTopups = (a) => rpc('admin_ad_topups_list', { p_status: a.status || 'kutilmoqda', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const reviewAdTopup = (id, action, reason = '') => rpc('admin_review_ad_topup', { p_id: id, p_action: action, p_reason: reason })

export const listOrders = (a) => rpc('admin_orders_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const orderDetail = (id) => rpc('admin_order_detail', { p_id: id })
export const orderAction = (id, action, status = '', note = '') => rpc('admin_order_action', { p_id: id, p_action: action, p_status: status, p_note: note })

export const fetchEscrow = (a) => rpc('admin_escrow', { p_page: a.page || 1, p_page_size: a.pageSize || 10, p_q: a.q || '', p_tab: a.tab || 'all' })
export const releaseEscrow = (id) => rpc('admin_escrow_release', { p_order: id })
/** Escrowni qaytarishga o‘tkazadi (refund_pending) — pul hali qaytmagan. */
export const refundEscrow = (id, reason = '') => rpc('admin_escrow_refund', { p_order: id, p_reason: reason })
/** Pul qo‘lda (bank/naqd) qaytarilgach — “Qaytarildi” deb belgilash. */
export const markRefundedManual = (id, note = '') => rpc('admin_escrow_mark_refunded', { p_order: id, p_note: note })
/** Click orqali avtomatik qaytarish (server: Click Merchant API reversal). */
export async function clickReversal(orderId) {
  if (typeof window !== 'undefined' && window.__ADMIN_SHOT__) return { ok: true }
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const r = await fetch('/api/click', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` }, body: JSON.stringify({ order_id: orderId }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.ok) throw new Error(j.error || 'Click qaytarishni bajarib bo‘lmadi')
  return j
}
export async function paymentConfig() {
  if (typeof window !== 'undefined' && window.__ADMIN_SHOT__) return { click: { configured: true, reversal: true }, payme: { configured: true } }
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
  const [click, payme] = await Promise.all([get('/api/click'), get('/api/payme')])
  return { click, payme }
}

export const listSellerPayouts = (a) => rpc('admin_seller_payouts', { p_tab: a.tab || 'kutilmoqda', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const markSellerPaid = (sellerId, bankRef, ids = null, note = '') => rpc('admin_mark_seller_paid', { p_seller: sellerId, p_bank_ref: bankRef, p_ids: ids, p_note: note })

export const listApprovals = (a) => rpc('admin_approvals_list', { p_type: a.type || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })

export const fetchFinance = (from, to, excludeTest = false) => rpc('admin_finance', { p_from: iso(from), p_to: iso(to), ...(excludeTest ? { p_exclude_test: true } : {}) })
export const listPayouts = (a) => rpc('admin_payouts_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const reviewPayout = (id, action, reason = '') => rpc('admin_review_payout', { p_id: id, p_action: action, p_reason: reason })

export const listComplaints = (a) => rpc('admin_complaints_list', { p_tab: a.tab || 'all', p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 10 })
export const updateComplaint = (id, status, resolution = '') => rpc('admin_complaint_update', { p_id: id, p_status: status, p_resolution: resolution })

export const fetchReports = (from, to, excludeTest = false) => rpc('admin_reports', { p_from: iso(from), p_to: iso(to), ...(excludeTest ? { p_exclude_test: true } : {}) })

export const pendingCounts = () => rpc('admin_pending_counts')
export const licenseQueue = (tab = 'pending') => rpc('admin_license_queue', { p_tab: tab })
export const reviewLicense = (id, approve, reason = '') => rpc('admin_review_license', { p_id: id, p_approve: approve, p_reason: reason })
export const listContent = (a) => rpc('admin_content_list', { p_kind: a.kind, p_q: a.q || '', p_page: a.page || 1, p_page_size: a.pageSize || 20 })
export const communityOpenReports = () => rpc('admin_community_open_reports')
export const moderateContent = (kind, id, action, reason = '') => rpc('admin_content_moderate', { p_kind: kind, p_id: String(id), p_action: action, p_reason: reason })

export const getSettings = () => rpc('admin_settings_get')
export const setSettings = (p) => rpc('admin_settings_set', { p })

const EMPTY = {
  turnover: 0, escrow: 0, commission: 0, net: 0, orders_count: 0, orders_prev: 0,
  products_count: 0, users_count: 0, active_users: 0, seminars_count: 0,
  new_users: { total: 0, customers: 0, sellers: 0, organizers: 0 },
  daily: [], categories: [], recent_orders: [], by_method: [],
  pending: { sellers: 0, organizers: 0, ads: 0, products: 0, users: 0 },
  complaints: [], activity: [], pending_sellers: [],
}

export function useAdminDashboard(month) {
  const [state, setState] = useState({ loading: true, error: '', data: EMPTY, needsMigration: false })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    const { from, to } = monthBounds(month)
    try {
      const raw = await fetchDashboard(from, to)
      setState({ loading: false, error: '', data: normalizeDashboard(raw), needsMigration: false })
    } catch (e) {
      const rawmsg = e?.message || String(e)
      const msg = friendlyError(e)
      const needsMigration = /admin_dashboard|Could not find the function|schema cache|404|PGRST/i.test(rawmsg)
      setState({
        loading: false,
        error: needsMigration
          ? 'admin_dashboard RPC topilmadi. supabase/migrations/0011_admin_dashboard.sql ni Supabase’da qo‘llang.'
          : msg,
        data: EMPTY,
        needsMigration,
      })
    }
  }, [month])
  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}

function normalizeDashboard(raw) {
  const d = raw && typeof raw === 'object' ? raw : {}
  return {
    turnover: Number(d.turnover) || 0,
    escrow: Number(d.escrow) || 0,
    commission: Number(d.commission) || 0,
    net: Number(d.net) || Math.max(0, (Number(d.turnover) || 0) - (Number(d.commission) || 0)),
    orders_count: Number(d.orders_count) || 0,
    orders_prev: Number(d.orders_prev) || 0,
    products_count: Number(d.products_count) || 0,
    users_count: Number(d.users_count) || 0,
    active_users: Number(d.active_users) || 0,
    seminars_count: Number(d.seminars_count) || 0,
    new_users: {
      total: Number(d.new_users?.total) || 0,
      customers: Number(d.new_users?.customers) || 0,
      sellers: Number(d.new_users?.sellers) || 0,
      organizers: Number(d.new_users?.organizers) || 0,
    },
    daily: Array.isArray(d.daily) ? d.daily.map((x) => ({ day: Number(x.day) || 0, sum: Number(x.sum) || 0 })) : [],
    categories: Array.isArray(d.categories) ? d.categories.map((x) => ({
      name: x.name || 'Boshqa', orders: Number(x.orders) || 0, sum: Number(x.sum) || 0,
    })) : [],
    recent_orders: Array.isArray(d.recent_orders) ? d.recent_orders : [],
    by_method: Array.isArray(d.by_method) ? d.by_method : [],
    pending: {
      sellers: Number(d.pending?.sellers) || 0,
      organizers: Number(d.pending?.organizers) || 0,
      ads: Number(d.pending?.ads) || 0,
      products: Number(d.pending?.products) || 0,
      users: Number(d.pending?.users) || 0,
      doctors: Number(d.pending?.doctors) || 0,
      total: d.pending?.total != null ? Number(d.pending.total) : undefined,
    },
    cash_pending: Number(d.cash_pending) || 0,
    seminar_revenue: Number(d.seminar_revenue) || 0,
    seminar_commission: Number(d.seminar_commission) || 0,
    complaints: Array.isArray(d.complaints) ? d.complaints : [],
    activity: Array.isArray(d.activity) ? d.activity : [],
    pending_sellers: Array.isArray(d.pending_sellers) ? d.pending_sellers : [],
  }
}

/** Generic list loader for admin pages. */
export function useAdminList(fetcher, deps) {
  const [state, setState] = useState({
    loading: true, error: '', needsMigration: false,
    rows: [], total: 0, counts: {}, extra: {},
  })
  const seq = useRef(0)
  const depsKey = useRef(null)
  const load = useCallback(async () => {
    const my = ++seq.current
    // Filtr/tab o‘zgarsa eski qatorlar yangi tab ostida ko‘rinib qolmasin (masalan, Kitoblar tabida Ustalar)
    const key = JSON.stringify(deps)
    const changed = depsKey.current !== key
    depsKey.current = key
    setState((s) => (changed
      ? { ...s, loading: true, error: '', rows: [], total: 0, counts: {}, extra: {} }
      : { ...s, loading: true, error: '' }))
    try {
      // a hung request must never leave the page on "Yuklanmoqda…" forever
      const raw = await Promise.race([
        fetcher(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('So‘rov javob bermadi (20 s). Sahifani yangilang yoki qayta urinib ko‘ring.')), 20000)),
      ])
      if (my !== seq.current) return
      setState({
        loading: false, error: '', needsMigration: false,
        rows: raw?.rows || [],
        total: Number(raw?.total) || 0,
        counts: raw?.counts || {},
        extra: raw || {},
      })
    } catch (e) {
      if (my !== seq.current) return
      const msg = friendlyError(e)
      // only a really missing function means "migration needed"; other errors are shown as-is
      const needsMigration = isMissingFn(e)
      setState({
        loading: false,
        error: needsMigration
          ? 'Kerakli RPC topilmadi. Tegishli migratsiyani Supabase’da qo‘llang.'
          : msg,
        needsMigration,
        rows: [], total: 0, counts: {}, extra: {},
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}

// ---- Komissiya qoidalari (0087) ---------------------------------------------------------
// commission_rules jadvali: hamma o'qiydi, faqat admin yozadi (RLS). Yangi buyurtma va seminar
// to'lovlari foizni shu qoidalardan oladi va o'zida saqlaydi; eski yozuvlar o'zgarmaydi.
const RULE_FIELDS = ['scope', 'category', 'rate', 'priority', 'starts_at', 'ends_at', 'active', 'note']
export async function listCommissionRules() {
  const { data, error } = await supabase.from('commission_rules').select('*')
    .order('scope').order('priority', { ascending: false }).order('created_at')
  if (error) throw error
  return data || []
}
export async function saveCommissionRule(rule) {
  const row = Object.fromEntries(RULE_FIELDS.map((k) => [k, rule[k] === '' ? null : rule[k]]))
  const q = rule.id
    ? supabase.from('commission_rules').update(row).eq('id', rule.id).select().single()
    : supabase.from('commission_rules').insert(row).select().single()
  const { data, error } = await q
  if (error) throw error
  return data
}
export async function deleteCommissionRule(id) {
  const { error } = await supabase.from('commission_rules').delete().eq('id', id)
  if (error) throw error
}
