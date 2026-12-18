import { useEffect, useRef, useState } from 'react'
import { FileText, ImagePlus, Loader2, X } from 'lucide-react'
import { OWN_CERT_ACCEPT, addOwnCertificate, validateOwnCert } from '../ownCertificates'

const today = () => new Date().toISOString().slice(0, 10)
const sizeLabel = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** O‘zim olgan sertifikatni qo‘shish oynasi (kompyuter va telefon uchun bitta). */
export default function OwnCertDialog({ onClose, onDone }) {
  const [title, setTitle] = useState('')
  const [org, setOrg] = useState('')
  const [date, setDate] = useState('')
  const [hours, setHours] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  useEffect(() => {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) { setPreview(''); return undefined }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const pick = (f) => {
    setError('')
    if (!f) return
    const err = validateOwnCert({ title: 'x', date: today(), file: f })
    if (err) { setError(err); return }
    setFile(f)
  }

  const save = async (e) => {
    e.preventDefault()
    const err = validateOwnCert({ title, date, file })
    if (err) { setError(err); return }
    setBusy(true)
    setError('')
    try {
      await addOwnCertificate({ title, org, date, hours, file })
      onDone?.('Sertifikat qo‘shildi')
      onClose()
    } catch (x) {
      setError(x.message || 'Saqlab bo‘lmadi')
    } finally {
      setBusy(false)
    }
  }

  const field = 'mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-[13.5px] outline-none focus:border-sea'

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#0b1f3a]/45 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="own-cert-title" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <form onSubmit={save} className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 shadow-xl sm:max-w-[480px] sm:rounded-3xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="own-cert-title" className="text-[17px] font-bold text-ink">Sertifikat qo‘shish</h2>
            <p className="mt-0.5 text-[12.5px] leading-snug text-muted">Boshqa joyda olgan sertifikatingiz. U faqat sizga ko‘rinadi va CME balliga qo‘shilmaydi.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Yopish" className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-[#f2f6f8]"><X className="size-4" /></button>
        </div>

        <button type="button" onClick={() => fileRef.current?.click()} className="mt-4 flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-[#bfe3df] bg-[#f4fbfa] p-3 text-left">
          {preview
            ? <img src={preview} alt="" className="size-16 shrink-0 rounded-lg object-cover ring-1 ring-line" />
            : <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-white text-sea ring-1 ring-line">{file ? <FileText className="size-7" /> : <ImagePlus className="size-7" />}</span>}
          <span className="min-w-0">
            <b className="block truncate text-[13.5px] text-ink">{file ? file.name : 'Faylni tanlang'}</b>
            <span className="text-[12px] text-muted">{file ? `${sizeLabel(file.size)} · almashtirish uchun bosing` : 'PDF yoki rasm, 10 MB gacha'}</span>
          </span>
        </button>
        <input ref={fileRef} type="file" accept={OWN_CERT_ACCEPT} className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />

        <label className="mt-3 block text-[12.5px] font-semibold text-ink-2">Sertifikat nomi <span className="text-[#d92d20]">*</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Masalan: Implantologiya asoslari" className={field} />
        </label>
        <label className="mt-3 block text-[12.5px] font-semibold text-ink-2">Bergan tashkilot
          <input value={org} onChange={(e) => setOrg(e.target.value)} maxLength={120} placeholder="Masalan: TDSI yoki kurs nomi" className={field} />
        </label>
        <div className="mt-3 grid grid-cols-[1fr_110px] gap-3">
          <label className="block text-[12.5px] font-semibold text-ink-2">Berilgan sana <span className="text-[#d92d20]">*</span>
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
          <label className="block text-[12.5px] font-semibold text-ink-2">Soat
            <input type="number" inputMode="numeric" min="0" max="999" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" className={field} />
          </label>
        </div>

        {error && <p role="alert" className="mt-3 rounded-xl bg-[#fef3f2] px-3 py-2 text-[12.5px] text-[#b42318]">{error}</p>}

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="h-11 flex-1 rounded-xl border border-line text-[13.5px] font-semibold text-ink-2">Bekor qilish</button>
          <button type="submit" disabled={busy} className="inline-flex h-11 flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-sea text-[13.5px] font-semibold text-white disabled:opacity-70">
            {busy && <Loader2 className="size-4 animate-spin" />} {busy ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
        </div>
      </form>
    </div>
  )
}
