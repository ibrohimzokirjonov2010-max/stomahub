import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { OWN_CERT_BUCKET, isPdfPath } from '../ownCertificates'

/** Yuklangan sertifikat surati (rasm bo‘lsa — o‘zi, PDF bo‘lsa — belgi). Nisbat generatsiya qilingan sertifikat bilan bir xil. */
export default function OwnCertThumb({ c, className = '', badge = true }) {
  const [url, setUrl] = useState('')
  const pdf = isPdfPath(c?.fileUrl)
  useEffect(() => {
    let live = true
    if (!supabase || !c?.fileUrl || pdf) return undefined
    supabase.storage.from(OWN_CERT_BUCKET).createSignedUrl(c.fileUrl, 600)
      .then(({ data }) => { if (live && data?.signedUrl) setUrl(data.signedUrl) })
      .catch(() => {})
    return () => { live = false }
  }, [c?.fileUrl, pdf])
  return (
    <div className={`relative grid aspect-[1.414] w-full place-items-center overflow-hidden bg-[#f4fbfa] ${className}`}>
      {url
        ? <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        : <span className="flex flex-col items-center gap-1 text-sea"><FileText className="size-8" strokeWidth={1.6} /><span className="text-[11px] font-semibold">{pdf ? 'PDF fayl' : 'Rasm'}</span></span>}
      {badge && <span className="absolute left-1.5 top-1.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0b6d73] shadow-sm">Men yuklagan</span>}
    </div>
  )
}
