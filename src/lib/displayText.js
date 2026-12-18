// Faqat ko‘rinish uchun: “TOshkent” kabi tasodifiy Caps xatolarini “Toshkent” ga keltiradi. Bazadagi qiymat o‘zgarmaydi.
export const fixCaps = (s) => (typeof s === 'string'
  ? s.replace(/\b([A-ZÀ-Ý])([A-Z])([a-z‘ʻ'’][\w‘ʻ'’]*)/g, (_, a, b, rest) => a + b.toLowerCase() + rest)
  : s)

/** Uzun matnni so‘z o‘rtasida kesmaydi: n belgidan oshsa — gap yoki so‘z chegarasida kesib "…" qo‘shadi. */
export function clipText(s, n = 180) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  if (t.length <= n) return t
  const head = t.slice(0, n + 1)
  const sentence = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '))
  if (sentence >= n * 0.5) return head.slice(0, sentence + 1)
  const space = head.lastIndexOf(' ')
  const cut = (space >= n * 0.5 ? head.slice(0, space) : t.slice(0, n)).replace(/[\s,;:–—-]+$/, '')
  return `${cut}…`
}

/** Foydalanuvchi matnidagi HTML teglarini olib tashlaydi (ko‘rsatish uchun oddiy matn). <br>, </p> — yangi qator. */
export function stripTags(s) {
  if (typeof s !== 'string' || !s.includes('<')) return typeof s === 'string' ? s : ''
  return s
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?[a-z][a-z0-9-]*(\s[^<>]*)?\/?>/gi, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
