// node --test tests/  — 0087: komissiya qoidalari va user_blobs birlashtirish
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { merge3 } from '../src/lib/blobMerge.js'
import { pickRate, rateOf, pctText, feeOf, LEGACY_RATE } from '../src/lib/commissionCore.js'

// ---- 3-way merge ---------------------------------------------------------------------------
const base = [{ id: 'p1', name: 'Karimova Dilnoza', phone: '1' }, { id: 'p2', name: 'Aziz', phone: '2' }]

test('merge: ikki qurilmada qo‘shilgan bemorlarning ikkalasi ham qoladi', () => {
  const mine = [{ id: 'p3', name: 'Yangi telefon' }, ...base]
  const theirs = [{ id: 'p4', name: 'Yangi kompyuter' }, ...base]
  const out = merge3(base, mine, theirs)
  assert.deepEqual(out.map((p) => p.id).sort(), ['p1', 'p2', 'p3', 'p4'])
  assert.equal(out[0].id, 'p3', 'shu qurilmada yangi qo‘shilgan bemor tepada qoladi')
})

test('merge: bir xil bemorning turli maydonlari birlashadi', () => {
  const mine = [{ ...base[0], phone: '99' }, base[1]]
  const theirs = [{ ...base[0], name: 'Karimova D.' }, base[1]]
  assert.deepEqual(merge3(base, mine, theirs)[0], { id: 'p1', name: 'Karimova D.', phone: '99' })
})

test('merge: bir qurilmada o‘chirilgan, ikkinchisida o‘zgarmagan yozuv o‘chadi', () => {
  const mine = [base[1]]
  const theirs = [...base, { id: 'p5', name: 'Boshqa' }]
  assert.deepEqual(merge3(base, mine, theirs).map((p) => p.id), ['p2', 'p5'])
})

test('merge: o‘chirilgan, lekin boshqa qurilmada tahrirlangan yozuv yo‘qolmaydi', () => {
  const mine = [base[1]]
  const theirs = [{ ...base[0], phone: '77' }, base[1]]
  assert.deepEqual(merge3(base, mine, theirs).map((p) => p.id), ['p1', 'p2'])
})

test('merge: ichki obyekt (tishlar) maydon bo‘yicha birlashadi', () => {
  const b = { id: 'p1', teeth: { 11: 'healthy', 12: 'healthy' } }
  const m = { id: 'p1', teeth: { 11: 'caries', 12: 'healthy' } }
  const t = { id: 'p1', teeth: { 11: 'healthy', 12: 'implant' } }
  assert.deepEqual(merge3([b], [m], [t]), [{ id: 'p1', teeth: { 11: 'caries', 12: 'implant' } }])
})

test('merge: oddiy ro‘yxatlar to‘plam sifatida (yoqtirilganlar)', () => {
  const b = { liked: ['a', 'b'], saved: [] }
  const m = { liked: ['a', 'b', 'c'], saved: ['x'] }
  const t = { liked: ['b', 'd'], saved: [] }
  assert.deepEqual(merge3(b, m, t), { liked: ['b', 'd', 'c'], saved: ['x'] })
})

test('merge: faqat bir tomon o‘zgargan bo‘lsa — o‘sha tomon', () => {
  const t = [{ id: 'p1' }]
  assert.equal(merge3(base, base, t), t)
  const m = [{ id: 'p9' }]
  assert.equal(merge3(base, m, base), m)
})

test('merge: asos yo‘q (birinchi saqlash) — ikkala tomondagi yozuvlar saqlanadi', () => {
  const out = merge3(undefined, [{ id: 'a', n: 1 }], [{ id: 'b', n: 2 }])
  assert.deepEqual(out.map((r) => r.id).sort(), ['a', 'b'])
})

// ---- komissiya ------------------------------------------------------------------------------
const RULES = [
  { code: 'product-default', scope: 'product', category: null, rate: '0.1200', priority: 0, active: true, updated_at: '2026-12-22' },
  { code: 'seminar-default', scope: 'seminar', category: null, rate: '0.0900', priority: 0, active: true, updated_at: '2026-12-22' },
  { code: 'product-jihoz', scope: 'product', category: 'Stomatologik jihozlar', rate: '0.0700', priority: 10, active: true, updated_at: '2026-12-22' },
  { code: 'launch-product', scope: 'product', category: null, rate: '0.0500', priority: 100, active: false, updated_at: '2026-12-22' },
]

