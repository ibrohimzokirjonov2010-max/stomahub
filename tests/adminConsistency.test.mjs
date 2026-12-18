// node --test tests/ — admin panel: holat/hisob mosligi, naqd to‘lov, grafik o‘qi, rollar
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  appEffectiveStatus, axisSom, cashCollected, docsNote, niceScale, payMethodsText, payStatusLabel, payStatusTone, primaryRoles,
} from '../src/admin/format.js'

test('grafik o‘qi: yorliqlar takrorlanmaydi ("2 mln" ikki marta chiqmaydi)', () => {
  for (const max of [4, 870, 9500, 45000, 870000, 1.8e6, 2.1e6, 3.6e6, 7.2e6, 9e6, 1.3e7, 2.4e8, 3.1e9]) {
    const { top, step } = niceScale(max)
    assert.ok(top >= max, `top ${top} < max ${max}`)
    assert.equal(top, step * 4)
    const ticks = [4, 3, 2, 1, 0].map((k) => axisSom((top * k) / 4))
    assert.equal(new Set(ticks).size, ticks.length, `takror: ${ticks.join(' | ')}`)
  }
  assert.equal(axisSom(1.5e6), '1,5 mln')
  assert.equal(axisSom(2e6), '2 mln')
  assert.equal(axisSom(250000), '250 ming')
  assert.equal(axisSom(0), '0')
})

test('naqd: yetkazilgan buyurtma = to‘langan (held/pending bo‘lsa ham); onlayn o‘zgarmaydi', () => {
  assert.equal(payStatusLabel('held', 'cash', 'yetkazildi'), 'To‘landi (naqd)')
  assert.equal(payStatusLabel('pending', 'naqd', 'yetkazildi'), 'To‘landi (naqd)')
  assert.equal(payStatusLabel('held', 'cash', 'yetkazilmoqda'), 'Kutilmoqda (naqd)')
  assert.equal(payStatusLabel('failed', 'cash', 'bekor_qilindi'), 'Bekor qilindi')
  assert.equal(payStatusLabel('held', 'cash', 'bekor_qilindi'), 'Bekor qilindi')
  assert.equal(payStatusLabel('refunded', 'cash', 'yetkazildi'), 'Qaytarildi')
  assert.equal(payStatusLabel('held', 'click', 'yetkazildi'), 'Escrowda')
  assert.equal(payStatusLabel('pending', 'payme', 'yetkazildi'), 'Kutilmoqda')
  assert.ok(cashCollected('held', 'cash', 'yetkazildi'))
  assert.ok(!cashCollected('held', 'click', 'yetkazildi'))
  assert.equal(payStatusTone('held', 'cash', 'yetkazildi'), 'teal')
  assert.equal(payStatusTone('held', 'click', 'yetkazildi'), 'blue')
})

test('dashboard to‘lov usullari ma’lumotdan; hammasi naqd bo‘lsa — "Naqd"', () => {
  assert.equal(payMethodsText([{ method: 'cash', count: 12 }]), 'Naqd')
  assert.equal(payMethodsText([{ method: 'cash', count: 3 }, { method: 'naqd', count: 1 }]), 'Naqd')
  assert.equal(payMethodsText([{ method: 'cash', count: 3 }, { method: 'click', count: 1 }]), 'Naqd / Click')
  assert.equal(payMethodsText([], [{ payment_method: 'cash' }, { payment_method: 'cash' }]), 'Naqd')
  assert.equal(payMethodsText([], []), 'To‘lovlar hali yo‘q')
  assert.doesNotMatch(payMethodsText([{ method: 'cash', count: 5 }]), /UZCARD|HUMO/)
})

