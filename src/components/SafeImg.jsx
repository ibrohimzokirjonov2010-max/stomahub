import { useState } from 'react'

/** Rasm yuklanmasa (buzilgan havola) brauzerning "singan rasm" belgisi o‘rniga `fallback` ko‘rsatiladi. */
export default function SafeImg({ src, fallback = null, ...props }) {
  const [failed, setFailed] = useState('')
  if (!src || failed === src) return fallback
  return <img src={src} onError={() => setFailed(src)} {...props} />
}
