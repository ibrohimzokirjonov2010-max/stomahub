import { Loader2 } from 'lucide-react'

/** Ma’lumot hali yuklanayotganda "topilmadi" o‘rniga ko‘rsatiladi. */
export default function PageLoading({ className = 'py-16' }) {
  return (
    <div role="status" aria-live="polite" className={`grid place-items-center ${className}`}>
      <Loader2 className="size-6 animate-spin text-sea" aria-hidden="true" />
      <span className="sr-only">Yuklanmoqda</span>
    </div>
  )
}
