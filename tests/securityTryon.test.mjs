import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('try-on: kalit faqat serverda, rasm saqlanmaydi', () => {
  const lib = read('api/_lib/tryon.js')
  assert.match(lib, /requireUser\(req\)/)
  assert.match(lib, /process\.env\.TRYON_API_KEY/)
  assert.doesNotMatch(lib, /supabase|\.storage\.|\.from\(|\.insert\(/)
  const ui = read('src/components/forma/TryOn.jsx')
  assert.doesNotMatch(ui, /TRYON_API_KEY|VITE_TRYON/)
  assert.match(ui, /\/api\/tryon/)
  assert.match(read('api/image-search.js'), /qs\.has\('tryon'\)\) return handleTryon/)
})

test('try-on tugmasi forma sahifalarida bor', () => {
  assert.match(read('src/pages/FormaItem.jsx'), /<TryOn garment=\{gallery\[0\]\}/)
  assert.match(read('src/components/mobile/MobileFormaItem.jsx'), /<TryOn garment=\{gallery\[0\]\}/)
})

test('Telegram webhook sirni talab qiladi va kontakt egasini tekshiradi', () => {
  const s = read('api/telegram/webhook.js')
  assert.match(s, /TELEGRAM_WEBHOOK_SECRET/)
  assert.match(s, /timingSafeEqual/)
  assert.match(s, /user_id/)
})

test('rasm qidiruvi faqat kirgan foydalanuvchiga', () => {
  assert.match(read('api/image-search.js'), /requireUser\(req\)/)
  assert.match(read('src/components/catalog/ImageSearch.jsx'), /Authorization: `Bearer \$\{token\}`/)
})

test('0079: tashkilotchi to‘lov va hamyonga yoza olmaydi', () => {
  const m = read('supabase/migrations/0079_security_fixes.sql')
  assert.match(m, /create policy payments_owner on public\.payments\s+for select/)
  assert.match(m, /create policy wallet_owner on public\.wallet_transactions\s+for select/)
  assert.match(m, /pg_advisory_xact_lock\(hashtext\('withdraw:'/)
  assert.match(m, /reserved_email_guard/)
})
