import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/migrations/0086_signup_phone_quiet.sql', import.meta.url), 'utf8')
const auth = readFileSync(new URL('../src/pages/Auth.jsx', import.meta.url), 'utf8')

test('0086: band raqam ro‘yxatdan o‘tishni to‘xtatmaydi', () => {
  assert.match(sql, /FUNCTION public\.handle_new_user\(\)/)
  assert.match(sql, /p\.phone = v_phone and p\.id <> new\.id\) then\s+v_phone := null;/)
  assert.ok(!/raw_user_meta_data->>'phone', ''\),\n/.test(sql.split('values (')[1] || ''), 'insert band raqam ustida ishlatmasin')
})

test('ro‘yxatdan o‘tish formasi raqamni oldindan tekshirmaydi', () => {
  assert.ok(!auth.includes("rpc('phone_registered'"))
})
