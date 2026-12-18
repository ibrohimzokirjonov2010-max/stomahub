// Shifokor boshqa joydan olgan sertifikatini o‘zi yuklaydi.
// Fayl: yopiq 'user-certificates' bucket ({uid}/{vaqt}-{nom}), faqat egasi signed URL bilan ko‘radi.
// Qator: customer_certificates, course_id = 'own:<id>', kind = 'own', CME ball 0 (tasdiqlanmagan).
import { supabase } from './supabaseClient'
import { currentUid } from './recordSync'
import { reloadCertificates } from './profileStore'

export const OWN_CERT_BUCKET = 'user-certificates'
export const OWN_CERT_MAX = 10 * 1024 * 1024
export const OWN_CERT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
export const OWN_CERT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*'

export const isOwnCertificate = (c) => String(c?.courseId || c?.course_id || '').startsWith('own:') || c?.kind === 'own' || c?.type === 'own'

const safeName = (name) => String(name || 'sertifikat').normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-60)
const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)

/** Forma tekshiruvi: xato matni yoki ''. */
export function validateOwnCert({ title, date, file }) {
  if (!String(title || '').trim()) return 'Sertifikat nomini yozing'
  if (!date) return 'Berilgan sanani tanlang'
  if (date > new Date().toISOString().slice(0, 10)) return 'Sana kelajakda bo‘lishi mumkin emas'
  if (!file) return 'Sertifikat faylini tanlang (PDF yoki rasm)'
  const type = file.type || ''
  const ext = String(file.name || '').toLowerCase().split('.').pop()
  const okType = OWN_CERT_TYPES.includes(type) || ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)
  if (!okType) return 'Faqat PDF yoki rasm (JPG, PNG, WEBP, HEIC) yuklash mumkin'
  if (file.size > OWN_CERT_MAX) return 'Fayl 10 MB dan katta bo‘lmasin'
  return ''
}

export async function addOwnCertificate({ title, org, date, hours, file }) {
  const err = validateOwnCert({ title, date, file })
  if (err) throw new Error(err)
  const uid = currentUid()
  if (!supabase || !uid) throw new Error('Sertifikat qo‘shish uchun hisobingizga kiring')
  const path = `${uid}/${Date.now()}-${safeName(file.name)}`
  const up = await supabase.storage.from(OWN_CERT_BUCKET).upload(path, file, { upsert: false, contentType: file.type || undefined })
  if (up.error) throw new Error('Faylni yuklab bo‘lmadi. Qayta urinib ko‘ring.')
  const row = {
    user_id: uid,
    course_id: `own:${newId()}`,
    kind: 'own',
    title: String(title).trim().slice(0, 160),
    issued_at: date,
    place: String(org || '').trim().slice(0, 120),
    hours: Number(hours) > 0 ? Math.min(Number(hours), 999) : null,
    file_url: path,
  }
  const ins = await supabase.from('customer_certificates').insert(row)
  if (ins.error) {
    await supabase.storage.from(OWN_CERT_BUCKET).remove([path]).catch(() => {})
    throw new Error('Sertifikatni saqlab bo‘lmadi. Qayta urinib ko‘ring.')
  }
  await reloadCertificates()
}

export async function deleteOwnCertificate(c) {
  if (!supabase || !isOwnCertificate(c)) return
  const { error } = await supabase.from('customer_certificates').delete().eq('id', c.id)
  if (error) throw new Error('O‘chirib bo‘lmadi. Qayta urinib ko‘ring.')
  if (c.fileUrl) await supabase.storage.from(OWN_CERT_BUCKET).remove([c.fileUrl]).catch(() => {})
  await reloadCertificates()
}

/** Faylni yangi oynada ochish (10 daqiqalik signed URL). */
export async function openOwnCertificate(c) {
  if (!supabase || !c?.fileUrl) throw new Error('Fayl topilmadi')
  const win = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(OWN_CERT_BUCKET).createSignedUrl(c.fileUrl, 600)
  if (error || !data?.signedUrl) { win?.close(); throw new Error('Faylni ochib bo‘lmadi') }
  if (win) win.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export const isPdfPath = (p) => /\.pdf$/i.test(String(p || ''))
