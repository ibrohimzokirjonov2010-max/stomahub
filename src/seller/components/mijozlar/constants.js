import { Hospital, Stethoscope, FlaskConical } from 'lucide-react'
import { phone9 } from '../../lib/customers'
export const KINDS = [['klinika', 'Klinika', 'Stomatologiya klinikasi', Hospital], ['shifokor', 'Shifokor', 'Mustaqil shifokor', Stethoscope], ['laboratoriya', 'Laboratoriya', 'Dental laboratoriya', FlaskConical]]
export const KIND = Object.fromEntries(KINDS.map((k) => [k[0], k]))
export const REGIONS = {
  'Toshkent shahri': ['Toshkent'], 'Toshkent viloyati': ['Nurafshon', 'Chirchiq', 'Olmaliq', 'Angren', 'Bekobod'],
  'Samarqand viloyati': ['Samarqand', 'Kattaqo‘rg‘on'], 'Buxoro viloyati': ['Buxoro', 'Kogon'], 'Andijon viloyati': ['Andijon', 'Asaka'],
  'Farg‘ona viloyati': ['Farg‘ona', 'Qo‘qon', 'Marg‘ilon'], 'Namangan viloyati': ['Namangan'], 'Qashqadaryo viloyati': ['Qarshi', 'Shahrisabz'],
  'Surxondaryo viloyati': ['Termiz', 'Denov'], 'Jizzax viloyati': ['Jizzax'], 'Sirdaryo viloyati': ['Guliston', 'Yangiyer'],
  'Navoiy viloyati': ['Navoiy', 'Zarafshon'], 'Xorazm viloyati': ['Urganch', 'Xiva'], 'Qoraqalpog‘iston Respublikasi': ['Nukus'],
}
export const TAGS = ['Doimiy', 'Yangi', 'VIP', 'Ulgurji', 'Kechiktiradi']
export const initials = (n = '') => n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
// mijozga tegishli buyurtmalar: customer_id bo'yicha, eski buyurtmalar uchun telefon/ism bo'yicha
// birlashtirilgan mijozda (lib/customers.js) guruhdagi barcha qatorlar va xaridorlar hisobga olinadi
export const ordersOf = (c, orders) => {
  const ids = c.mergedIds || [c.id]
  const buyers = c.buyerIds || (c.buyer_id ? [c.buyer_id] : [])
  const p9 = phone9(c.phone)
  return orders.filter((o) => ids.includes(o.customer_id) || (o.buyer_id && buyers.includes(o.buyer_id)) || (!o.customer_id && ((p9 && phone9(o.customer_phone) === p9) || (!c.phone && o.customer_name === c.name))))
}
export function statsOf(c, orders) {
  const list = ordersOf(c, orders)
  const valid = list.filter((o) => o.status !== 'bekor_qilindi')
  const sum = valid.reduce((s, o) => s + Math.max(0, Number(o.subtotal) - Number(o.discount_amount || 0)), 0)
  return { list, count: valid.length, sum, last: list[0]?.created_at || null, auto: valid.length >= 3 ? 'Doimiy' : (valid.some((o) => o.status === 'yetkazildi') ? 'Faol' : 'Yangi') }
}
export const tagsOf = (c, st) => [...new Set([st.auto, ...(c.tags || [])])]
// marketplace mijozi: buyurtma orqali avtomatik qo'shilgan, ism/telefon buyurtmadan olinadi
export const isMarket = (c) => c?.source === 'marketplace'
