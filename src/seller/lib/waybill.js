// Nakladnoy (yuk xati) HTML hujjati. Barcha matnlar (do‘kon nomi, mahsulot nomlari, xaridor,
// manzil, izohlar) HTML-ekranlanadi — maxsus belgilar (<, &, ") chop etiladigan hujjatni buzmaydi.
export const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const n0 = (x) => Math.round(Number(x) || 0).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')
const pad = (x) => String(x).padStart(2, '0')
const defaults = {
  num: n0,
  som: (x) => `${n0(x)} so‘m`,
  dmy: (d) => { const x = new Date(d); return `${pad(x.getDate())}.${pad(x.getMonth() + 1)}.${x.getFullYear()}` },
  hm: (d) => { const x = new Date(d); return `${pad(x.getHours())}:${pad(x.getMinutes())}` },
}

/** Sotuvchi rekvizitlari: STIR (seller_settings.legal.stir) va aloqa telefoni (seller_settings.phone). */
export function sellerRequisites(settings) {
  const legal = settings?.legal && typeof settings.legal === 'object' ? settings.legal : {}
  return { stir: String(legal.stir || '').trim(), org: String(legal.org_name || '').trim(), phone: String(settings?.phone || '').trim() }
}

export function buildWaybillHtml(o, { shop = '', settings = null, address = '', fmt = {} } = {}) {
  const f = { ...defaults, ...fmt }
  const e = escHtml
  const req = sellerRequisites(settings)
  const net = Math.max(0, Number(o.subtotal || 0) - Number(o.discount_amount || 0))
  const rows = (o.items || []).map((it, i) => `<tr><td>${i + 1}</td><td>${e(it.name)}${it.variant ? ` (${e(it.variant)})` : ''}${it.note ? `<br><small>${e(it.note)}</small>` : ''}${it.logo_path ? '<br><small>Logo fayli biriktirilgan (kabinetdan yuklab oling)</small>' : ''}</td><td>${e(it.qty)}</td><td>${e(f.num(it.price))}</td><td>${e(f.num(Number(it.price) * Number(it.qty)))}</td></tr>`).join('')
  const seller = [
    `Sotuvchi: ${e(shop)}${req.org && req.org !== shop ? ` (${e(req.org)})` : ''}`,
    req.stir ? `STIR: ${e(req.stir)}` : '',
    req.phone ? `Telefon: ${e(req.phone)}` : '',
  ].filter(Boolean).join('<br>')
  return `<!doctype html><html><head><meta charset="utf-8"><title>Nakladnoy ${e(o.code)}</title><style>body{font-family:sans-serif;padding:32px;color:#10283F}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border:1px solid #ccd;padding:6px 8px;text-align:left;font-size:13px}h1{color:#0F766E}</style></head><body>
  <h1>Nakladnoy № ${e(o.code)}</h1><p>Sana: ${e(f.dmy(o.created_at))} ${e(f.hm(o.created_at))}<br>${seller}<br>Xaridor: ${e(o.customer_name || '')} ${e(o.customer_phone || '')}<br>Manzil: ${e(address || '')}</p>
  <table><tr><th>#</th><th>Mahsulot</th><th>Soni</th><th>Narx (so‘m)</th><th>Jami (so‘m)</th></tr>${rows}</table>
  <p>Mahsulotlar: ${e(f.som(o.subtotal))}<br>Chegirma: ${e(f.som(o.discount_amount || 0))}<br>Yetkazish: ${e(f.som(o.delivery_fee || 0))}<br><b>Jami: ${e(f.som(net + Number(o.delivery_fee || 0)))}</b><br>To‘lov: naqd pul, yetkazilganda</p>
  <p style="margin-top:48px">Topshirdi: ____________ &nbsp;&nbsp; Qabul qildi: ____________</p><script>print()</script></body></html>`
}
