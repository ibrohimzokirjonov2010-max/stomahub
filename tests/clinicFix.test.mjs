import test from 'node:test'
import assert from 'node:assert/strict'
import { debtSummary, incomeOf, patientBalance } from '../src/clinicMoney.js'
import { buildReport } from '../src/reportData.js'
import { daySlots, nextFreeSlot, slotIssue } from '../src/clinicHours.js'
import { guardFutureStatuses, statusLockReason } from '../src/visitStatus.js'
import { planCalendarVisit, planRowStatus, planVisitLock } from '../src/planVisits.js'

const plan = (id, pid, name, price, extra = {}) => ({ id, code: id, patient: { id: pid, name }, stages: [{ id: `${id}-s1`, title: 'Implant', price, status: 'rejada', teeth: [] }], paid: 0, payments: [], ...extra })

test('qarz: reja summasi − to‘langan, tushum faqat to‘lovlar', () => {
  const patients = [{ id: 'p1', name: 'Ali' }, { id: 'p2', name: 'Vali' }]
  const plans = [plan('DR-0001', 'p1', 'Ali', 350000, { paid: 150000 }), plan('DR-0002', 'p2', 'Vali', 350000)]
  const payments = [{ id: 'c1', patientId: 'p1', name: 'Ali', amount: 150000, status: 'Tolandi', date: '10.12.2026', planId: 'DR-0001' }]
  const s = debtSummary({ patients, plans, payments })
  assert.equal(s.debt, 550000)
  assert.equal(s.income, 150000)
  assert.equal(s.byId.get('p1').debt, 200000)
  assert.equal(s.byId.get('p2').debt, 350000)
  assert.equal(s.debtors[0].id, 'p2')
})

test('qarz: rejaga yozilgan eski to‘lov ikki marta sanalmaydi, qaytarilgan to‘lov hisobga olinmaydi', () => {
  const p = { id: 'p1', name: 'Ali', paid: 100000, payments: [{ id: 'c1', sum: 100000, clinic: true }] }
  const pl = plan('DR-1', 'p1', 'Ali', 500000, { paid: 300000, payments: [{ date: '2026-12-10', sum: 100000 }] })
  const rows = [
    { id: 'c1', patientId: 'p1', amount: 100000, status: 'Tolandi', date: '10.12.2026' },
    { id: 'c2', patientId: 'p1', amount: 50000, status: 'Qaytarilgan', date: '11.12.2026' },
  ]
  const b = patientBalance(p, { plans: [pl], payments: rows })
  // 100k (kassa) + 200k (faqat rejada) = 300k; eski p.paid — kassa nusxasi
  assert.equal(b.paid, 300000)
  assert.equal(b.debt, 200000)
  assert.equal(incomeOf(rows), 100000)
})

test('hisobot: yakunlangan qabul sanaladi, top xizmat — haqiqiy nom', () => {
  const visits = [
    { id: 'v1', date: '2026-12-21', status: 'yakun', services: [{ name: 'Implant Osstem', price: 3000000 }] },
    { id: 'v2', date: '2026-12-05', status: 'tasdiq', service: 'Konsultatsiya' },
  ]
  const payments = [{ id: 'c1', amount: 150000, status: 'Tolandi', date: '10.12.2026', service: 'Davolash rejasi DR-0001' }]
  const r = buildReport({ visits, payments, period: 'month', today: '2026-12-18' })
  assert.equal(r.appointments, 2)
  assert.equal(r.done, 1)
  assert.equal(r.services[0].name, 'Implant Osstem')
  assert.equal(r.revenue, 150000)
})

const S = { open: '09:00', close: '18:00', lunch: true, lunch_start: '13:00', lunch_end: '14:00', days_off: [6] }

test('ish vaqti: dam olish, tushlik, ish vaqtidan tashqari, o‘tgan vaqt', () => {
  assert.equal(slotIssue(S, '2026-12-20', '10:00'), 'Dam olish kuni') // yakshanba
  assert.match(slotIssue(S, '2026-12-21', '13:00'), /^Tushlik/)
  assert.match(slotIssue(S, '2026-12-21', '08:00'), /^Ish vaqtidan tashqari/)
  assert.equal(slotIssue(S, '2026-12-17', '10:00', { today: '2026-12-18' }), 'O‘tgan sana')
  assert.equal(slotIssue(S, '2026-12-18', '10:00', { today: '2026-12-18', nowMin: 11 * 60 }), 'Bu vaqt o‘tib ketgan')
  assert.equal(slotIssue(S, '2026-12-21', '10:00', { today: '2026-12-18' }), '')
  assert.ok(!daySlots(S, '2026-12-21').includes('13:00'))
  assert.deepEqual(daySlots(S, '2026-12-20', ['11:30']), ['11:30'])
})

