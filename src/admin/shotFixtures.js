/** DEV/shot fixtures for /admin-shot screenshots when RPCs are missing. */
const mask = '+998 ** *** ** **'
const img = (n, bg = 'CCFBF1') =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Crect fill='%23${bg}' width='80' height='80'/%3E%3Ctext x='40' y='48' text-anchor='middle' fill='%230F766E' font-size='16' font-family='sans-serif' font-weight='700'%3E${n}%3C/text%3E%3C/svg%3E`

export const SHOT_USERS = {
  total: 24581,
  counts: { all: 24581, shifokor: 8932, talaba: 15649 },
  rows: [
    { id: 'u1', name: 'Alimov Sardor', user_type: 'shifokor', roles: ['seller', 'shifokor'], city: 'Toshkent shahri', created_at: '2026-10-28T14:27:00', phone: '+998901112233', blocked: false, avatar: null },
    { id: 'u2', name: 'Karimova Dilnoza', user_type: 'talaba', city: 'Samarqand', created_at: '2026-10-27T11:05:00', phone: '+998901112244', blocked: false, avatar: null },
    { id: 'u3', name: 'Tursunov Bekzod', user_type: 'shifokor', city: 'Farg‘ona', created_at: '2026-10-26T09:40:00', phone: '+998901112255', blocked: true, avatar: null },
    { id: 'u4', name: 'Rahimova Madina', user_type: 'talaba', city: 'Andijon', created_at: '2026-10-25T16:12:00', phone: '+998901112266', blocked: false, avatar: null },
    { id: 'u5', name: 'Usmonov Javlon', user_type: 'shifokor', city: 'Buxoro', created_at: '2026-10-24T10:00:00', phone: '+998901112277', blocked: false, avatar: null },
    { id: 'u6', name: 'Nazarova Sevara', user_type: 'talaba', city: 'Namangan', created_at: '2026-10-23T13:22:00', phone: '+998901112288', blocked: false, avatar: null },
    { id: 'u7', name: 'Qodirov Aziz', user_type: 'shifokor', city: 'Xorazm', created_at: '2026-10-22T08:15:00', phone: '+998901112299', blocked: false, avatar: null },
    { id: 'u8', name: 'Ismoilova Nilufar', user_type: 'talaba', city: 'Qashqadaryo', created_at: '2026-10-21T17:48:00', phone: '+998901112200', blocked: true, avatar: null },
    { id: 'u9', name: 'Ergashev Jasur', user_type: 'shifokor', city: 'Surxondaryo', created_at: '2026-10-20T12:30:00', phone: '+998901112211', blocked: false, avatar: null },
    { id: 'u10', name: 'Abdullayeva Mohira', user_type: 'talaba', city: 'Toshkent viloyati', created_at: '2026-10-19T15:05:00', phone: '+998901112222', blocked: false, avatar: null },
  ],
}

export const SHOT_USER_DETAIL = {
  id: 'u1', name: 'Alimov Sardor', user_type: 'shifokor', city: 'Toshkent shahri',
  phone: mask, email: '********@mail.uz', blocked: false, created_at: '2026-10-28T14:27:00',
  orders_count: 12, seminars_count: 3, address: 'Yunusobod tumani',
}

export const SHOT_SELLERS = {
  total: 214, counts: { all: 214, pending: 12, approved: 186, blocked: 16 },
  rows: [
    { id: 's1', name: 'Karimov Behzod', shop_name: 'MedStom', city: 'Toshkent', phone: mask, seller_status: 'pending', created_at: '2026-10-28T14:27:00', products_count: 48, rating: 4.8, avatar: null },
    { id: 's2', name: 'DentPro LLC', shop_name: 'DentPro', city: 'Samarqand', phone: mask, seller_status: 'approved', created_at: '2026-09-12T10:00:00', products_count: 120, rating: 4.6, avatar: null },
    { id: 's3', name: 'SmileLab', shop_name: 'SmileLab', city: 'Farg‘ona', phone: mask, seller_status: 'approved', created_at: '2026-08-01T09:00:00', products_count: 64, rating: 4.9, avatar: null },
    { id: 's4', name: 'OralTech', shop_name: 'OralTech', city: 'Andijon', phone: mask, seller_status: 'blocked', created_at: '2026-07-15T11:00:00', products_count: 22, rating: 3.2, avatar: null },
    { id: 's5', name: 'BioDent', shop_name: 'BioDent', city: 'Buxoro', phone: mask, seller_status: 'pending', created_at: '2026-10-30T08:00:00', products_count: 0, rating: null, avatar: null },
  ],
}

export const SHOT_ORGS = {
  total: 86, counts: { all: 86, pending: 5, approved: 74, blocked: 7 },
  rows: [
    { id: 'o1', name: 'Dental Academy', city: 'Toshkent', phone: mask, org_status: 'pending', created_at: '2026-10-29T12:00:00', seminars: 4, avatar: null },
    { id: 'o2', name: 'Implant School', city: 'Samarqand', phone: mask, org_status: 'approved', created_at: '2026-08-10T10:00:00', seminars: 12, avatar: null },
    { id: 'o3', name: 'Ortho Club', city: 'Namangan', phone: mask, org_status: 'approved', created_at: '2026-06-01T09:00:00', seminars: 8, avatar: null },
    { id: 'o4', name: 'ProDent Edu', city: 'Buxoro', phone: mask, org_status: 'blocked', created_at: '2026-05-20T14:00:00', seminars: 2, avatar: null },
  ],
}

export const SHOT_CAMPAIGNS = {
  total: 128, counts: { all: 128, moderatsiyada: 18, faol: 86, toxtatilgan: 14, rad_etilgan: 6, yakunlangan: 4 },
  rows: [
    { id: 'c1', title: 'Kompozit materiallar −15%', shop_name: 'MedStom', city: 'Toshkent', status: 'moderatsiyada', kind: 'qidiruv', daily_budget: 50000, total_budget: 1500000, days: 30, created_at: '2026-11-01T11:00:00', image_url: img(1), phone: mask, products: 3 },
    { id: 'c2', title: 'Yangi implantlar', shop_name: 'DentPro', city: 'Samarqand', status: 'faol', kind: 'banner', daily_budget: 100000, total_budget: 3000000, days: 30, created_at: '2026-10-20T09:00:00', image_url: img(2, '99F6E4'), phone: mask, approved_at: '2026-10-20T12:00:00', products: 2 },
    { id: 'c3', title: 'Kuz aksiyasi', shop_name: 'SmileLab', city: 'Farg‘ona', status: 'toxtatilgan', pause_reason: 'Balans tugadi', kind: 'kategoriya', daily_budget: 20000, total_budget: 600000, days: 30, created_at: '2026-10-10T15:00:00', image_url: img(3, '5EEAD4'), phone: mask, approved_at: '2026-10-11T10:00:00', products: 1 },
    { id: 'c4', title: 'Seminar reklamasi', shop_name: 'OralTech', city: 'Buxoro', status: 'rad_etilgan', reject_reason: 'Mahsulot ma’lumotlari noto‘liq', kind: 'qidiruv', daily_budget: 15000, total_budget: 300000, days: 20, created_at: '2026-09-28T12:00:00', image_url: img(4, 'F0FDFA'), phone: mask, products: 1 },
  ],
}
export const SHOT_CAMPAIGN_DETAIL = {
  ...SHOT_CAMPAIGNS.rows[0], kind: 'banner', image_url: '/images/market/g-main.jpg', headline: 'Kompozitlar — 15% chegirma', body_text: 'Noyabr oyi davomida barcha kompozit materiallarga maxsus narx', cta_text: 'Chegirmani ko‘rish', description: 'Kompozit plombalash materiallariga noyabr chegirmasi.', starts_on: '2026-11-03', ends_on: '2026-12-02', region: 'Barcha hududlar',
  balance: 250000, stats: { impressions: 0, clicks: 0, spent: 0 }, seller: { shop_name: 'MedStom', phone: mask },
  products: [
    { id: 'p1', name: 'Filtek Z250 kompozit 4g', price: 185000, status: 'active', category: 'Materiallar', image_url: img('Z') },
    { id: 'p2', name: 'Bond adgeziv 5ml', price: 120000, status: 'active', category: 'Materiallar', image_url: img('B', '99F6E4') },
  ],
}
export const SHOT_AD_TOPUPS = {
  total: 3, counts: { all: 9, kutilmoqda: 3, tasdiqlandi: 5, rad_etildi: 1, pending_sum: 1300000 },
  rows: [
    { id: 't1', shop_name: 'MedStom', city: 'Toshkent', phone: mask, amount: 500000, method: 'naqd', note: 'Ertaga ofisga olib boraman', status: 'kutilmoqda', created_at: '2026-11-02T10:15:00', balance: 0, receipt_url: '' },
    { id: 't2', shop_name: 'DentPro', city: 'Samarqand', phone: mask, amount: 700000, method: 'bank', note: 'To‘lov topshiriqnomasi №118', status: 'kutilmoqda', created_at: '2026-11-02T09:02:00', balance: 42000, receipt_url: img('Chek', 'FFF7ED') },
    { id: 't3', shop_name: 'SmileLab', city: 'Farg‘ona', phone: mask, amount: 100000, method: 'naqd', note: '', status: 'kutilmoqda', created_at: '2026-11-01T17:40:00', balance: 0, receipt_url: '' },
  ],
}

export const SHOT_ORDERS = {
  total: 1245, counts: { all: 1245, yangi: 42, tayyorlanmoqda: 68, yetkazilmoqda: 95, yetkazildi: 980, bekor_qilindi: 60 },
  rows: [
    { id: '1', code: 'STQ-00128', created_at: '2026-10-31T16:24:00', customer_phone: mask, shop_name: 'MedStom', subtotal: 2450000, status: 'yetkazildi', payment_method: 'uzcard', image_url: img(1) },
    { id: '2', code: 'STQ-00127', created_at: '2026-10-31T14:18:00', customer_phone: mask, shop_name: 'DentPro', subtotal: 1750000, status: 'yetkazilmoqda', payment_method: 'humo', image_url: img(2, '99F6E4') },
    { id: '3', code: 'STQ-00126', created_at: '2026-10-31T11:03:00', customer_phone: mask, shop_name: 'SmileLab', subtotal: 980000, status: 'tayyorlanmoqda', payment_method: 'click', image_url: img(3, '5EEAD4') },
    { id: '4', code: 'STQ-00125', created_at: '2026-10-30T18:42:00', customer_phone: mask, shop_name: 'OralTech', subtotal: 3200000, status: 'yetkazildi', payment_method: 'payme', image_url: img(4, 'F0FDFA') },
    { id: '5', code: 'STQ-00124', created_at: '2026-10-30T15:11:00', customer_phone: mask, shop_name: 'DentPro', subtotal: 670000, status: 'bekor_qilindi', payment_method: 'uzcard', image_url: img(5, 'A7F3D0') },
  ],
}

const esc = (r) => ({ ...r, amount: r.subtotal, commission: Math.round(r.subtotal * 0.12), payout: r.subtotal - Math.round(r.subtotal * 0.12) })
export const SHOT_ESCROW = {
  summary: { held: 6820000, orders_held: 3, disputes_open: 1, refund_pending: 980000, refund_pending_orders: 1, seller_payable: 4980800, commission: 1131600 },
  total: 6,
  rows: [
    esc({ id: 'e1', code: 'STQ-00131', created_at: '2026-10-30T10:12:00', customer_phone: mask, shop_name: 'DentPro', subtotal: 1750000, status: 'yetkazildi', payment_method: 'click', payment_status: 'held', dispute_status: 'open', dispute_reason: 'Qutida 2 ta mahsulot yetishmayapti', dispute_opened_at: '2026-11-01T09:40:00', delivered_at: '2026-10-31T17:20:00' }),
    esc({ id: 'e2', code: 'STQ-00130', created_at: '2026-10-31T12:05:00', customer_phone: mask, shop_name: 'MedStom', subtotal: 2450000, status: 'yetkazildi', payment_method: 'payme', payment_status: 'held', dispute_status: 'none', delivered_at: '2026-11-01T15:00:00', auto_release_at: '2026-11-04T15:00:00' }),
    esc({ id: 'e3', code: 'STQ-00129', created_at: '2026-11-01T09:30:00', customer_phone: mask, shop_name: 'SmileLab', subtotal: 2620000, status: 'yetkazilmoqda', payment_method: 'click', payment_status: 'held', dispute_status: 'none' }),
    esc({ id: 'e4', code: 'STQ-00126', created_at: '2026-10-29T11:03:00', customer_phone: mask, shop_name: 'SmileLab', subtotal: 980000, status: 'bekor_qilindi', payment_method: 'payme', payment_status: 'refund_pending', dispute_status: 'resolved_refund', escrow_refund_reason: 'Mahsulot omborda yo‘q' }),
    esc({ id: 'e5', code: 'STQ-00125', created_at: '2026-10-27T18:42:00', customer_phone: mask, shop_name: 'OralTech', subtotal: 3200000, status: 'yetkazildi', payment_method: 'click', payment_status: 'released', dispute_status: 'none', buyer_confirmed_at: '2026-10-29T10:00:00', delivered_at: '2026-10-28T16:00:00' }),
    // naqd + yetkazilgan: ‘held’ bo‘lib qolgan eski yozuv ham “To‘landi (naqd)” ko‘rinadi
    esc({ id: 'e6', code: 'STQ-00124', created_at: '2026-10-26T10:00:00', customer_phone: mask, shop_name: 'MedStom', subtotal: 1350000, status: 'yetkazildi', payment_method: 'cash', payment_status: 'held', dispute_status: 'none', delivered_at: '2026-10-28T12:00:00' }),
  ],
}

export const SHOT_SELLER_PAYOUTS = {
  summary: { due: 4980800, due_sellers: 2, paid: 18450000, commission: 2516000 },
  total: 2,
  rows: [
    { seller_id: 's1', shop_name: 'OralTech', due: 2816000, due_orders: 1, paid: 9200000, commission: 1640000, last_paid_at: '2026-10-20T12:00:00', bank: 'Kapitalbank', mfo: '01088', account: '2020 8000 •••• 4417', stir: '309876543',
      items: [{ id: 'l1', code: 'STQ-00125', amount: 2816000, gross: 3200000, commission: 384000, released_at: '2026-10-29T10:00:00' }] },
    { seller_id: 's2', shop_name: 'MedStom', due: 2164800, due_orders: 1, paid: 9250000, commission: 876000, last_paid_at: '2026-10-25T12:00:00', bank: 'Ipak Yo‘li banki', mfo: '00444', account: '2020 8000 •••• 9021', stir: '305112233',
      items: [{ id: 'l2', code: 'STQ-00118', amount: 2164800, gross: 2460000, commission: 295200, released_at: '2026-10-30T09:00:00' }] },
  ],
}

export const SHOT_APPROVALS = {
  total: 69,
  counts: { sellers: 12, organizers: 5, ads: 18, products_count: 34, seminars: 0 },
  rows: [
    { id: 's1', kind: 'seller', title: 'MedStom', subtitle: 'Sotuvchi arizasi', sender: 'Karimov Behzod', phone: mask, city: 'Toshkent', sent_at: '2026-10-28T14:27:00', docs: 4, thumb: null },
    { id: 'o1', kind: 'organizer', title: 'Dental Academy', subtitle: 'Tashkilotchi arizasi', sender: 'Dental Academy', phone: mask, city: 'Toshkent', sent_at: '2026-10-29T12:00:00', docs: 0, thumb: null },
    { id: 'c1', kind: 'ad', title: 'Chegirma kampaniyasi', subtitle: 'E’lon moderatsiyasi', sender: 'MedStom', phone: mask, city: 'Toshkent', sent_at: '2026-10-30T11:00:00', docs: 0, thumb: img(1) },
    { id: 'p1', kind: 'product', title: 'Implant set Pro', subtitle: 'Mahsulot moderatsiyasi', sender: 'DentPro', phone: mask, city: 'Samarqand', sent_at: '2026-10-31T09:00:00', docs: 2, thumb: img(2, '99F6E4') },
  ],
}

export const SHOT_FINANCE = {
  turnover: 482650000, commission: 57918000, payout: 424732000, commission_rate: 0.12,
  payouts_pending: 18450000, payouts_paid: 312000000,
  by_method: [
    { method: 'uzcard', sum: 182400000, count: 420 },
    { method: 'humo', sum: 156200000, count: 380 },
    { method: 'click', sum: 86400000, count: 265 },
    { method: 'payme', sum: 57650000, count: 180 },
  ],
}

export const SHOT_PAYOUTS = {
  total: 48, counts: { all: 48, kutilmoqda: 12, tolandi: 30, rad_etildi: 6 },
  rows: [
    { id: 'po1', amount: 4500000, method: 'uzcard', status: 'kutilmoqda', note: 'Oktabr hisobi', created_at: '2026-10-31T10:00:00', shop_name: 'MedStom', phone: mask },
    { id: 'po2', amount: 8200000, method: 'humo', status: 'tolandi', note: '', created_at: '2026-10-28T12:00:00', shop_name: 'DentPro', phone: mask },
    { id: 'po3', amount: 2100000, method: 'click', status: 'rad_etildi', note: 'Rekvizit xato', created_at: '2026-10-25T09:00:00', shop_name: 'SmileLab', phone: mask },
    { id: 'po4', amount: 5600000, method: 'payme', status: 'kutilmoqda', note: '', created_at: '2026-10-30T16:00:00', shop_name: 'OralTech', phone: mask },
  ],
}

export const SHOT_COMPLAINTS = {
  total: 36, counts: { all: 36, yangi: 8, jarayonda: 11, yopildi: 17 },
  rows: [
    { id: 'c1', code: 'SHK-00012', subject: 'Noto‘g‘ri mahsulot yetkazildi', status: 'yangi', created_at: '2026-10-30T10:00:00', reporter_name: 'Alimov S.', reporter_phone: mask, body: 'Buyurtmada boshqa brend keldi.' },
    { id: 'c2', code: 'SHK-00011', subject: 'Kechikkan yetkazib berish', status: 'jarayonda', created_at: '2026-10-29T12:00:00', reporter_name: 'Karimova D.', reporter_phone: mask, body: '3 kundan beri kelmayapti.' },
    { id: 'c3', code: 'SHK-00010', subject: 'Sifat shikoyati', status: 'yopildi', created_at: '2026-10-28T09:00:00', reporter_name: 'Tursunov B.', reporter_phone: mask, body: 'Qadoq shikastlangan.', resolution: 'Qaytarib berildi.' },
  ],
}

export const SHOT_REPORTS = {
  turnover: 482650000, commission: 57918000, orders: 1245, users_new: 1248,
  daily: Array.from({ length: 31 }, (_, i) => ({ day: i + 1, sum: Math.round(8e6 + Math.abs(Math.sin(i * 0.7)) * 28e6 + (i % 5) * 2e6) })),
  top_sellers: [
    { shop: 'MedStom', orders: 186, sum: 98400000 },
    { shop: 'DentPro', orders: 152, sum: 81200000 },
    { shop: 'SmileLab', orders: 128, sum: 64500000 },
  ],
  categories: [
    { name: 'Materiallar', orders: 382, sum: 298400000 },
    { name: 'Implantlar', orders: 286, sum: 198400000 },
    { name: 'Uskunalar', orders: 214, sum: 162300000 },
  ],
}

export const SHOT_SETTINGS = {
  platform_name: 'StomaHub',
  tagline: 'Stomatologlar uchun yagona platforma',
  description: 'Stomatologiya materiallari, uskunalar va seminarlar marketplace.',
  site_url: 'https://stomahub.uz',
  contact_phone: '+998901112233',
  contact_email: 'info@stomahub.uz',
  primary_color: '#0F766E',
  commission_pct: 12,
  payment_methods: ['uzcard', 'humo', 'click', 'payme'],
  notify_orders: true, notify_sellers: true, notify_organizers: true, notify_complaints: true,
  twofa_required: true, ip_restrict: false,
}

export function shotRpc(name, args = {}) {
  switch (name) {
    case 'admin_users_list': return SHOT_USERS
    case 'admin_user_detail': return SHOT_USER_DETAIL
    case 'admin_user_block': return { ok: true }
    case 'admin_sellers_list': return SHOT_SELLERS
    case 'admin_seller_application': return {
      id: 's1', name: 'Karimov Behzod Anvarovich', shop_name: 'MedStom', phone: mask, email: '********@mail.uz',
      city: 'Toshkent', address: 'Yunusobod', seller_status: 'pending', seller_docs: [],
      org_type: 'MChJ', stir: '309876543', categories: ['Materiallar', 'Asboblar'], created_at: '2026-10-28T14:27:00',
    }
    case 'admin_review_seller': return { ok: true }
    case 'admin_organizers_list': return SHOT_ORGS
    case 'admin_organizer_detail': return { ...SHOT_ORGS.rows[0], email: '********@mail.uz', address: 'Chilonzor', docs: [] }
    case 'admin_review_organizer': return { ok: true }
    case 'admin_campaigns_list': return SHOT_CAMPAIGNS
    case 'admin_campaign_detail': return SHOT_CAMPAIGN_DETAIL
    case 'admin_review_campaign': return { ok: true, status: 'faol' }
    case 'admin_ad_topups_list': return SHOT_AD_TOPUPS
    case 'admin_review_ad_topup': return { ok: true }
    case 'admin_orders_list': return SHOT_ORDERS
    case 'admin_order_detail': return { ...SHOT_ORDERS.rows[0], items: [{ name: 'Implant set', qty: 2, price: 1225000, image_url: img(1) }], commission: 294000, payout: 2156000 }
    case 'admin_escrow': return args?.p_tab && args.p_tab !== 'all' ? { ...SHOT_ESCROW, rows: SHOT_ESCROW.rows.filter((r) => ({ held: ['held', 'paid'].includes(r.payment_status), dispute: r.dispute_status === 'open', refund: r.payment_status === 'refund_pending', released: r.payment_status === 'released', cash: r.payment_method === 'cash' })[args.p_tab]) } : SHOT_ESCROW
    case 'admin_escrow_release': return { ok: true, payment_status: 'released' }
    case 'admin_escrow_refund': return { ok: true, payment_status: 'refund_pending' }
    case 'admin_escrow_mark_refunded': return { ok: true, payment_status: 'refunded' }
    case 'admin_seller_payouts': return SHOT_SELLER_PAYOUTS
    case 'admin_mark_seller_paid': return { ok: true, amount: 2816000, count: 1 }
    case 'admin_approvals_list': return SHOT_APPROVALS
    case 'admin_review_product': return { ok: true }
    case 'admin_finance': return SHOT_FINANCE
    case 'admin_payouts_list': return SHOT_PAYOUTS
    case 'admin_review_payout': return { ok: true }
    case 'admin_complaints_list': return SHOT_COMPLAINTS
    case 'admin_complaint_update': return { ok: true }
    case 'admin_reports': return SHOT_REPORTS
    case 'admin_settings_get': return SHOT_SETTINGS
    case 'admin_settings_set': return SHOT_SETTINGS
    default: return null
  }
}
