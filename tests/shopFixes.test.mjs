import test from 'node:test'
import assert from 'node:assert/strict'
import { cartCounts, cartCountLabel } from '../src/lib/cartCount.js'
import { matchDistrict, TASHKENT_DISTRICTS } from '../src/lib/uzRegions.js'
import { clipText, stripTags } from '../src/lib/displayText.js'
import { liveTimeline, LIVE_STEPS } from '../src/lib/orderTimeline.js'
import { fixMojibake, cleanNotification } from '../src/lib/notifyModel.js'
import { productQuestionText, sellerAskHref } from '../src/lib/sellerAsk.js'
import { warrantyOf, viewOf } from '../src/ustalarData.js'

test('cart count: lines vs units are labelled without contradiction', () => {
  assert.deepEqual(cartCounts([]), { lines: 0, units: 0 })
  assert.equal(cartCountLabel([]), '0 dona')
  assert.equal(cartCountLabel([{ qty: 5 }]), '1 xil, 5 dona')
  assert.equal(cartCountLabel([{ qty: 1 }, { qty: 1 }]), '2 dona')
  const items = [{ qty: 2 }, { qty: 1 }, { qty: 2 }]
  assert.deepEqual(cartCounts(items), { lines: 3, units: 5 })
  assert.equal(cartCountLabel(items), '3 xil, 5 dona')
})

test('matchDistrict maps saved address district to the select list', () => {
  const list = ['Chilonzor', 'Yunusobod', 'Mirzo Ulug‘bek']
  assert.equal(matchDistrict(list, 'Chilonzor'), 'Chilonzor')
  assert.equal(matchDistrict(list, 'Chilonzor tumani'), 'Chilonzor')
  assert.equal(matchDistrict(list, 'mirzo ulug\'bek t.'), 'Mirzo Ulug‘bek')
  assert.equal(matchDistrict(list, 'Sergeli'), '')
  assert.equal(matchDistrict(list, ''), '')
  assert.ok(matchDistrict(TASHKENT_DISTRICTS, 'Chilonzor'))
})

test('clipText cuts at a word/sentence boundary and adds an ellipsis', () => {
  assert.equal(clipText('Qisqa matn', 180), 'Qisqa matn')
  const long = 'Birinchi gap juda uzun bo‘lmagan holda yozilgan. Ikkinchi gap esa ancha uzunroq va kesilishi kerak bo‘lgan qism.'
  const a = clipText(long, 60)
  assert.equal(a, 'Birinchi gap juda uzun bo‘lmagan holda yozilgan.')
  const b = clipText('alpha beta gamma delta epsilon', 20)
  assert.ok(b.endsWith('…'))
  assert.ok(!/\s…$/.test(b))
  assert.ok('alpha beta gamma delta epsilon'.startsWith(b.slice(0, -1)))
})

test('stripTags turns user HTML into plain text', () => {
  assert.equal(stripTags('<p>Salom <b>hamkasblar</b></p><p>2-qator</p>'), 'Salom hamkasblar\n2-qator')
  assert.equal(stripTags('a<br/>b'), 'a\nb')
  assert.equal(stripTags('<img src=x onerror=alert(1)>matn'), 'matn')
  assert.equal(stripTags('2 < 3 va 5 > 4'), '2 < 3 va 5 > 4')
  assert.equal(stripTags('Tom &amp; Jerry'), 'Tom &amp; Jerry') // no tags → untouched
  assert.equal(stripTags(null), '')
})

test('liveTimeline includes Tasdiqlandi and only real timestamps', () => {
  assert.equal(LIVE_STEPS.length, 5)
  const t = liveTimeline({ dbStatus: 'tayyorlanmoqda', mode: 'courier', createdAt: '2026-12-01T10:00:00Z', history: [{ status: 'tasdiqlandi', at: '2026-12-01T11:00:00Z' }] })
  assert.deepEqual(t.map((s) => s.label), ['Qabul qilindi', 'Tasdiqlandi', 'Tayyorlanmoqda', 'Yo‘lda', 'Yetkazildi'])
  assert.deepEqual(t.map((s) => s.state), ['done', 'done', 'current', 'todo', 'todo'])
  assert.equal(t[0].at, '2026-12-01T10:00:00Z')
  assert.equal(t[1].at, '2026-12-01T11:00:00Z')
  assert.equal(t[2].at, null)
  assert.equal(t[3].at, null)
  const p = liveTimeline({ dbStatus: 'yetkazildi', mode: 'pickup' })
  assert.deepEqual(p.map((s) => s.state), ['done', 'done', 'done', 'done', 'done'])
  assert.equal(p[4].label, 'Olib ketildi')
})

test('fixMojibake repairs UTF-8 read as Latin-1', () => {
  assert.equal(fixMojibake('Buyurtma Â· Yoâ€˜lda'), 'Buyurtma · Yo‘lda')
  assert.equal(fixMojibake('Oddiy matn · toza'), 'Oddiy matn · toza')
  assert.equal(fixMojibake(undefined), undefined)
  const row = { id: 1, title: 'A Â· B', body: 'ok' }
  assert.deepEqual(cleanNotification(row), { id: 1, title: 'A · B', body: 'ok' })
  const clean = { id: 2, title: 'A · B', body: 'ok' }
  assert.equal(cleanNotification(clean), clean)
})

test('seller question link uses the seller’s real contact or nothing', () => {
  const text = productQuestionText({ name: 'Kofferdam', url: 'https://example.test/product/1' })
  assert.ok(text.includes('"Kofferdam"'))
  assert.ok(text.endsWith('https://example.test/product/1'))
  assert.equal(sellerAskHref({ telegram: '@dental_shop' }, 'Salom'), 'https://t.me/dental_shop?text=Salom')
  assert.equal(sellerAskHref({ phone: '+998901234567' }, 'x'), 'tel:+998901234567')
  assert.equal(sellerAskHref({}, 'x'), null)
  assert.equal(sellerAskHref(null, 'x'), null)
})

test('master warranty has one source and no invented default', () => {
  const base = { tags: [], services: [] }
  assert.equal(warrantyOf({ ...base, warrantyShort: '1 yil' }), '1 yil')
  assert.equal(warrantyOf({ ...base, services: [{ name: 'Chaqiruv', meta: 'Kafolat: 3 oy' }] }), '3 oy')
  assert.equal(warrantyOf(base), '')
  assert.equal(viewOf({ ...base, services: [{ name: 'Chaqiruv', meta: 'Kafolat: 3 oy' }] }).warranty, 'Bajarilgan ishlar uchun 3 oy kafolat.')
  assert.equal(viewOf(base).warranty, '')
})
