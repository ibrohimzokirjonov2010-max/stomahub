// Pure tab-route matching (tests + MobileTabBar). /ortiqcha Marketplace emas.
export const TAB_MATCH = {
  home: ['/', '/ishlar', '/ustalar'],
  seminarlar: ['/seminarlar'],
  marketplace: ['/marketplace', '/product', '/dokon', '/kategoriyalar', '/brendlar', '/kitoblar', '/sertifikatlar', '/mutaxassislar', '/elonlar', '/buyurtma', '/jihozlar'],
  forma: ['/forma'],
  // Klinika CRM bo‘limlari (/klinika, /bemorlar, /uchrashuvlar, /tolovlar, /ombor …) pastki menyuning birorta
  // bo‘limi emas — ularda "Profil" yoritilmaydi (masalan, To‘lovlar sahifasida "Profil" faol ko‘rinmasin).
  profil: ['/profil', '/community'],
}

/** Klinika CRM sahifalari — pastki menyuda hech bir tab faol emas. */
export const CRM_ROUTES = ['/klinika', '/bemorlar', '/uchrashuvlar', '/tolovlar', '/ombor', '/davolash-rejalari', '/xizmatlar', '/hisobotlar']

export const isTabActive = (pathname, match) => match.some((m) => (m === '/' ? pathname === '/' : pathname === m || pathname.startsWith(`${m}/`)))
