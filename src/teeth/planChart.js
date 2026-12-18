// Davolash rejasi tish kartasi — sof funksiyalar (Reja sahifasi, node testlari).
// Asos — bemorning HOZIRGI tish holati (bemor.teeth). Rejadagi ish faqat "bajarildi" bo‘lsa rasmga o‘tadi;
// rejalashtirilgan / jarayondagi ish rasmni o‘zgartirmaydi — faqat rangli chiziq va "rejalashtirilgan" yozuvi.
import { TOOTH_STATUS_LABELS, kindFromText } from './toothArt.js'

const ART_RANK = ['implant', 'missing', 'post', 'endo', 'crown', 'filling']
const KIND_RANK = ['protez-implant', 'implant', 'protez-babochka', 'protez-syomniy', 'missing', 'metal-keramika', 'sirkon', 'breket', 'shtift', 'endo', 'plomba', 'caries']

const live = (s) => s && s.status !== 'bekor'
export const stagesOfTooth = (stages, n) => (stages || []).filter((s) => live(s) && (s.teeth || []).map(Number).includes(Number(n)))
const doneOf = (stages, n) => stagesOfTooth(stages, n).filter((s) => s.status === 'bajarildi')
const pendingOf = (stages, n) => stagesOfTooth(stages, n).filter((s) => s.status === 'rejada' || s.status === 'jarayonda')

/** Holat kaliti (rasm uchun): bajarilgan bosqich bo‘lsa — uning turi, aks holda bemorning hozirgi holati. */
export function planToothState(stages, baseTeeth, n) {
  const arts = doneOf(stages, n).map((s) => s.art).filter(Boolean)
  return ART_RANK.find((a) => arts.includes(a)) || baseTeeth?.[n] || undefined
}

/** Rasm turi — faqat bajarilgan bosqichlar nomidan (rejadagi ish tishni "tayyor" qilib ko‘rsatmaydi). */
export function planToothKind(stages, n) {
  const kinds = doneOf(stages, n).map((s) => kindFromText(s.title) || kindFromText(s.desc)).filter(Boolean)
  return KIND_RANK.find((k) => kinds.includes(k))
}

/** Chiziq rangi: jarayonda > rejalashtirilgan > bajarilgan. */
export function planToothTint(stages, n, tints) {
  const list = stagesOfTooth(stages, n)
  if (!list.length) return undefined
  if (list.some((s) => s.status === 'jarayonda')) return tints.jarayonda
  if (list.some((s) => s.status === 'rejada')) return tints.rejada
  return tints.bajarildi
}

/** Tish yozuvi: hozirgi holat + rejalashtirilgan / jarayondagi / bajarilgan ishlar. */
export function planToothLabel(stages, baseTeeth, n) {
  const base = TOOTH_STATUS_LABELS[planToothState(stages, baseTeeth, n) || 'healthy'] || ''
  const parts = [base]
  const pend = pendingOf(stages, n)
  const going = pend.filter((s) => s.status === 'jarayonda').map((s) => s.title)
  const planned = pend.filter((s) => s.status === 'rejada').map((s) => s.title)
  const done = doneOf(stages, n).map((s) => s.title)
  if (planned.length) parts.push(`rejalashtirilgan: ${planned.join(', ')}`)
  if (going.length) parts.push(`jarayonda: ${going.join(', ')}`)
  if (done.length) parts.push(`bajarilgan: ${done.join(', ')}`)
  return parts.filter(Boolean).join(' · ')
}
