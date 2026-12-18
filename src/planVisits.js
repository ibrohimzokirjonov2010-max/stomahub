// Davolash rejasi ↔ kalendar qabuli — sof funksiyalar (Reja sahifasi, RejaDialog, node testlari).

/** Bosqich sarlavhasi tishlar bilan: "Plomba (16, 17)". */
export const stageTitle = (s) => (s ? (s.teeth?.length ? `${s.title} (${s.teeth.join(', ')})` : s.title) : 'Nazorat ko‘rigi')

/**
 * Reja bosqichi uchun kalendar qabuli. services[].stageId — sinxronizatsiya yangi bosqich yaratmaydi,
 * shu bosqichni qabulga bog‘laydi. Nazorat ko‘rigi (bosqichsiz) rejaga yangi bosqich qo‘shmaydi.
 */
export function planCalendarVisit(plan, stage, { id, date, start, room, dur = 30, doctor = 'me' }) {
  const p = plan?.patient || {}
  const services = stage
    ? [{ id: `stage-${stage.id}`, stageId: stage.id, name: stage.title, price: Number(stage.price) || 0, tooth: (stage.teeth || []).join(', ') }]
    : []
  return {
    id, date, start, dur,
    name: p.name || '', photo: p.photo || '', phone: p.phone || '', patientId: p.id || '',
    service: stage ? stage.title : 'Nazorat ko‘rigi', serviceId: '', price: stage ? Number(stage.price) || 0 : 0,
    services,
    tooth: stage ? (stage.teeth || []).join(', ') : '',
    status: 'tasdiq', doctor, room, note: plan?.code ? `${plan.code} rejasi` : '', isNew: false,
  }
}

/** Reja "Uchrashuvlar" qatori (kalendar qabuliga bog‘langan). */
export const planVisitRow = (visit, stage) => ({ id: visit.id, visitId: visit.id, date: visit.date, time: visit.start, title: stageTitle(stage), status: 'rejada' })

/** Kalendar holati → reja qatori holati. */
export function planRowStatus(calendarStatus, fallback = 'rejada') {
  switch (calendarStatus) {
    case 'yakun': return 'bajarildi'
    case 'qabulda': case 'keldi': return 'jarayonda'
    case 'bekor': case 'kelmadi': return 'bekor'
    case 'tasdiq': case 'kutil': return 'rejada'
    default: return fallback
  }
}

/** Reja qatori holati → kalendar holati. */
export const calendarStatusOf = (rowStatus) => ({ bajarildi: 'yakun', jarayonda: 'qabulda', bekor: 'bekor', rejada: 'tasdiq' }[rowStatus] || 'tasdiq')

/** Kelajakdagi uchrashuvni "Jarayonda" / "Bajarildi" qilib bo‘lmaydi. */
export function planVisitLock(rowStatus, date, today) {
  if (rowStatus !== 'bajarildi' && rowStatus !== 'jarayonda') return ''
  return date && today && String(date).slice(0, 10) > today ? 'Qabul kuni hali kelmagan' : ''
}
