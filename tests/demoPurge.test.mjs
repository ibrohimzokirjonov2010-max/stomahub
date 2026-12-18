import test from 'node:test'
import assert from 'node:assert/strict'
import { isUserMadeId, scrubBlobPayload, scrubDemoList } from '../src/demoPurge.js'

test('haqiqiy bemor demo ismga mos kelsa ham o‘chmaydi', () => {
  const list = [
    { id: 'new-1797613690084', name: 'Karimova Dilnoza' },
    { id: 'new-1797613690085', name: 'Karimov Aziz' },
    { id: 'import-1797613690086-0', name: 'Tursunov Bobur' },
    { id: 'new-1797613690087', name: 'Aliyev Jasur' },
  ]
  assert.deepEqual(scrubDemoList(list), list)
  assert.deepEqual(scrubBlobPayload('patients', list), list)
})

test('eski demo seed yozuvlari tozalanadi, foydalanuvchiniki qoladi', () => {
  const list = [
    { id: 'karimov-aziz', name: 'Karimov Aziz' },
    { id: 'normatova-dilnoza', name: 'Normatova Dilnoza' },
    { id: 'tursunov-bobur', name: 'Tursunov Bobur' },
    { id: 'new-1797613690084', name: 'Karimova Dilnoza' },
    { id: 'new-1797613690099', name: 'Yangi Bemor' },
  ]
  assert.deepEqual(scrubDemoList(list).map((r) => r.id), ['new-1797613690084', 'new-1797613690099'])
})

test('bitta demo qator olib tashlanadi', () => {
  const list = [{ id: 'kp-2', name: 'Karimov Akmal' }, { id: 'p1797613690084', name: 'Ali Valiyev' }]
  assert.deepEqual(scrubDemoList(list).map((r) => r.id), ['p1797613690084'])
})

test('UUID va vaqt belgili id foydalanuvchiniki', () => {
  assert.equal(isUserMadeId('3f2b8c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f'), true)
  assert.equal(isUserMadeId('new-1797613690084'), true)
  assert.equal(isUserMadeId('karimov-aziz'), false)
  assert.equal(isUserMadeId('kp-3'), false)
})

test('technical phone/telegram emails are hidden from forms', async () => {
  const { isTechnicalEmail, publicEmail } = await import('../src/lib/techEmail.js')
  assert.equal(isTechnicalEmail('p998901110002@phone.stomahub.uz'), true)
  assert.equal(isTechnicalEmail('tg12345@telegram.stomahub.uz'), true)
  assert.equal(isTechnicalEmail('dr.aziz@gmail.com'), false)
  assert.equal(publicEmail('p998901110002@phone.stomahub.uz'), '')
  assert.equal(publicEmail(' dr.aziz@gmail.com '), 'dr.aziz@gmail.com')
})
