// Sotuvchi mijozlari: bitta xaridor bir necha qatorda bo‘lib qolishi mumkin
// (marketplace qatori + shu telefon bilan qo‘lda kiritilgan qatorlar). Ro‘yxat va
// Bosh sahifadagi "Jami mijozlar" soni shu yagona birlashtirish qoidasidan foydalanadi.
//  • bir xil buyer_id → bitta mijoz
//  • telefonning oxirgi 9 raqami bir xil → bitta mijoz
//  • buyer_id ham, telefon ham bo‘lmasa — ism bo‘yicha
export const phone9 = (p) => { const d = String(p || '').replace(/\D/g, ''); return d ? d.slice(-9) : '' }

const keysOf = (c) => {
  const k = []
  if (c.buyer_id) k.push(`b:${c.buyer_id}`)
  const p = phone9(c.phone)
  if (p) k.push(`p:${p}`)
  if (!k.length) { const n = String(c.name || '').trim().toLowerCase(); if (n) k.push(`n:${n}`) }
  return k.length ? k : [`id:${c.id}`]
}

/** Qatorlarni xaridor bo‘yicha birlashtiradi. Har bir guruhdan bitta "asosiy" qator qaytadi
 *  (marketplace bilan bog‘langan qator ustun), `mergedIds` — guruhdagi barcha qator id lari. */
export function dedupeCustomers(customers = []) {
  const parent = new Map()
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x) } return x }
  const union = (a, b) => { const ra = find(a); const rb = find(b); if (ra !== rb) parent.set(rb, ra) }
  customers.forEach((c) => { const ks = keysOf(c); ks.forEach((k) => { if (!parent.has(k)) parent.set(k, k) }); ks.slice(1).forEach((k) => union(ks[0], k)) })
  const groups = new Map()
  customers.forEach((c) => { const r = find(keysOf(c)[0]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c) })
  return [...groups.values()].map((g) => {
    const main = g.find((c) => c.buyer_id && !c.hidden) || g.find((c) => c.buyer_id) || g.find((c) => !c.hidden) || g[0]
    if (g.length === 1) return { ...main, mergedIds: [main.id], buyerIds: main.buyer_id ? [main.buyer_id] : [] }
    return {
      ...main,
      phone: main.phone || g.find((c) => c.phone)?.phone || '',
      city: main.city || g.find((c) => c.city)?.city || '',
      blocked: g.some((c) => c.blocked),
      tags: [...new Set(g.flatMap((c) => c.tags || []))],
      mergedIds: g.map((c) => c.id),
      buyerIds: [...new Set(g.map((c) => c.buyer_id).filter(Boolean))],
    }
  })
}

/** "Jami mijozlar" — ro‘yxatning "Barchasi" yorlig‘i bilan bir xil son (yashirilganlarsiz). */
export const customerCount = (customers = []) => dedupeCustomers(customers).filter((c) => !c.hidden).length

/** id bo‘yicha (guruhdagi istalgan qator id si) birlashtirilgan mijozni topadi. */
export const findCustomer = (customers, id) => dedupeCustomers(customers).find((c) => c.mergedIds.includes(id)) || null