test('ariza holati profil bilan birga: tasdiqlangan sotuvchining arizasi "Kutilmoqda" emas', () => {
  const app = (status, applicant, kind = 'seller') => ({ status, kind, applicant })
  assert.equal(appEffectiveStatus(app('pending', { seller_status: 'approved' })), 'approved')
  assert.equal(appEffectiveStatus(app('pending', { seller_status: 'rejected' })), 'rejected')
  assert.equal(appEffectiveStatus(app('pending', { seller_status: 'pending', blocked: true })), 'blocked')
  assert.equal(appEffectiveStatus(app('pending', { seller_status: 'pending' })), 'pending')
  assert.equal(appEffectiveStatus(app('pending', null)), 'pending')
  assert.equal(appEffectiveStatus(app('pending', [{ org_status: 'approved', seller_status: 'none' }], 'organizer')), 'approved')
  assert.equal(appEffectiveStatus(app('approved', { seller_status: 'blocked' })), 'approved')
})

test('foydalanuvchi roli: sotuvchi/tashkilotchi/admin "Shifokor" bo‘lib ko‘rinmaydi', () => {
  assert.deepEqual(primaryRoles({ roles: ['seller', 'shifokor'] }), ['seller'])
  assert.deepEqual(primaryRoles({ roles: ['organizer', 'talaba'] }), ['organizer'])
  assert.deepEqual(primaryRoles({ roles: ['admin', 'seller', 'shifokor'] }), ['admin'])
  assert.deepEqual(primaryRoles({ roles: ['shifokor'] }), ['shifokor'])
  assert.deepEqual(primaryRoles({ role: 'seller', user_type: 'shifokor' }), ['seller'])
  assert.deepEqual(primaryRoles({ role: 'customer', user_type: 'talaba' }), ['talaba'])
  assert.deepEqual(primaryRoles({ role: 'admin' }), ['admin'])
})

test('hujjatsiz tasdiqlash: ogohlantirish matni', () => {
  assert.match(docsNote(0), /Hujjat yuklanmagan/)
  assert.match(docsNote(3), /3 ta/)
})

test('0080: ariza+profil birga, naqd yetkazildi=paid, kechikkan va foydalanuvchilar soni', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0080_admin_consistency.sql', import.meta.url), 'utf8')
  const fn = (name) => {
    const i = sql.indexOf(`function public.${name}(`)
    assert.ok(i > 0, `${name} yo‘q`)
    return sql.slice(i, sql.indexOf('end $$;', i))
  }
  assert.match(fn('admin_review_seller'), /admin_review_application\(v_app/)
  assert.match(fn('admin_review_seller'), /update public\.seller_applications set status = 'rejected'/)
  assert.match(fn('admin_review_organizer'), /admin_review_application\(v_app/)
  assert.match(fn('admin_pending_counts'), /seller_status = 'pending' and not coalesce\(blocked, false\)/)
  // naqd: held ham paid bo‘ladi; onlayn tarmoq o‘zgarmagan
  const flow = fn('seller_orders_pay_flow')
  assert.match(flow, /v_cash and coalesce\(new\.payment_status, 'pending'\) in \('pending', 'held'\)/)
  assert.match(flow, /new\.payment_status in \('held', 'paid'\) then\s+new\.payment_status := 'refund_pending'/)
  const money = fn('admin_money')
  assert.match(money, /cp as \(select \* from allo where is_cash and not demo and status not in \('bekor_qilindi', 'yetkazildi'\)/)
  assert.match(money, /'escrow', coalesce\(\(select sum\(net \+ coalesce\(delivery_fee, 0\)\) from allo where not is_cash/)
  assert.match(fn('admin_orders_list'), /status in \('yangi', 'tasdiqlandi', 'tayyorlanmoqda'\)\s+and public\.order_status_since\(o\) < now\(\) - interval '48 hours'/)
  assert.match(fn('admin_users_list'), /'all', count\(\*\) filter \(where not is_admin_acc\)/)
  assert.match(fn('admin_user_roles'), /when p\.role = 'admin' then array\['admin'\]/)
  assert.match(fn('admin_dashboard'), /'by_method', m->'by_method'/)
  assert.match(fn('admin_content_list_base'), /sellerInfo/)
  assert.doesNotMatch(sql, /^\s*(delete from|truncate)/im)
})
