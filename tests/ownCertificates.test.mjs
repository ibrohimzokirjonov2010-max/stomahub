// node --test tests/ — shifokor o‘zi yuklagan sertifikat
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { certFromRow, accreditedCme, TYPES } from '../src/sertifikatData.js'

test('yuklangan sertifikat "own" turida, CME balisiz va raqamsiz', () => {
  const c = certFromRow({ id: 'a', course_id: 'own:1', kind: 'own', title: 'Endo kursi', issued_at: '2025-03-04', place: 'TDSI', hours: 12, cme: 9, file_url: 'u/1-a.pdf' })
  assert.equal(c.type, 'own')
  assert.equal(c.own, true)
  assert.equal(c.cme, 0)
  assert.equal(c.code, '')
  assert.equal(c.hours, 12)
  assert.equal(c.place, 'TDSI')
  assert.equal(c.date, '4-mart 2025')
  assert.equal(c.fileUrl, 'u/1-a.pdf')
})

test('CME jami faqat StomaHub seminarlaridan', () => {
  const rows = [
    certFromRow({ course_id: 'seminar:x', kind: 'seminar', cme: 6, issued_at: '2026-01-01' }),
    certFromRow({ course_id: 'own:y', kind: 'own', cme: 50, issued_at: '2026-01-01' }),
  ]
  assert.equal(accreditedCme(rows), 6)
  assert.ok(TYPES.some((t) => t.id === 'own'))
})

test('migratsiya: foydalanuvchi faqat own: qatorlarini yoza oladi, fayllar yopiq', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0084_own_certificates.sql', import.meta.url), 'utf8')
  assert.match(sql, /'user-certificates', 'user-certificates', false/)
  assert.match(sql, /for insert to authenticated\s+with check \(user_id = auth\.uid\(\) and course_id like 'own:%'/)
  assert.match(sql, /coalesce\(cme, 0\) = 0 and code is null/)
  assert.doesNotMatch(sql, /for all to authenticated/)
})