test('avtomatik qabul: o‘tgan sana emas, eng yaqin bo‘sh vaqt', () => {
  const busy = [{ date: '2026-12-18', start: '17:00', dur: 30, room: 'Kreslo 1' }]
  // reja boshlanishi o‘tgan sana; bugun 17:40 → bugun bo‘sh vaqt qolmagan, keyingi ish kuni 09:00 (shanba)
  const slot = nextFreeSlot(S, busy, '2026-12-01', { room: 'Kreslo 1', today: '2026-12-18', nowMin: 17 * 60 + 40 })
  assert.deepEqual(slot, { date: '2026-12-19', start: '09:00' })
  const sun = nextFreeSlot(S, [], '2026-12-20', { today: '2026-12-18', nowMin: 0 })
  assert.equal(sun.date, '2026-12-21')
})

test('kelajakdagi qabul: Qabulda / Yakunlangan qo‘yib bo‘lmaydi', () => {
  assert.equal(statusLockReason('qabulda', '2026-12-21', '2026-12-18'), 'Qabul kuni hali kelmagan')
  assert.equal(statusLockReason('yakun', '2026-12-18', '2026-12-18'), '')
  assert.equal(statusLockReason('bekor', '2026-12-21', '2026-12-18'), '')
  const prev = [{ id: 'a', date: '2026-12-21', status: 'tasdiq' }]
  const next = guardFutureStatuses(prev, [{ id: 'a', date: '2026-12-21', status: 'yakun' }], '2026-12-18')
  assert.equal(next[0].status, 'tasdiq')
  assert.equal(planVisitLock('bajarildi', '2026-12-21', '2026-12-18'), 'Qabul kuni hali kelmagan')
  assert.equal(planVisitLock('bekor', '2026-12-21', '2026-12-18'), '')
})

test('reja → kalendar qabuli: bosqich bog‘lanadi, holat kalendardan', () => {
  const pl = plan('DR-1', 'p1', 'Ali', 500000)
  const v = planCalendarVisit(pl, pl.stages[0], { id: 'n1', date: '2026-12-21', start: '10:00', room: 'Kreslo 1' })
  assert.equal(v.patientId, 'p1')
  assert.equal(v.services[0].stageId, 'DR-1-s1')
  assert.equal(v.status, 'tasdiq')
  assert.equal(planRowStatus('yakun'), 'bajarildi')
  assert.equal(planRowStatus('kelmadi'), 'bekor')
})

import { expiryUz, stockMove } from '../src/omborMove.js'

test('ombor: Kirim / Chiqim, zaxira 0 dan pastga tushmaydi; muddat o‘zbekcha', () => {
  const row = { qty: 5, unit: 'quti' }
  assert.deepEqual(stockMove(row, 'kirim', '3'), { qty: 8 })
  assert.deepEqual(stockMove(row, 'chiqim', 5), { qty: 0 })
  assert.equal(stockMove(row, 'chiqim', 6).error, 'Omborda faqat 5 quti bor')
  assert.ok(stockMove(row, 'kirim', '0').error)
  assert.equal(expiryUz('2026-11-08'), '8-noyabr, 2026')
  assert.equal(expiryUz('31.12.2027'), '31-dekabr, 2027')
  assert.equal(expiryUz(''), '—')
})

import { planToothKind, planToothLabel, planToothState, planToothTint } from '../src/teeth/planChart.js'

test('reja tish kartasi: asos — bemor holati, rejadagi ish "bajarilgan" ko‘rinmaydi', () => {
  const base = { 36: 'caries', 11: 'filling' }
  const stages = [
    { title: 'Implant', teeth: [36], status: 'rejada', art: 'implant' },
    { title: 'Plomba', teeth: [46], status: 'bajarildi', art: 'filling' },
    { title: 'Krona', teeth: [21], status: 'bekor', art: 'crown' },
  ]
  assert.equal(planToothState(stages, base, 36), 'caries')
  assert.equal(planToothKind(stages, 36), undefined)
  assert.equal(planToothState(stages, base, 46), 'filling')
  assert.equal(planToothKind(stages, 46), 'plomba')
  assert.equal(planToothState(stages, base, 11), 'filling')
  assert.equal(planToothState(stages, base, 21), undefined)
  assert.equal(planToothLabel(stages, base, 36), 'Karies · rejalashtirilgan: Implant')
  const T = { jarayonda: 'j', rejada: 'r', bajarildi: 'b' }
  assert.equal(planToothTint(stages, 36, T), 'r')
  assert.equal(planToothTint(stages, 21, T), undefined)
})
