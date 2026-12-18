import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { promoLabelIso, promoStatus } from '../src/organizer/status.js'

const sql = readFileSync(new URL('../supabase/migrations/0085_promo_expiry_server.sql', import.meta.url), 'utf8')

test('iyul va iyun alohida o‘qiladi', () => {
  assert.equal(promoLabelIso('5-iyul, 2026'), '2026-07-05')
  assert.equal(promoLabelIso('5-iyun, 2026'), '2026-06-05')
  assert.equal(promoLabelIso('5-iyl 2026'), '2026-07-05')
  assert.equal(promoLabelIso('24-noy 2026'), '2026-11-24')
})

test('muddati o‘tgan kod sayt tomonida ham yakun', () => {
  assert.equal(promoStatus({ status: 'faol', from: '1-noy', to: '30-noy 2026' }, '2026-12-18'), 'yakun')
  assert.equal(promoStatus({ status: 'faol', from: '1-dek', to: '31-dek 2026' }, '2026-12-18'), 'faol')
})

test('0085: uchala RPC muddatni serverda tekshiradi', () => {
  for (const fn of ['check_promo(', 'check_promo_ticket(', 'register_sale(']) assert.ok(sql.includes(`FUNCTION public.${fn}`), fn)
  assert.equal(sql.match(/and public\.promo_window_ok\(from_label, to_label\)/g).length, 3)
  assert.match(sql, /Asia\/Tashkent/)
})
