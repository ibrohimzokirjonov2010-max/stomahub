import { lazy } from 'react'

// Nomli eksportni React.lazy bilan yuklash (lazy faqat default'ni qabul qiladi)
export function lazyNamed(load, name) {
  return lazy(() => load().then((m) => ({ default: m[name] })))
}