test('komissiya: qoidalar bazadagi commission_rate_for bilan bir xil tanlanadi', () => {
  assert.equal(pickRate(RULES, 'product', 'Implantlar'), 0.12)
  assert.equal(pickRate(RULES, 'product', ' stomatologik JIHOZLAR '), 0.07)
  assert.equal(pickRate(RULES, 'seminar'), 0.09)
  assert.equal(pickRate([], 'product'), LEGACY_RATE)
})

test('komissiya: ishga tushirish chegirmasi faqat yoqilgan va muddati ichida', () => {
  const on = RULES.map((r) => (r.code === 'launch-product' ? { ...r, active: true, starts_at: '2027-01-01T00:00:00Z', ends_at: '2027-04-01T00:00:00Z' } : r))
  assert.equal(pickRate(on, 'product', 'Stomatologik jihozlar', new Date('2027-02-01')), 0.05)
  assert.equal(pickRate(on, 'product', 'Implantlar', new Date('2026-12-31')), 0.12)
  assert.equal(pickRate(on, 'product', 'Implantlar', new Date('2027-04-01')), 0.12)
})

test('komissiya: yozuvdagi foiz o‘qiladi, yo‘q bo‘lsa eski 12%', () => {
  assert.equal(rateOf({ commission_rate: '0.075000' }), 0.075)
  assert.equal(rateOf({ commissionRate: 0.09 }), 0.09)
  assert.equal(rateOf({}), 0.12)
  assert.equal(rateOf({ commission_rate: 7 }), 0.12, 'noto‘g‘ri qiymat e’tiborsiz')
  assert.equal(pctText(0.075), '7,5%')
  assert.equal(pctText(0.12), '12%')
  assert.equal(feeOf(1000000, 0.09), 90000)
})

// ---- kodda qotib qolgan 12% qolmasin ------------------------------------------------------
test('komissiya: ilovada 0.12 / "12%" qotib qolmagan (faqat eski baza uchun LEGACY_RATE)', () => {
  const files = [
    'src/hubStore.js', 'src/seller/lib/metrics.js', 'src/organizer/pages/Confirm.jsx', 'src/organizer/pages/Wallet.jsx',
    'src/admin/pages/Escrow.jsx', 'src/admin/pages/Buyurtmalar.jsx', 'src/admin/pages/SotuvchigaTolov.jsx',
    'src/admin/components/dashboard/SalesDetailModal.jsx', 'src/admin/components/dashboard/Mobile.jsx',
    'src/seller/components/bosh-sahifa/OrderDrawer.jsx', 'src/seller/components/hamyon/lib.js', 'src/seller/components/hamyon/TxModal.jsx',
    'src/seller/pages/Hamyon.jsx', 'src/seller/pages/AnalitikaHisobot.jsx', 'src/seller/components/analitika/report.js',
    'src/seller/components/mahsulotlar/ProductForm.jsx', 'src/seller/components/bosh-sahifa/Desktop.jsx',
    'src/seller/components/bosh-sahifa/Mobile.jsx', 'src/seller/components/bosh-sahifa/QuickActions.jsx',
    'src/seller/pages/BuyurtmaDetail.jsx', 'src/seller/pages/Analitika.jsx', 'src/seller/pages/Sozlamalar.jsx', 'src/organizer/pages/Payments.jsx', 'src/organizer/data.js',
  ]
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    assert.ok(!/(?<![/\w.])0\.12\b/.test(src), `${f}: 0.12`)
    assert.ok(!/12 ?%/.test(src), `${f}: 12%`)
  }
})

test('0087: seller_orders 12% cheklovini olib tashlaydi, foiz qatorlardan hisoblanadi', () => {
  const sql = readFileSync('supabase/migrations/0087_commission_rules_blob_versions.sql', 'utf8')
  assert.match(sql, /create table if not exists public\.commission_rules/)
  assert.match(sql, /function public\.commission_rate_for/)
  assert.match(sql, /seller_order_items_b_commission/)
  assert.match(sql, /seller_orders_commission_rate_range/)
  assert.match(sql, /payments add column if not exists commission_rate/)
  assert.match(sql, /settled_via = 'platform'/, 'tashkilotchiga to‘g‘ridan-to‘g‘ri tushgan pul yechib olinmaydi')
  assert.match(sql, /function public\.save_user_blob/)
  assert.match(sql, /'launch-product'.*false/, 'ishga tushirish 5% muddati belgilanmaguncha o‘chiq')
})
