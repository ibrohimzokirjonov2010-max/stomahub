import { useEffect, useState } from 'react'
import { Package } from 'lucide-react'

// Rasm yuklanmasa (buzilgan havola) — buzilgan belgi o‘rniga oddiy o‘rinbosar ko‘rsatiladi.
export default function ProductThumb({ src, className = 'size-10' }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => { setBroken(false) }, [src])
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-lg bg-[#F1F5F6] ${className}`}>
      {src && !broken ? <img src={src} alt="" className="size-full object-cover" onError={() => setBroken(true)} /> : <Package className="size-1/2 text-[#9AAAB5]" strokeWidth={1.6} />}
    </span>
  )
}
