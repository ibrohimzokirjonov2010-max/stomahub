// Ombor: Kirim / Chiqim va yaroqlilik sanasi — sof funksiyalar (Ombor sahifasi va node testlari).
import { MONTHS_UZ } from './lib/dateUz.js'

/**
 * Kirim (+) yoki Chiqim (−). Chiqim zaxiradan ko‘p bo‘lsa — xato, zaxira 0 dan pastga tushmaydi.
 * @returns {{ qty: number } | { error: string }}
 */
export function stockMove(row, kind, amount) {
  const have = Math.max(0, Number(row?.qty) || 0)
  const n = Number(String(amount ?? '').replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return { error: 'Miqdorni kiriting' }
  if (kind === 'kirim') return { qty: have + n }
  if (n > have) return { error: `Omborda faqat ${have} ${row?.unit || 'dona'} bor` }
  return { qty: have - n }
}

/** '2026-11-08' | '08.11.2026' → '8-noyabr, 2026'; tanilmagan matn o‘zgarmaydi, bo‘sh — '—'. */
export function expiryUz(expiry) {
  const s = String(expiry || '').trim()
  if (!s) return '—'
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (m) return `${Number(m[3])}-${MONTHS_UZ[Number(m[2]) - 1]}, ${m[1]}`
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s)
  if (m && MONTHS_UZ[Number(m[2]) - 1]) return `${Number(m[1])}-${MONTHS_UZ[Number(m[2]) - 1]}, ${m[3]}`
  return s
}
