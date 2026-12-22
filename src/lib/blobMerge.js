// user_blobs uchun uch tomonlama birlashtirish (3-way merge).
//
// Klinika ma'lumotlari (bemorlar, uchrashuvlar, ombor, to'lovlar, rejalar) bitta JSON sifatida saqlanadi.
// Ikki qurilma bir vaqtda o'zgartirsa, oldin keyingi saqlash oldingisini butunlay o'chirib yuborardi.
// Endi server versiyasi mos kelmasa, mijoz:
//   base   — shu qurilma oxirgi marta serverdan olgan holat,
//   mine   — shu qurilmadagi hozirgi holat,
//   theirs — serverdagi yangi holat (boshqa qurilma saqlagan)
// uchalasini birlashtiradi. Qoidalar:
//   • faqat bir tomon o'zgartirgan joy — o'sha tomon olinadi;
//   • `id` li yozuvlar ro'yxati — yozuv bo'yicha, ichidagi maydonlar bo'yicha birlashtiriladi;
//   • bir tomon o'chirgan, ikkinchisi tahrirlagan yozuv saqlanib qoladi (ma'lumot yo'qolmaydi);
//   • oddiy qiymatlar ro'yxati (masalan, yoqtirilganlar) — to'plam sifatida: qo'shilgan va olib tashlanganlar;
//   • ikkala tomon bitta oddiy qiymatni o'zgartirgan bo'lsa — shu qurilmadagisi.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const hasId = (v) => isObj(v) && (typeof v.id === 'string' || typeof v.id === 'number')
const isRecordList = (a) => Array.isArray(a) && a.every(hasId)
const isScalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v)
const isScalarList = (a) => Array.isArray(a) && a.every(isScalar)

export function same(a, b) {
  if (a === b) return true
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]))
}

const MISSING = undefined

function mergeRecords(base, mine, theirs) {
  const key = (r) => `${typeof r.id}:${r.id}`
  const b = new Map((base || []).filter(hasId).map((r) => [key(r), r]))
  const m = new Map(mine.map((r) => [key(r), r]))
  const t = new Map(theirs.map((r) => [key(r), r]))
  // Tartib: serverdagi tartib, keyin shu qurilmada yangi qo'shilganlar o'z joyida (boshida/oxirida).
  const order = []
  const seen = new Set()
  const push = (k) => { if (!seen.has(k)) { seen.add(k); order.push(k) } }
  const mineNew = mine.map(key).filter((k) => !t.has(k) && !b.has(k))
  const firstNew = mine.length && mineNew.includes(key(mine[0]))
  if (firstNew) mineNew.forEach(push)
  theirs.forEach((r) => push(key(r)))
  mine.forEach((r) => push(key(r)))
  const out = []
  for (const k of order) {
    const br = b.get(k)
    const mr = m.get(k)
    const tr = t.get(k)
    if (mr === MISSING && tr === MISSING) continue
    if (mr === MISSING) {
      // shu qurilmada o'chirilgan: boshqa qurilma tahrirlamagan bo'lsa — o'chadi
      if (br !== MISSING && same(br, tr)) continue
      out.push(tr)
    } else if (tr === MISSING) {
      // boshqa qurilmada o'chirilgan: bu yerda tahrirlanmagan bo'lsa — o'chadi
      if (br !== MISSING && same(br, mr)) continue
      out.push(mr)
    } else {
      out.push(merge3(br, mr, tr))
    }
  }
  return out
}

function mergeScalarSet(base, mine, theirs) {
  const b = new Set(base || [])
  const m = new Set(mine)
  const added = mine.filter((x) => !b.has(x))
  const removed = new Set([...b].filter((x) => !m.has(x)))
  const out = theirs.filter((x) => !removed.has(x))
  const have = new Set(out)
  for (const x of added) if (!have.has(x)) { have.add(x); out.push(x) }
  return out
}

/** base → mine va base → theirs o'zgarishlarini birlashtiradi. base yo'q bo'lsa — undefined. */
export function merge3(base, mine, theirs) {
  if (same(mine, theirs)) return theirs
  if (base !== MISSING && same(mine, base)) return theirs
  if (base !== MISSING && same(theirs, base)) return mine
  if (mine === MISSING) return theirs
  if (theirs === MISSING) return mine

  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : []
    if (isRecordList(mine) && isRecordList(theirs) && isRecordList(b)) return mergeRecords(b, mine, theirs)
    if (isScalarList(mine) && isScalarList(theirs) && isScalarList(b)) return mergeScalarSet(b, mine, theirs)
    return mine
  }
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}
    const out = {}
    const keys = new Set([...Object.keys(theirs), ...Object.keys(mine)])
    for (const k of keys) {
      const hasB = Object.prototype.hasOwnProperty.call(b, k)
      const hasM = Object.prototype.hasOwnProperty.call(mine, k)
      const hasT = Object.prototype.hasOwnProperty.call(theirs, k)
      if (!hasM && !hasT) continue
      if (!hasM) { if (hasB && same(b[k], theirs[k])) continue; out[k] = theirs[k]; continue }
      if (!hasT) { if (hasB && same(b[k], mine[k])) continue; out[k] = mine[k]; continue }
      out[k] = merge3(hasB ? b[k] : MISSING, mine[k], theirs[k])
    }
    return out
  }
  return mine
}
