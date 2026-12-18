import { useEffect, useRef, useState } from 'react'
import { Shirt, ImageUp, Loader2, X, CircleAlert, ShieldCheck, RefreshCw } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { ensureLogin } from '../../loginPrompt'

const MAX_SIDE = 1024
const MAX_INPUT_MB = 15

/**
 * Rasmni brauzerning o‘zida kichraytiradi (eng uzun tomoni 1024 px, JPEG).
 * Canvas orqali qayta chizilgani uchun EXIF (joylashuv, telefon modeli) o‘chib ketadi.
 */
export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Rasmni ochib bo‘lmadi'))
      i.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.round(img.naturalWidth * scale)
    const h = Math.round(img.naturalHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/jpeg', 0.86)
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function authHeader() {
  if (!supabase) return {}
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** "Rasmda kiyib ko‘rish" tugmasi va oynasi. garment — forma rasmi manzili. */
export default function TryOn({ garment, title, className = '', compact = false }) {
  const [open, setOpen] = useState(false)
  const start = () => { if (ensureLogin()) setOpen(true) }
  return (
    <>
      <button
        type="button"
        onClick={start}
        data-testid="tryon-open"
        className={`flex w-full items-center justify-center gap-2 rounded-full border border-sea/40 bg-sea-50 font-semibold text-sea hover:bg-sea-100 ${compact ? 'h-11 text-[13.5px]' : 'h-10 text-[13px]'} ${className}`}
      >
        <Shirt className="size-4" /> O‘zimda kiyib ko‘rish
      </button>
      {open && <TryOnDialog garment={garment} title={title} onClose={() => setOpen(false)} />}
    </>
  )
}

function TryOnDialog({ garment, title, onClose }) {
  const input = useRef(null)
  const [photo, setPhoto] = useState('')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [soon, setSoon] = useState(false)
  const [showBefore, setShowBefore] = useState(false)

  // Oyna yopilganda rasm xotiradan tozalanadi
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [busy, onClose])

  const pick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErr(''); setResult(''); setSoon(false)
    if (!/^image\//.test(f.type)) return setErr('Faqat rasm yuklang (JPG, PNG yoki WEBP)')
    if (f.size > MAX_INPUT_MB * 1024 * 1024) return setErr(`Rasm ${MAX_INPUT_MB} MB dan katta`)
    try { setPhoto(await shrinkPhoto(f)) } catch (x) { setErr(x.message) }
  }

  const run = async () => {
    if (!photo || busy) return
    setBusy(true); setErr(''); setResult(''); setSoon(false)
    try {
      const r = await fetch('/api/tryon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ person: photo, garment }),
      })
      const data = await r.json().catch(() => ({}))
      if (data.code === 'not_configured') { setSoon(true); return }
      if (data.code === 'auth') { onClose(); ensureLogin(); return }
      if (!r.ok || !data.image) throw new Error(data.error || 'Rasmni tayyorlab bo‘lmadi. Qayta urinib ko‘ring.')
      setResult(data.image)
      setShowBefore(false)
    } catch (x) {
      setErr(x.message || 'Internet aloqasini tekshirib, qayta urinib ko‘ring.')
    } finally {
      setBusy(false)
    }
  }

  const reset = () => { setPhoto(''); setResult(''); setErr(''); setSoon(false) }
  const shown = result && !showBefore ? result : photo

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Formani kiyib ko‘rish" onClick={() => !busy && onClose()}>
      <div className="max-h-[92vh] w-full max-w-[440px] overflow-y-auto rounded-t-3xl bg-white p-4 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[16px] font-bold text-ink">O‘zimda kiyib ko‘rish</p>
            <p className="truncate text-[12px] text-muted">{title}</p>
          </div>
          <button type="button" aria-label="Yopish" disabled={busy} onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-page disabled:opacity-50">
            <X className="size-4" />
          </button>
        </div>

        <div className="relative mt-3 grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-2xl bg-[#f2f5f9]">
          {shown ? (
            <img src={shown} alt={result && !showBefore ? 'Formadagi ko‘rinishingiz' : 'Siz yuklagan rasm'} className="size-full object-cover" data-testid="tryon-preview" />
          ) : (
            <button type="button" onClick={() => input.current?.click()} className="flex flex-col items-center gap-2 px-6 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-white shadow"><ImageUp className="size-6 text-sea" /></span>
              <span className="text-[14px] font-semibold text-ink">Rasmingizni yuklang</span>
              <span className="text-[12px] leading-snug text-muted">To‘liq bo‘y yoki beldan yuqori, old tomondan, yorug‘ joyda tushgan rasm eng yaxshi natija beradi</span>
            </button>
          )}
          {busy && (
            <div className="absolute inset-0 grid place-items-center bg-white/70 backdrop-blur-[2px]">
              <div className="flex flex-col items-center gap-2 text-center">
                <Loader2 className="size-7 animate-spin text-sea" />
                <p className="text-[13px] font-semibold text-ink">Forma kiydirilmoqda…</p>
                <p className="text-[11.5px] text-muted">Bir oz kuting, oynani yopmang</p>
              </div>
            </div>
          )}
          {result && !busy && (
            <button type="button" onClick={() => setShowBefore((v) => !v)} className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11.5px] font-semibold text-white">
              {showBefore ? 'Formada ko‘rish' : 'Asl rasmni ko‘rish'}
            </button>
          )}
        </div>

        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={pick} data-testid="tryon-file" />

        {err && (
          <p className="mt-3 flex items-start gap-1.5 text-[12.5px] font-medium text-sale" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" />{err}</p>
        )}
        {soon && (
          <p className="mt-3 rounded-xl bg-[#fff7e6] p-3 text-[12.5px] leading-snug text-[#8a5a00]" data-testid="tryon-soon">
            Bu imkoniyat tez orada ishga tushadi. Rasmingiz hech qayerga saqlanmadi.
          </p>
        )}

        <div className="mt-3 flex gap-2">
          {photo && (
            <button type="button" disabled={busy} onClick={() => { reset(); input.current?.click() }} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold text-ink-2 disabled:opacity-50">
              <RefreshCw className="size-4" /> Boshqa rasm
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={photo ? run : () => input.current?.click()}
            data-testid="tryon-run"
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-sea text-[13.5px] font-semibold text-white disabled:bg-[#9fb4c0]"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Shirt className="size-4" />}
            {!photo ? 'Rasm tanlash' : result ? 'Qayta urinish' : 'Kiyib ko‘rish'}
          </button>
        </div>

        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-snug text-muted">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-sea" />
          Rasmingiz faqat shu natijani tayyorlash uchun ishlatiladi. U saytda saqlanmaydi va boshqa foydalanuvchilarga ko‘rinmaydi. Natija taxminiy: rang va o‘lcham haqiqiy formadan biroz farq qilishi mumkin.
        </p>
      </div>
    </div>
  )
}
