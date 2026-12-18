import test from 'node:test'
import assert from 'node:assert/strict'
import { dedupeCustomers, customerCount, findCustomer, phone9 } from '../src/seller/lib/customers.js'
import { buildWaybillHtml, escHtml, sellerRequisites } from '../src/seller/lib/waybill.js'
import { authDestination } from '../src/lib/authDestination.js'
import {
  checkinStatus, participantStatus, isLiveParticipant, soldCount, ticketSales, seminarStatus, seminarStatusLabel,
  promoStatus, promoPeriodText, promoRange, promoLabel, promoDiscount, maxTicketPrice, grossRevenue,
} from '../src/organizer/status.js'

test('customers: one buyer in several rows is counted once; list and dashboard agree', () => {
  const rows = [
    { id: 'm1', buyer_id: 'b1', source: 'marketplace', name: 'Ali', phone: '+998 90 123 45 67' },
    { id: 'x1', name: 'Ali (qo‘lda)', phone: '901234567' },
    { id: 'x2', name: 'Ali 2', phone: '998901234567' },
    { id: 'c2', name: 'Vali', phone: '+998 91 000 00 00' },
    { id: 'c3', name: 'Hidden', phone: '+998 93 000 00 00', hidden: true },
    { id: 'c4', name: 'Nophone' },
  ]
  const list = dedupeCustomers(rows)
  assert.equal(list.length, 4)
  const ali = list.find((c) => c.mergedIds.includes('x2'))
  assert.equal(ali.id, 'm1')
  assert.deepEqual(ali.mergedIds.sort(), ['m1', 'x1', 'x2'])
  assert.equal(customerCount(rows), 3) // yashirilgan hisobga kirmaydi
  assert.equal(findCustomer(rows, 'x1').id, 'm1')
  assert.equal(phone9('+998 (90) 123-45-67'), '901234567')
})

test('waybill escapes interpolated text and shows seller STIR and phone', () => {
  const html = buildWaybillHtml(
    { code: 'A<1>', created_at: '2026-12-01T10:00:00Z', customer_name: '<script>x</script>', subtotal: 100, items: [{ name: 'Gips & "Co"', qty: 2, price: 50, note: '<b>' }] },
    { shop: 'Dent <Shop> & Co', settings: { phone: '+998901112233', legal: { stir: '123456789' } }, address: 'Ko‘cha <1>' },
  )
  assert.ok(!html.includes('<script>x'))
  assert.ok(html.includes('Dent &lt;Shop&gt; &amp; Co'))
  assert.ok(html.includes('Gips &amp; &quot;Co&quot;'))
  assert.ok(html.includes('STIR: 123456789'))
  assert.ok(html.includes('Telefon: +998901112233'))
  assert.equal(escHtml(`'`), '&#39;')
  assert.deepEqual(sellerRequisites(null), { stir: '', org: '', phone: '' })
})

test('login destination follows actual role, chosen organizer goes to organizer registration', () => {
  assert.equal(authDestination({ role: 'organizer', intent: 'organizer' }), '/tashkilotchi')
  assert.equal(authDestination({ role: 'customer', intent: 'organizer' }), '/tashkilotchi-bolish')
  assert.equal(authDestination({ role: 'seller', intent: 'organizer' }), '/sotuvchi')
  assert.equal(authDestination({ role: 'customer', intent: 'customer' }), '/klinika')
  assert.equal(authDestination({ role: 'admin', intent: 'organizer' }), '/tashkilotchi')
  assert.equal(authDestination({ next: '/x', role: 'organizer' }), '/x')
})

test('organizer: one participant status, one sold count', () => {
  const people = [
    { seminarId: 's', pay: 'paid', ticket: 'VIP' },
    { seminarId: 's', pay: 'wait', ticket: 'standart ' },
    { seminarId: 's', pay: 'cancel', ticket: 'VIP' },
    { seminarId: 's', pay: 'refund', ticket: 'VIP' },
  ]
  assert.equal(soldCount('s', people), 2)
  const t = ticketSales([{ id: 1, name: 'VIP', seats: 10 }, { id: 2, name: 'Standart', seats: 5 }], people.filter(isLiveParticipant))
  assert.deepEqual(t.map((x) => x.sold), [1, 1])
  assert.equal(participantStatus({ pay: 'paid' }).label, 'To‘lov qilingan')
  assert.equal(checkinStatus({ pay: 'paid' }).label, 'Kutilmoqda')
  assert.equal(checkinStatus({ pay: 'paid', arrived: true }).label, 'Kirish qildi')
  assert.equal(checkinStatus({ pay: 'cancel' }).label, 'Bekor qilingan')
  assert.equal(seminarStatus('faol', true), 'yakunlangan')
  assert.equal(seminarStatus('bekor', true), 'bekor')
  assert.equal(seminarStatusLabel(seminarStatus('faol', false)), 'Rejalashtirilgan')
  assert.equal(grossRevenue([{ state: 'ok', sum: 500000 }, { state: 'wait', sum: 1 }, { state: 'refund', sum: 9 }]), 500000)
})

test('promo: expired shows as such, dates in Uzbek format, discount never above price', () => {
  const p = { status: 'faol', from: 'bugun', to: '2026-11-24', kind: 'summa', value: 900000 }
  assert.equal(promoStatus(p, '2026-12-18'), 'yakun')
  assert.equal(promoStatus({ ...p, status: 'nofaol' }, '2026-12-18'), 'nofaol')
  assert.equal(promoStatus({ status: 'faol', from: '1-yan 2027', to: '5-yan 2027' }, '2026-12-18'), 'reja')
  assert.equal(promoStatus({ status: 'faol', from: '1-dek', to: '31-dek 2026' }, '2026-12-18'), 'faol')
  assert.equal(promoPeriodText(p), '24-noyabr, 2026 gacha')
  assert.equal(promoPeriodText({ from: '20-dek', to: '5-yan 2027' }), '20-dekabr, 2026 – 5-yanvar, 2027')
  assert.deepEqual(promoRange({ from: promoLabel('2026-11-20'), to: promoLabel('2026-11-24') }), { from: '2026-11-20', to: '2026-11-24' })
  assert.equal(promoDiscount('summa', 900000, 500000), 500000)
  assert.equal(promoDiscount('foiz', 150, 500000), 500000)
  assert.equal(promoDiscount('foiz', 10, 500000), 50000)
  assert.equal(maxTicketPrice({ tickets: [{ price: 500000 }, { price: 900000, active: false }] }), 500000)
})
